// =============================================================================
// 🟡 STEP 2: Session-Based Authentication (Login, Logout & Middleware)
// =============================================================================
//
// 🧠 HOW SESSION-BASED AUTHENTICATION WORKS:
// -----------------------------------------------------------------------------
// 1. REGISTER:
//    - User sends { username, email, password }.
//    - Server hashes the password with bcrypt (10 rounds) and saves to DB.
//
// 2. LOGIN:
//    - User sends { email, password }.
//    - Server checks if user exists and compares password hash via `bcrypt.compare()`.
//    - If valid, the server saves user details directly onto the session object:
//      `req.session.user = { id: user.id, username: user.username, role: user.role };`
//    - Express-session automatically issues the cookie to the client.
//
// 3. AUTHENTICATION MIDDLEWARE (`requireAuth`):
//    - Protects private routes (e.g. `/api/dashboard`, `/api/profile`).
//    - Simply checks: `if (!req.session || !req.session.user) { return res.status(401); }`
//    - If authenticated, calls `next()`. The route handler can immediately access `req.session.user`.
//
// 4. LOGOUT (The 2-Step Rule):
//    - ⚠️ Common Junior Mistake: Only clearing the cookie or only calling req.session.destroy().
//    - PROPER WAY:
//        Step A: `req.session.destroy()` (removes the session from server storage).
//        Step B: `res.clearCookie('session_auth_id')` (removes the cookie from the browser).
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Session Configuration
// -----------------------------------------------------------------------------
app.use(session({
  name: 'session_auth_id',
  secret: 'step2-auth-secret-key-987654321',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,              // Shield against XSS attacks
    secure: false,               // Set to true in HTTPS production
    maxAge: 1000 * 60 * 30       // 30 minutes lifespan
  }
}));

// In-Memory Database for Users
const usersDB = [];

// Seed an initial user for instant testing
(async () => {
  const hashedPassword = await bcrypt.hash('password123', 10);
  usersDB.push({
    id: 1,
    username: 'alex_coder',
    email: 'alex@example.com',
    passwordHash: hashedPassword,
    createdAt: new Date().toISOString()
  });
})();

