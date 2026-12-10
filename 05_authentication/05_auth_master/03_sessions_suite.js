// =============================================================================
// 👑 AUTH MASTER - PILLAR 3: Express Sessions (Stateful Auth Suite)
// =============================================================================
//
// 🧠 ARCHITECTURAL FOCUS:
// -----------------------------------------------------------------------------
// In Stateful Authentication:
//   1. The client sends credentials (email + password).
//   2. The server verifies against the database and creates a Session Record in RAM/Redis.
//   3. The server generates a random Session ID (e.g. `s:7c8b9...`) and sends it in an HttpOnly cookie.
//   4. On subsequent requests, the server looks up the Session ID in its store:
//      `Store.get(sessionId)` -> retrieves full user object.
//   5. REVOCATION IS INSTANT: Deleting the session record on the server immediately
//      kicks the user out on their next request!
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 8003;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Express Session Configuration
app.use(session({
  name: 'master_session_id',
  secret: 'master-session-cryptographic-secret-555',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false, // In prod: true
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 // 1 hour
  }
}));

// In-Memory Database with pre-hashed passwords
const usersDB = [];
(async () => {
  const hashUser = await bcrypt.hash('user123', 10);
  const hashAdmin = await bcrypt.hash('admin123', 10);

  usersDB.push(
    { id: 1, username: 'neo', email: 'neo@matrix.io', passwordHash: hashUser, role: 'user', balance: 500 },
    { id: 2, username: 'morpheus', email: 'morpheus@matrix.io', passwordHash: hashAdmin, role: 'admin', balance: 9999 }
  );
})();

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Stateful Login with Session Regeneration (Fixation Defense)
app.post('/api/session/login', async (req, res) => {
  const { email, password } = req.body;
  const user = usersDB.find(u => u.email.toLowerCase() === (email || '').toLowerCase());

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  // 🛡️ SECURITY MUST: Regenerate session ID upon privilege transition!
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Session allocation failed' });

    req.session.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      balance: user.balance
    };
    req.session.loginTime = new Date().toISOString();

    res.json({
      success: true,
      authModel: 'Stateful Session',
      sessionId: req.sessionID,
      user: req.session.user
    });
  });
});

// Protected Profile Endpoint
app.get('/api/session/profile', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: No active session found. Please log in.'
    });
  }

  res.json({
    success: true,
    sessionId: req.sessionID,
    user: req.session.user,
    sessionCookieDetails: req.session.cookie
  });
});

// Stateful Logout (Instant Revocation)
app.post('/api/session/logout', (req, res) => {
  req.session.destroy((err) => {
    res.clearCookie('master_session_id');
    res.json({
      success: true,
      message: 'Session destroyed in server memory! Subsequent requests will be rejected immediately.'
    });
  });
});

