// =============================================================================
// 🟣 STEP 4: Role-Based Access Control (RBAC) & Session Expiration
// =============================================================================
//
// 🧠 AUTHENTICATION vs AUTHORIZATION:
// -----------------------------------------------------------------------------
// | Concept          | Question Answered           | HTTP Status Code  | Example                   |
// |------------------|-----------------------------|-------------------|---------------------------|
// | Authentication   | "Who are you?"              | 401 Unauthorized  | Missing / invalid session |
// | Authorization    | "Do you have permission?"   | 403 Forbidden     | User visiting Admin route |
//
// 🛡️ ROLE-BASED ACCESS CONTROL (RBAC) WITH SESSIONS:
// -----------------------------------------------------------------------------
// When a user logs in, we attach their role:
//   req.session.user = { id: 1, username: 'shiva', role: 'admin' };
//
// Then we write a higher-order middleware factory `requireRole(allowedRoles)`:
//   app.get('/api/admin', requireRole(['admin']), handler);
//
// ⏱️ SESSION EXPIRATION: ROLLING vs FIXED:
// -----------------------------------------------------------------------------
// - `rolling: false`: Cookie expires strictly after `maxAge` milliseconds from creation.
// - `rolling: true`: EVERY time the user sends a request, the expiration clock resets!
//    Active users stay logged in; idle users get automatically logged out.
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3004;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Session Configuration with Rolling Sessions
// -----------------------------------------------------------------------------
app.use(session({
  name: 'rbac_session_id',
  secret: 'rbac-and-session-timeout-super-secret-key-777',
  resave: false,
  saveUninitialized: false,
  rolling: true,                  // 🔄 Active requests reset the maxAge expiration timer!
  cookie: {
    httpOnly: true,
    secure: false,
    maxAge: 1000 * 60 * 2         // 2 Minutes for easy demonstration
  }
}));

// Pre-seeded users with distinct roles
const demoUsers = [
  { id: 1, username: 'john_user', email: 'john@example.com', pass: 'pass123', role: 'user' },
  { id: 2, username: 'sarah_mod', email: 'sarah@example.com', pass: 'mod123', role: 'moderator' },
  { id: 3, username: 'shiva_admin', email: 'admin@example.com', pass: 'admin123', role: 'admin' }
];

// Hash all passwords on startup
demoUsers.forEach(u => {
  u.passwordHash = bcrypt.hashSync(u.pass, 10);
});

// -----------------------------------------------------------------------------
// 2. Authentication & Authorization Middleware
// -----------------------------------------------------------------------------

/**
 * 1. Checks if the user is authenticated (401 Unauthorized if not)
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: You must be logged in to view this resource.'
    });
  }
  next();
}

/**
 * 2. Checks if the authenticated user possesses an allowed role (403 Forbidden if not)
 * Accepts either a single role string e.g. 'admin' or an array ['admin', 'moderator']
 */
function requireRole(allowedRoles) {
  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    // Step A: Must be logged in first!
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        success: false,
        statusCode: 401,
        error: '401 Unauthorized: Please log in first.'
      });
    }

    const userRole = req.session.user.role;

    // Step B: Check role permission
    if (!rolesArray.includes(userRole)) {
      return res.status(403).json({
        success: false,
        statusCode: 403,
        error: `403 Forbidden: Access denied. Required role(s): [${rolesArray.join(', ')}]. Your role is '${userRole}'.`
      });
    }

    // Permission granted!
    next();
  };
}

// -----------------------------------------------------------------------------
// 3. API Endpoints
// -----------------------------------------------------------------------------

// Quick Login by Role
app.post('/api/auth/login-role', (req, res) => {
  const { role } = req.body;
  const user = demoUsers.find(u => u.role === role);

  if (!user) {
    return res.status(400).json({ success: false, error: 'Unknown role selected' });
  }

  // Regenerate session for security
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Session creation failed' });

    req.session.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      loginTimestamp: new Date().toLocaleTimeString()
    };

    res.json({
      success: true,
      message: `Authenticated as ${user.username} with role [${user.role.toUpperCase()}]`,
      currentUser: req.session.user
    });
  });
});

