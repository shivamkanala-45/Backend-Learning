// =============================================================================
// 🟣 LEVEL 4: Resource Ownership & IDOR Vulnerability Prevention
// =============================================================================
//
// 🧠 WHAT IS AN IDOR VULNERABILITY?
// -----------------------------------------------------------------------------
// IDOR stands for "Insecure Direct Object Reference".
// It is one of the Top 10 most common and dangerous web vulnerabilities!
//
// Imagine this buggy endpoint:
//   app.get('/api/tasks/:id', authenticateToken, async (req, res) => {
//     const task = await db.query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
//     res.json(task);
//   });
//
// 💥 THE ATTACK:
// 1. Attacker logs into their own account with a valid JWT (userId: 99).
// 2. Attacker visits `/api/tasks/1` (which belongs to user #1, the CEO!).
// 3. Because the query ONLY checked `id = $1` and did NOT check who OWNS it,
//    the attacker reads the CEO's confidential tasks!
//
// 🛡️ HOW TO FIX IT: ENFORCE OWNERSHIP IN THE QUERY
// -----------------------------------------------------------------------------
// Read `req.user.userId` from the verified JWT:
//   `SELECT * FROM tasks WHERE id = $1 AND user_id = $2;`
//
// 🌟 CRITICAL INTERVIEW SECRET: WHY RETURN 404 INSTEAD OF 403?
// If User B tries to view User A's private task #42:
//   - If you return 403 Forbidden: You leak information! You confirm that task #42
//     exists in the system!
//   - If you return 404 Not Found: The attacker cannot even know whether task #42
//     exists or not! It prevents ID enumeration attacks!
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 6004;
const JWT_SECRET = 'level4-ownership-secret-key-666';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-Memory Database for Tasks
const tasksDatabase = [
  { id: 1, userId: 101, ownerName: 'Alice', title: 'Buy secret anniversary gift', privateNotes: 'Budget is $400' },
  { id: 2, userId: 101, ownerName: 'Alice', title: 'Schedule dental appointment', privateNotes: 'At 3:30 PM Friday' },
  { id: 3, userId: 202, ownerName: 'Bob', title: 'Quarterly financial tax audit', privateNotes: 'Company revenue spreadsheets' },
  { id: 4, userId: 202, ownerName: 'Bob', title: 'Update resume for new job', privateNotes: 'Confidential draft' }
];

// Pre-seeded token profiles
const users = {
  alice: { userId: 101, username: 'Alice', role: 'user' },
  bob: { userId: 202, username: 'Bob', role: 'user' },
  admin: { userId: 999, username: 'Shiva_Admin', role: 'admin' }
};

