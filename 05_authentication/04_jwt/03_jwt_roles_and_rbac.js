// =============================================================================
// 🟠 LEVEL 3: Role-Based Access Control (RBAC) with JWT Claims
// =============================================================================
//
// 🧠 STATELESS RBAC: HOW IT WORKS
// -----------------------------------------------------------------------------
// In traditional session systems, the server must query the database to look up
// a user's permissions on every single request.
//
// With JWTs, permissions are STATELESS:
//   1. When the user logs in, we embed their role directly into the token:
//      `const token = jwt.sign({ userId: 12, role: "admin" }, SECRET);`
//   2. On future requests, the authorization middleware inspects `req.user.role`!
//      ZERO database queries are required!
//
// 🛡️ 401 UNAUTHORIZED vs 403 FORBIDDEN:
// -----------------------------------------------------------------------------
// | Code               | Meaning                  | Example                              |
// |--------------------|--------------------------|--------------------------------------|
// | 401 Unauthorized   | "Who are you?"           | Missing token, expired token         |
// | 403 Forbidden      | "You lack permission!"   | Regular user accessing Admin control |
//
// ⛓️ THE TWO-STEP MIDDLEWARE CHAIN:
// -----------------------------------------------------------------------------
//   app.get('/api/admin', authenticateToken, requireRole('admin'), handler);
//     Step 1 (authenticateToken): Verifies the token and sets req.user.
//     Step 2 (requireRole): Checks if req.user.role satisfies the route requirements.
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 6003;
const JWT_SECRET = 'level3-rbac-secret-key-555';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Pre-configured test profiles
const testAccounts = {
  user: { id: 101, username: 'john_user', role: 'user' },
  moderator: { id: 202, username: 'sarah_mod', role: 'moderator' },
  admin: { id: 303, username: 'shiva_admin', role: 'admin' }
};

// -----------------------------------------------------------------------------
// 1. Authentication & Authorization Middlewares
// -----------------------------------------------------------------------------

// Step 1: Verify token authenticity
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: Authorization Bearer token is required.'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: Token is invalid or expired.'
    });
  }
}