// Check Session & Expiration TTL
app.get('/api/auth/session-info', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.json({
      isAuthenticated: false,
      user: null,
      remainingSeconds: 0
    });
  }

  res.json({
    isAuthenticated: true,
    user: req.session.user,
    remainingSeconds: Math.round(req.session.cookie.maxAge / 1000)
  });
});

// PUBLIC ROUTE: Accessible by anyone
app.get('/api/routes/public', (req, res) => {
  res.json({
    success: true,
    route: '/api/routes/public',
    access: 'EVERYONE (Guests, Users, Admins)',
    data: 'Public news and general announcements.'
  });
});

// MEMBER ROUTE: Accessible by ANY logged in user (user, moderator, admin)
app.get('/api/routes/member-profile', requireAuth, (req, res) => {
  res.json({
    success: true,
    route: '/api/routes/member-profile',
    access: 'MEMBER ONLY (Any Authenticated Role)',
    welcome: `Hello ${req.session.user.username}!`,
    secretMemberData: { loyaltyPoints: 3400, tier: 'Silver' }
  });
});

// MODERATOR ROUTE: Accessible by 'moderator' AND 'admin'
app.get('/api/routes/moderator-queue', requireRole(['moderator', 'admin']), (req, res) => {
  res.json({
    success: true,
    route: '/api/routes/moderator-queue',
    access: 'MODERATOR OR ADMIN',
    queueData: {
      pendingReviewPosts: 12,
      reportedUsers: 3,
      action: 'Can approve or flag content.'
    }
  });
});

// ADMIN ONLY ROUTE: Accessible strictly by 'admin'
app.get('/api/routes/admin-command', requireRole('admin'), (req, res) => {
  res.json({
    success: true,
    route: '/api/routes/admin-command',
    access: 'ADMIN ONLY',
    adminData: {
      databaseStatus: 'HEALTHY (PostgreSQL)',
      serverUptime: process.uptime().toFixed(1) + 's',
      registeredUsers: demoUsers.length,
      action: 'Can delete databases and alter system configurations.'
    }
  });
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('rbac_session_id');
    res.json({ success: true, message: 'Logged out' });
  });
});