// -----------------------------------------------------------------------------
// 1. Authentication Middleware
// -----------------------------------------------------------------------------
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Bearer token required' });
  }

  try {
    req.user = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// Issue Token by User Profile
app.post('/api/auth/token', (req, res) => {
  const { userKey = 'alice' } = req.body;
  const user = users[userKey] || users.alice;

  const token = jwt.sign(user, JWT_SECRET, { expiresIn: '1h' });
  res.json({ token, user });
});

// GET MY TASKS: Returns only tasks owned by authenticated user
app.get('/api/tasks', authenticate, (req, res) => {
  // If user is Admin, they can view all tasks; otherwise filter strictly by userId!
  const myTasks = req.user.role === 'admin'
    ? tasksDatabase
    : tasksDatabase.filter(t => t.userId === req.user.userId);

  res.json({
    authenticatedAs: req.user.username,
    role: req.user.role,
    totalRecords: myTasks.length,
    tasks: myTasks
  });
});

// GET SPECIFIC TASK BY ID: Enforces ownership & returns 404 on violation!
app.get('/api/tasks/:id', authenticate, (req, res) => {
  const taskId = Number(req.params.id);

  // Look up task by ID
  const task = tasksDatabase.find(t => t.id === taskId);

  // 1. If task doesn't exist at all -> 404
  if (!task) {
    return res.status(404).json({
      success: false,
      statusCode: 404,
      error: 'Task not found.'
    });
  }

  // 2. If task exists, but user is NOT the owner and NOT an admin -> RETURN 404 (NOT 403)!
  if (task.userId !== req.user.userId && req.user.role !== 'admin') {
    return res.status(404).json({
      success: false,
      statusCode: 404,
      error: 'Task not found.', // 🛡️ Golden security rule: Never reveal private resource existence!
      securityExplanation: 'Returned 404 instead of 403 to prevent IDOR enumeration.'
    });
  }

  // Ownership verified!
  res.json({
    success: true,
    viewedBy: req.user.username,
    task
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 4: Resource Ownership & IDOR</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #a855f7;
      --primary-hover: #9333ea;
      --emerald: #10b981;
      --rose: #ef4444;
      --amber: #f59e0b;
      --text: #f3f4f6;
      --text-muted: #9ca3af;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 32px 20px;
      line-height: 1.6;
    }
    .container { max-width: 1040px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(168, 85, 247, 0.15);
      color: #c084fc;
      border: 1px solid rgba(168, 85, 247, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #c084fc, #a855f7);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .user-bar {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 24px;
    }
    button {
      padding: 9px 14px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.2s;
    }
    button.btn-alice { background: #ec4899; color: white; }
    button.btn-bob { background: #3b82f6; color: white; }
    button.btn-admin { background: #a855f7; color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 20px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
    }
    .card h2 {
      font-size: 1.15rem;
      font-weight: 700;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 250px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .interview-card {
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 20px;
      margin-top: 24px;
    }
    .interview-card h3 { color: #facc15; font-size: 1.1rem; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
  </style>
</head>
<body>
  <div class="container">
    <span class="badge">Level 4: Data Ownership & IDOR</span>
    <h1>Resource Ownership & IDOR Protection</h1>
    <p class="lead">Learn how to wire <code>req.user.userId</code> into queries and why returning 404 instead of 403 prevents ID enumeration.</p>

    <!-- Identity Switcher -->
    <div class="user-bar">
      <div>
        <span style="font-size: 0.82rem; color: var(--text-muted);">ACTIVE LOGIN IDENTITY: </span>
        <strong id="activeUserLabel" style="color: #f472b6; font-size: 1.05rem;">Alice (User ID: 101)</strong>
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="btn-alice" onclick="switchUser('alice')">👩 Switch to Alice</button>
        <button class="btn-bob" onclick="switchUser('bob')">👨 Switch to Bob</button>
        <button class="btn-admin" onclick="switchUser('admin')">👑 Switch to Admin</button>
      </div>
    </div>

    <div class="grid">
      <!-- 1. Query Tasks -->
      <div class="card">
        <h2><span>📋</span> 1. Query /api/tasks</h2>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px;">
          The server filters records strictly using <code>WHERE user_id = req.user.userId</code>.
        </p>
        <button class="secondary" style="width: 100%; margin-bottom: 12px;" onclick="fetchMyTasks()">Fetch My Visible Tasks</button>
        <div class="terminal-box" id="taskListOutput">// Click button above to fetch tasks...</div>
      </div>

      <!-- 2. Test IDOR Attack -->
      <div class="card">
        <h2><span>🎯</span> 2. Simulate IDOR Attack (/api/tasks/:id)</h2>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px;">
          Try fetching Task #1 (owned by Alice) or Task #3 (owned by Bob):
        </p>
        <div style="display: flex; gap: 8px; margin-bottom: 12px;">
          <button class="secondary" style="flex: 1;" onclick="fetchTaskById(1)">Fetch Task #1 (Alice's)</button>
          <button class="secondary" style="flex: 1;" onclick="fetchTaskById(3)">Fetch Task #3 (Bob's)</button>
        </div>
        <div class="terminal-box" id="singleTaskOutput">// Test single task ownership...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: IDOR & 404 vs 403:</h3>
      <p><strong>Question:</strong> "What is an IDOR vulnerability, how do you prevent it, and why should you return 404 instead of 403?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "An IDOR (Insecure Direct Object Reference) occurs when an application accepts a resource ID (like <code>/tasks/:id</code>) and fetches it without verifying that the authenticated user owns that resource. We prevent it by always passing the verified token ID into the query: <code>WHERE id = $id AND user_id = $userId</code>. Crucially, when an unauthorized user attempts to access someone else's record, we return <strong>404 Not Found instead of 403 Forbidden</strong>. If we returned 403, we would confirm to the attacker that the private record exists. Returning 404 conceals the resource's existence and halts ID enumeration."
      </p>
    </div>
  </div>

  <script>
    let activeToken = '';

    async function switchUser(userKey) {
      const res = await fetch('/api/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userKey })
      });
      const data = await res.json();
      activeToken = data.token;

      const label = document.getElementById('activeUserLabel');
      label.innerText = data.user.username + ' (User ID: ' + data.user.userId + ')';
      label.style.color = userKey === 'alice' ? '#f472b6' : (userKey === 'bob' ? '#60a5fa' : '#c084fc');

      fetchMyTasks();
    }

    async function fetchMyTasks() {
      const res = await fetch('/api/tasks', {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      document.getElementById('taskListOutput').innerText = JSON.stringify(data, null, 2);
    }

    async function fetchTaskById(id) {
      const res = await fetch('/api/tasks/' + id, {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK (Allowed)' : '❌ 404 NOT FOUND (Denied/Hidden)';

      document.getElementById('singleTaskOutput').innerText = 
        'STATUS: ' + statusText + '\\n' +
        'TASK ID TESTED: #' + id + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }

    switchUser('alice');
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 4. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟣 LEVEL 4: Resource Ownership & IDOR Protection Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test cross-user ownership isolation & 404s`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