// -----------------------------------------------------------------------------
// 2. Interactive Visual Frontend
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Auth Master Suite • Pillar 3: Express Sessions</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #10b981;
      --accent-red: #f87171;
      --accent-cyan: #38bdf8;
      --text: #f9fafb;
      --text-muted: #9ca3af;
      --code-bg: #030712;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', sans-serif;
      min-height: 100vh;
      padding: 2.5rem 1.5rem;
    }
    .container { max-width: 1100px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--card-border); padding-bottom: 1.5rem; }
    .badge {
      display: inline-block;
      padding: 0.35rem 0.85rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent);
      border: 1px solid rgba(16, 185, 129, 0.3);
      margin-bottom: 0.75rem;
    }
    h1 { font-size: 2.1rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 0.5rem; }
    .subtitle { color: var(--text-muted); font-size: 1.05rem; }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
    @media (max-width: 768px) { .grid-2 { grid-template-columns: 1fr; } }

    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 1.5rem;
    }
    .card h2 { font-size: 1.2rem; margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; }

    .form-group { margin-bottom: 1rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.4rem; }
    input[type="text"], input[type="password"] {
      width: 100%;
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      color: var(--text);
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
    }

    .btn {
      width: 100%;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
    }
    .btn-emerald { background: #059669; color: white; }
    .btn-emerald:hover { background: #047857; }
    .btn-outline { background: transparent; border: 1px solid var(--card-border); color: var(--text-muted); }
    .btn-outline:hover { background: #1f2937; color: var(--text); }

    .log-box {
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      border-radius: 10px;
      padding: 1rem;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      color: #94a3b8;
      white-space: pre-wrap;
      word-break: break-all;
      min-height: 180px;
    }

    .interview-box {
      background: #1e1b4b;
      border: 1px solid #4338ca;
      border-radius: 12px;
      padding: 1.5rem;
      margin-top: 2rem;
    }
    .interview-badge {
      display: inline-block;
      background: #4f46e5;
      color: white;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      margin-bottom: 0.75rem;
    }
    .interview-q { font-size: 1.1rem; font-weight: 700; color: #e0e7ff; margin-bottom: 0.75rem; }
    .interview-a { font-size: 0.9rem; color: #c7d2fe; line-height: 1.6; }
    .interview-a ul { margin-left: 1.25rem; margin-top: 0.5rem; }
    .interview-a li { margin-bottom: 0.35rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <span class="badge">Master Suite • Pillar 3 of 5</span>
      <h1>Express Sessions (Stateful Auth)</h1>
      <p class="subtitle">Experience stateful server sessions, session fixation defense, and instant server-side revocation.</p>
    </header>

    <div class="grid-2">
      <!-- Session Login Form -->
      <div class="card">
        <h2>🔐 Stateful Session Login</h2>
        <div style="font-size: 0.8rem; color: var(--accent-cyan); margin-bottom: 1rem;">
          Demo Users: <code>neo@matrix.io</code> / <code>user123</code> or <code>morpheus@matrix.io</code> / <code>admin123</code>
        </div>

        <div class="form-group">
          <label>Email Address:</label>
          <input type="text" id="emailInput" value="neo@matrix.io">
        </div>
        <div class="form-group">
          <label>Password:</label>
          <input type="password" id="passwordInput" value="user123">
        </div>

        <button class="btn btn-emerald" onclick="login()">Log In & Allocate Session</button>

        <div style="display: flex; gap: 0.5rem; margin-top: 0.75rem;">
          <button class="btn btn-outline" onclick="getProfile()">Check Profile</button>
          <button class="btn btn-outline" style="color: var(--accent-red);" onclick="logout()">Logout</button>
        </div>
      </div>

      <!-- Server Session State Inspector -->
      <div class="card">
        <h2>🖥️ Server Session Store State</h2>
        <div class="log-box" id="sessionLog">Click "Log In" to allocate session...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">Senior Backend Interview Question</span>
      <div class="interview-q">"Why can't default MemoryStore be used in production, and how does Redis solve horizontal session scaling?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>MemoryStore Fatal Flaws:</strong> Default <code>MemoryStore</code> in Express stores sessions in Node.js process RAM. It leaks memory continuously (no automatic pruning of expired sessions) and sessions are lost immediately upon process restart.</li>
          <li><strong>Load Balancing Collapse:</strong> In production with multiple server instances behind an Nginx or AWS ALB load balancer, request #1 hits Server A (session created), but request #2 hits Server B (session not found!), forcing the user to re-login constantly.</li>
          <li><strong>The Redis Solution:</strong> A centralized Redis cluster acts as a shared, ultra-fast in-memory session store. All stateless Express worker nodes connect to the same Redis cluster, enabling instant session lookups, TTL auto-expiration, and seamless horizontal scaling.</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    async function login() {
      const email = document.getElementById('emailInput').value;
      const password = document.getElementById('passwordInput').value;

      const res = await fetch('/api/session/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      document.getElementById('sessionLog').textContent = JSON.stringify(data, null, 2);
    }

    async function getProfile() {
      const res = await fetch('/api/session/profile');
      const data = await res.json();
      document.getElementById('sessionLog').textContent = JSON.stringify(data, null, 2);
    }

    async function logout() {
      const res = await fetch('/api/session/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('sessionLog').textContent = JSON.stringify(data, null, 2);
    }

    // Auto check profile on load
    getProfile();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`👑 AUTH MASTER - PILLAR 3: Express Sessions`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