// -----------------------------------------------------------------------------
// 2. Authentication Middleware
// -----------------------------------------------------------------------------
/**
 * Guards private routes. If no user is logged into the session, blocks access!
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      success: false,
      error: '401 Unauthorized: You must be logged in to access this resource.',
      loginHint: 'POST credentials to /api/auth/login first!'
    });
  }
  // User is authenticated! Move to the actual route handler
  next();
}

// -----------------------------------------------------------------------------
// 3. API Endpoints
// -----------------------------------------------------------------------------

// REGISTER NEW USER
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ success: false, error: 'All fields are required' });
    }

    const existingUser = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existingUser) {
      return res.status(409).json({ success: false, error: 'User with this email already exists' });
    }

    // Hash password with bcrypt
    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = {
      id: usersDB.length + 1,
      username,
      email: email.toLowerCase(),
      passwordHash,
      createdAt: new Date().toISOString()
    };
    usersDB.push(newUser);

    res.status(201).json({
      success: true,
      message: `User ${username} registered successfully! You can now log in.`,
      user: { id: newUser.id, username: newUser.username, email: newUser.email }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// LOGIN WITH SESSION CREATION
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password required' });
    }

    const user = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    // Verify password hash
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    // 🌟 ESTABLISH SESSION: Save the authenticated user to req.session
    req.session.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      loginTime: new Date().toLocaleTimeString()
    };

    res.json({
      success: true,
      message: `Welcome back, ${user.username}! Session created.`,
      sessionId: req.sessionID,
      currentUser: req.session.user
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET CURRENT LOGGED IN USER STATUS (/api/auth/me)
app.get('/api/auth/me', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.json({
      isAuthenticated: false,
      user: null,
      message: 'No active session. User is a guest.'
    });
  }

  res.json({
    isAuthenticated: true,
    sessionId: req.sessionID,
    user: req.session.user
  });
});

// PROTECTED DASHBOARD (Requires requireAuth)
app.get('/api/protected/dashboard', requireAuth, (req, res) => {
  res.json({
    success: true,
    message: 'Access GRANTED to Protected Member Dashboard!',
    memberData: {
      accountBalance: '$24,850.00',
      secretNote: 'Only authenticated session holders can see this sensitive data.',
      authenticatedAs: req.session.user
    }
  });
});

// LOGOUT (2-Step Session Destruction)
app.post('/api/auth/logout', (req, res) => {
  if (!req.session) {
    return res.json({ success: true, message: 'No session was active' });
  }

  const destroyedId = req.sessionID;

  // Step 1: Destroy session in server store
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, error: 'Failed to destroy session' });
    }

    // Step 2: Clear cookie in client browser
    res.clearCookie('session_auth_id');

    res.json({
      success: true,
      message: 'Logged out successfully! Server session destroyed & client cookie cleared.',
      purgedSessionId: destroyedId
    });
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
  <title>Level 2: Session Login, Logout & Middleware</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #f59e0b;
      --primary-hover: #d97706;
      --accent: #38bdf8;
      --emerald: #10b981;
      --rose: #ef4444;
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
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #fbbf24, #f97316);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .status-bar {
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
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 14px;
      border-radius: 9999px;
      font-size: 0.85rem;
      font-weight: 700;
    }
    .pill-guest { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); }
    .pill-auth { background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); }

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
      display: flex;
      flex-direction: column;
    }
    .card h2 {
      font-size: 1.15rem;
      font-weight: 700;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .form-group { margin-bottom: 14px; }
    label { display: block; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); margin-bottom: 6px; }
    input {
      width: 100%;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #090d16;
      color: var(--text);
      font-size: 0.95rem;
      outline: none;
    }
    input:focus { border-color: var(--primary); }

    .btn-row { display: flex; gap: 10px; margin-top: auto; }
    button {
      flex: 1;
      padding: 11px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
    }
    button.primary { background: var(--primary); color: #000; }
    button.primary:hover { background: var(--primary-hover); }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }
    button.danger { background: var(--rose); color: white; }
    button.danger:hover { background: #dc2626; }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 230px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
      margin-top: 14px;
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
    <span class="badge">Level 2: Authentication</span>
    <h1>Session Login, Logout & Middleware</h1>
    <p class="lead">See how users authenticate, how <code>requireAuth</code> protects routes, and why logout requires a 2-step cleanup.</p>

    <!-- Top Status Bar -->
    <div class="status-bar">
      <div>
        <span style="color: var(--text-muted); font-size: 0.9rem;">Status: </span>
        <span id="authBadge" class="pill pill-guest">🔴 Guest (Not Logged In)</span>
      </div>
      <div id="sessionUserDesc" style="font-size: 0.9rem; color: var(--text-muted); font-family: 'JetBrains Mono', monospace;">
        req.session.user = undefined
      </div>
    </div>

    <div class="grid">
      <!-- Card 1: Login Form -->
      <div class="card">
        <h2><span>🔑</span> 1. Login to Establish Session</h2>
        <div style="margin-bottom: 12px;">
          <button class="secondary" style="width: 100%; font-size: 0.8rem; padding: 6px;" onclick="fillTestAccount()">⚡ Fill Pre-seeded User (Alex)</button>
        </div>
        <div class="form-group">
          <label>Email Address</label>
          <input type="email" id="loginEmail" placeholder="alex@example.com" value="alex@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="loginPass" placeholder="password123" value="password123">
        </div>
        <div class="btn-row">
          <button class="primary" onclick="doLogin()">🚀 Log In</button>
          <button class="danger" onclick="doLogout()">🚪 Log Out</button>
        </div>
      </div>

      <!-- Card 2: Protected Member Area -->
      <div class="card">
        <h2><span>🛡️</span> 2. Test Protected Route</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          The route <code>/api/protected/dashboard</code> uses the <code>requireAuth</code> middleware. If you're not logged in, it responds with <strong>401 Unauthorized</strong>!
        </p>
        <div class="btn-row">
          <button class="secondary" style="background: #3b82f6; color: white;" onclick="fetchProtectedDashboard()">📊 Access /api/protected/dashboard</button>
          <button class="secondary" onclick="checkAuthMe()">🔍 Check /api/auth/me</button>
        </div>
        <div class="terminal-box" id="dashboardOutput">// Click "Access Dashboard" to test middleware...</div>
      </div>
    </div>

    <!-- Registration Card -->
    <div class="card" style="margin-bottom: 24px;">
      <h2><span>📝</span> Register a New Account</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px;">
        <div>
          <label>Username</label>
          <input type="text" id="regUser" placeholder="e.g. shiva_dev">
        </div>
        <div>
          <label>Email</label>
          <input type="email" id="regEmail" placeholder="shiva@example.com">
        </div>
        <div>
          <label>Password</label>
          <input type="password" id="regPass" placeholder="secret456">
        </div>
      </div>
      <div style="margin-top: 14px;">
        <button class="secondary" style="background: #10b981; color: white; width: 100%;" onclick="doRegister()">✨ Register Account</button>
      </div>
      <div id="regFeedback" style="margin-top: 10px; font-size: 0.85rem;"></div>
    </div>

    <!-- Interview Explanation Box -->
    <div class="interview-card">
      <h3><span>🎤</span> How to explain this in an Interview:</h3>
      <p><strong>Question:</strong> "How do you implement user authentication with sessions in Express?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem; margin-bottom: 10px;">
        <strong>Your Answer:</strong> "When the user sends credentials, the server verifies the password hash using <code>bcrypt.compare()</code>. If valid, we store the user payload directly on the session object: <code>req.session.user = { id, username }</code>. Express-session handles issuing the signed session cookie. For protected routes, we create a <code>requireAuth</code> middleware that checks <code>if (!req.session.user) return res.status(401)</code>. Finally, to log out securely, we run a 2-step cleanup: <code>req.session.destroy()</code> to delete from server store, and <code>res.clearCookie()</code> to remove the cookie from the browser."
      </p>
    </div>
  </div>

  <script>
    function fillTestAccount() {
      document.getElementById('loginEmail').value = 'alex@example.com';
      document.getElementById('loginPass').value = 'password123';
    }

    async function checkAuthMe() {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      updateAuthUI(data);
      document.getElementById('dashboardOutput').innerText = JSON.stringify(data, null, 2);
    }

    function updateAuthUI(data) {
      const badge = document.getElementById('authBadge');
      const desc = document.getElementById('sessionUserDesc');
      if (data.isAuthenticated) {
        badge.className = 'pill pill-auth';
        badge.innerHTML = '🟢 Logged In as: ' + data.user.username;
        desc.innerText = 'Session ID: ' + data.sessionId.substring(0, 12) + '...';
      } else {
        badge.className = 'pill pill-guest';
        badge.innerHTML = '🔴 Guest (Not Logged In)';
        desc.innerText = 'req.session.user = undefined';
      }
    }

    async function doLogin() {
      const email = document.getElementById('loginEmail').value;
      const password = document.getElementById('loginPass').value;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      document.getElementById('dashboardOutput').innerText = JSON.stringify(data, null, 2);
      checkAuthMe();
    }

    async function doLogout() {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('dashboardOutput').innerText = JSON.stringify(data, null, 2);
      checkAuthMe();
    }

    async function fetchProtectedDashboard() {
      const res = await fetch('/api/protected/dashboard');
      const data = await res.json();
      document.getElementById('dashboardOutput').innerText = JSON.stringify(data, null, 2);
      checkAuthMe();
    }

    async function doRegister() {
      const username = document.getElementById('regUser').value;
      const email = document.getElementById('regEmail').value;
      const password = document.getElementById('regPass').value;
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password })
      });
      const data = await res.json();
      const fb = document.getElementById('regFeedback');
      if (data.success) {
        fb.style.color = '#34d399';
        fb.innerText = '✓ ' + data.message;
        document.getElementById('loginEmail').value = email;
        document.getElementById('loginPass').value = password;
      } else {
        fb.style.color = '#f87171';
        fb.innerText = '✗ ' + data.error;
      }
    }

    checkAuthMe();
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
    console.log(`🟡 STEP 2: Session-Based Authentication Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test login, logout & protected dashboard`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