// -----------------------------------------------------------------------------
// 4. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 4: RBAC & Session Expiration</title>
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
    .container { max-width: 1080px; margin: 0 auto; }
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

    .role-bar {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px 22px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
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
    button.btn-logout { background: #ef4444; color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .route-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }
    .route-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .route-card h3 { font-size: 0.95rem; margin-bottom: 6px; }
    .route-card p { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px; }

    .timer-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
      color: var(--amber);
      background: rgba(245, 158, 11, 0.1);
      border: 1px solid rgba(245, 158, 11, 0.3);
      padding: 4px 10px;
      border-radius: 6px;
    }

    .output-console {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 260px;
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
    <span class="badge">Level 4: RBAC & Lifecycle</span>
    <h1>Role-Based Access Control & Rolling Expiry</h1>
    <p class="lead">Learn how to restrict endpoints by user roles (User vs Moderator vs Admin) and how <code>rolling: true</code> keeps active users logged in.</p>

    <!-- Top Role Switcher -->
    <div class="role-bar">
      <div>
        <div style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase;">Current Session Role:</div>
        <div id="activeRoleText" style="font-size: 1.1rem; font-weight: 700; color: #f472b6;">GUEST (None)</div>
      </div>

      <div>
        <span style="font-size: 0.8rem; color: var(--text-muted);">Session Idle TTL: </span>
        <span class="timer-badge" id="ttlDisplay">0s</span>
      </div>

      <div class="role-buttons">
        <button class="btn-user" onclick="loginRole('user')">👤 User</button>
        <button class="btn-mod" onclick="loginRole('moderator')">🛡️ Moderator</button>
        <button class="btn-admin" onclick="loginRole('admin')">👑 Admin</button>
        <button class="btn-logout" onclick="doLogout()">🚪 Logout</button>
      </div>
    </div>

    <!-- 4 Route Testing Matrix -->
    <h2 style="font-size: 1.15rem; margin-bottom: 14px;">Test Route Authorization Matrix:</h2>
    <div class="route-grid">
      <!-- Route 1: Public -->
      <div class="route-card" style="border-top: 3px solid #6b7280;">
        <div>
          <h3>🌐 Public Route</h3>
          <p>Everyone can access without logging in.</p>
        </div>
        <button class="secondary" onclick="testRoute('/api/routes/public')">Test /api/routes/public</button>
      </div>

      <!-- Route 2: Member -->
      <div class="route-card" style="border-top: 3px solid #3b82f6;">
        <div>
          <h3>👥 Member Profile</h3>
          <p>Requires <code>requireAuth</code>. Any logged-in role allowed.</p>
        </div>
        <button class="secondary" style="background: #3b82f633; color: #93c5fd;" onclick="testRoute('/api/routes/member-profile')">Test /api/routes/member-profile</button>
      </div>

      <!-- Route 3: Moderator -->
      <div class="route-card" style="border-top: 3px solid #f59e0b;">
        <div>
          <h3>🛡️ Moderator Queue</h3>
          <p>Requires <code>requireRole(['moderator', 'admin'])</code>.</p>
        </div>
        <button class="secondary" style="background: #f59e0b33; color: #fcd34d;" onclick="testRoute('/api/routes/moderator-queue')">Test /api/routes/moderator-queue</button>
      </div>

      <!-- Route 4: Admin -->
      <div class="route-card" style="border-top: 3px solid #a855f7;">
        <div>
          <h3>⚡ Admin Command</h3>
          <p>Requires strictly <code>requireRole('admin')</code>.</p>
        </div>
        <button class="secondary" style="background: #a855f733; color: #d8b4fe;" onclick="testRoute('/api/routes/admin-command')">Test /api/routes/admin-command</button>
      </div>
    </div>

    <!-- Console Output -->
    <h2 style="font-size: 1.15rem; margin-bottom: 8px;">Server Response Inspector:</h2>
    <div class="output-console" id="consoleOutput">// Click any route button above to test access response...</div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: 401 Unauthorized vs 403 Forbidden:</h3>
      <p><strong>Question:</strong> "What is the difference between HTTP 401 and 403, and how do you implement both with Express sessions?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "401 Unauthorized means the user is not authenticated at all (they have not logged in or their session expired). We return 401 in our <code>requireAuth</code> middleware when <code>!req.session.user</code>. On the other hand, 403 Forbidden means the server knows who the user is, but they lack the required permission or role to perform the action. We return 403 in our <code>requireRole</code> middleware when <code>user.role !== 'admin'</code>."
      </p>
    </div>
  </div>

  <script>
    let timerInterval = null;

    async function loginRole(role) {
      const res = await fetch('/api/auth/login-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
      const data = await res.json();
      document.getElementById('consoleOutput').innerText = JSON.stringify(data, null, 2);
      refreshSessionInfo();
    }

    async function doLogout() {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('consoleOutput').innerText = JSON.stringify(data, null, 2);
      refreshSessionInfo();
    }

    async function testRoute(url) {
      const res = await fetch(url);
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK' : (res.status === 401 ? '❌ 401 UNAUTHORIZED' : '🚫 403 FORBIDDEN');
      document.getElementById('consoleOutput').innerText = 
        'HTTP STATUS: ' + statusText + '\\n' +
        'URL: ' + url + '\\n\\n' +
        JSON.stringify(data, null, 2);
      refreshSessionInfo();
    }

    async function refreshSessionInfo() {
      const res = await fetch('/api/auth/session-info');
      const data = await res.json();
      const roleText = document.getElementById('activeRoleText');
      const ttl = document.getElementById('ttlDisplay');

      if (data.isAuthenticated) {
        roleText.innerText = data.user.username + ' (' + data.user.role.toUpperCase() + ')';
        roleText.style.color = data.user.role === 'admin' ? '#c084fc' : (data.user.role === 'moderator' ? '#fcd34d' : '#93c5fd');
        ttl.innerText = data.remainingSeconds + 's remaining';
      } else {
        roleText.innerText = 'GUEST (None)';
        roleText.style.color = '#ef4444';
        ttl.innerText = '0s';
      }
    }

    // Auto-poll TTL every 3 seconds to keep timer accurate
    setInterval(refreshSessionInfo, 3000);
    refreshSessionInfo();
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 5. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟣 STEP 4: RBAC & Session Expiration Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test User vs Moderator vs Admin permissions`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