// Step 2: Role Authorization Factory (accepts single role or array of roles)
function requireRole(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    // If not authenticated, return 401
    if (!req.user) {
      return res.status(401).json({ success: false, statusCode: 401, error: 'Unauthorized' });
    }

    // If role not sufficient, return 403 Forbidden!
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        statusCode: 403,
        error: `403 Forbidden: Insufficient permissions. Requires one of [${roles.join(', ')}]. Your role is '${req.user.role}'.`
      });
    }

    // Role authorized!
    next();
  };
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// Issue Token by Selected Role
app.post('/api/auth/token-for-role', (req, res) => {
  const { role = 'user' } = req.body;
  const account = testAccounts[role] || testAccounts.user;

  const token = jwt.sign(
    { userId: account.id, username: account.username, role: account.role },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  res.json({
    success: true,
    issuedRole: account.role,
    user: account,
    token
  });
});

// ROUTE 1: Member Route (Accessible by user, moderator, admin)
app.get('/api/routes/member-feed', authenticateToken, requireRole(['user', 'moderator', 'admin']), (req, res) => {
  res.json({
    success: true,
    accessGrantedTo: req.user.role,
    data: 'Welcome to the Member Community Feed!'
  });
});

// ROUTE 2: Moderator Route (Accessible by moderator and admin)
app.get('/api/routes/moderator-queue', authenticateToken, requireRole(['moderator', 'admin']), (req, res) => {
  res.json({
    success: true,
    accessGrantedTo: req.user.role,
    data: 'Pending review queue: 5 posts flagged for review.'
  });
});

// ROUTE 3: Admin Only Route (Accessible strictly by admin)
app.get('/api/routes/admin-control', authenticateToken, requireRole('admin'), (req, res) => {
  res.json({
    success: true,
    accessGrantedTo: req.user.role,
    data: 'System Control Center: Full database and server reconfiguration access.'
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
  <title>Level 3: JWT Role-Based Access Control</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #ec4899;
      --primary-hover: #db2777;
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
    .container { max-width: 1060px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(236, 72, 153, 0.15);
      color: #f472b6;
      border: 1px solid rgba(236, 72, 153, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #f472b6, #ec4899);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .role-bar {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 22px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 24px;
    }
    .role-buttons { display: flex; gap: 8px; flex-wrap: wrap; }
    button {
      padding: 9px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;
    }
    button.btn-user { background: #3b82f6; color: white; }
    button.btn-mod { background: #f59e0b; color: black; }
    button.btn-admin { background: #a855f7; color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .route-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }
    .route-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .route-card h3 { font-size: 1.05rem; margin-bottom: 6px; }
    .route-card p { font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px; }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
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
    <span class="badge">Level 3: Role Authorization</span>
    <h1>JWT Role-Based Access Control (RBAC)</h1>
    <p class="lead">Experience how claims embedded inside verified tokens enforce access permissions without database lookups.</p>

    <!-- Role Switcher -->
    <div class="role-bar">
      <div>
        <div style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase;">Active Role in Token:</div>
        <strong id="activeRoleDisplay" style="color: #38bdf8; font-size: 1.1rem;">USER (John)</strong>
      </div>
      <div class="role-buttons">
        <button class="btn-user" onclick="switchRole('user')">👤 User Token</button>
        <button class="btn-mod" onclick="switchRole('moderator')">🛡️ Moderator Token</button>
        <button class="btn-admin" onclick="switchRole('admin')">👑 Admin Token</button>
      </div>
    </div>

    <!-- 3 Protected Routes Matrix -->
    <div class="route-grid">
      <!-- Route 1: Members -->
      <div class="route-card" style="border-top: 3px solid #3b82f6;">
        <div>
          <h3 style="color: #60a5fa;">1. Member Community</h3>
          <p>Requires: <code>['user', 'moderator', 'admin']</code>.</p>
        </div>
        <button class="secondary" onclick="testEndpoint('/api/routes/member-feed')">Test Member Endpoint</button>
      </div>

      <!-- Route 2: Moderators -->
      <div class="route-card" style="border-top: 3px solid #f59e0b;">
        <div>
          <h3 style="color: #fbbf24;">2. Moderator Queue</h3>
          <p>Requires: <code>['moderator', 'admin']</code>.</p>
        </div>
        <button class="secondary" onclick="testEndpoint('/api/routes/moderator-queue')">Test Moderator Endpoint</button>
      </div>

      <!-- Route 3: Admins -->
      <div class="route-card" style="border-top: 3px solid #a855f7;">
        <div>
          <h3 style="color: #c084fc;">3. Admin Control Center</h3>
          <p>Requires strictly: <code>'admin'</code>.</p>
        </div>
        <button class="secondary" onclick="testEndpoint('/api/routes/admin-control')">Test Admin Endpoint</button>
      </div>
    </div>

    <!-- Access Response Inspector -->
    <h2 style="font-size: 1.15rem; margin-bottom: 8px;">Authorization Decision Inspector:</h2>
    <div class="terminal-box" id="outputConsole">// Click a test endpoint above to see access decision...</div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: 401 Unauthorized vs 403 Forbidden:</h3>
      <p><strong>Question:</strong> "How do you enforce role-based access control with JWTs and what is the difference between HTTP 401 and 403?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "We embed the user's role inside the JWT payload upon login (e.g., <code>{ userId, role: 'admin' }</code>). In our middleware chain, <code>authenticateToken</code> runs first and sets <code>req.user = decoded</code>. Next, our <code>requireRole(['admin'])</code> middleware checks if <code>req.user.role</code> satisfies the allowed list. If the user provided no token or an invalid token, we return <strong>401 Unauthorized</strong> ('Authentication missing'). If the user provided a valid token but lacks the required role, we return <strong>403 Forbidden</strong> ('Authenticated, but permission denied')."
      </p>
    </div>
  </div>

  <script>
    let activeToken = '';

    async function switchRole(role) {
      const res = await fetch('/api/auth/token-for-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
      const data = await res.json();
      activeToken = data.token;

      const display = document.getElementById('activeRoleDisplay');
      display.innerText = data.issuedRole.toUpperCase() + ' (' + data.user.username + ')';
      display.style.color = role === 'admin' ? '#c084fc' : (role === 'moderator' ? '#fbbf24' : '#60a5fa');

      document.getElementById('outputConsole').innerText = 
        '✓ Switched active JWT token to role: [' + role.toUpperCase() + ']\\n' +
        'Token payload: ' + JSON.stringify(data.user) + '\\n\\n' +
        'Now test the 3 endpoints above!';
    }

    async function testEndpoint(url) {
      const res = await fetch(url, {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK (Allowed)' : (res.status === 403 ? '🚫 403 FORBIDDEN (Denied)' : '❌ ' + res.status);

      document.getElementById('outputConsole').innerText = 
        'STATUS:   ' + statusText + '\\n' +
        'ENDPOINT: ' + url + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }

    switchRole('user');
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
    console.log(`🟠 LEVEL 3: JWT Role-Based Access Control Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test User vs Moderator vs Admin permissions`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
