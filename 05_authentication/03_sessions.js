// =============================================================================
// 🗄️ STEP 24: Sessions & Stateful Authentication Master Hub
// =============================================================================
//
// 💡 MODULAR STEP-BY-STEP LEARNING FOLDER CREATED:
// -----------------------------------------------------------------------------
// If you prefer to learn sessions gradually from Basic to Advanced with dedicated
// simple files, check out the new `05_authentication/03_sessions/` directory:
//
//   🟢 Step 1: 05_authentication/03_sessions/01_basic_session.js
//              - Fundamentals, Coat Check model & Visit counter (npm run session:1)
//
//   🟡 Step 2: 05_authentication/03_sessions/02_session_auth_login.js
//              - Login, bcrypt, requireAuth middleware & 2-step logout (npm run session:2)
//
//   🟠 Step 3: 05_authentication/03_sessions/03_session_fixation_security.js
//              - Session fixation attacks & req.session.regenerate() (npm run session:3)
//
//   🟣 Step 4: 05_authentication/03_sessions/04_session_rbac_permissions.js
//              - RBAC, 401 vs 403, and rolling session expiration (npm run session:4)
//
//   🔴 Step 5: 05_authentication/03_sessions/05_session_store_deepdive.js
//              - MemoryStore vs Redis/DB & Multi-device revocation (npm run session:5)
//
//   📖 README:  05_authentication/03_sessions/README.md
//              - Full interview cheat sheet, architecture diagrams & FAQs
//
// 🧠 WHAT IS A SESSION?
// -----------------------------------------------------------------------------
// In the Cookies step, we saw that you COULD store user data in cookies.
// But storing user data on the client has major drawbacks:
//   - Cookie size limit is 4KB.
//   - Sensitive data (even signed) is visible to the user.
//   - Revoking a user's session from the server is difficult.
//
// SESSIONS solve this with a "Coat Check" model:
//   1. CLIENT logs in with username & password.
//   2. SERVER verifies credentials and creates a session record in SERVER MEMORY
//      (or Redis / PostgreSQL in production).
//   3. SERVER hands the client a tiny "claim ticket" (Session ID, e.g. `connect.sid`)
//      stored inside an HttpOnly cookie.
//   4. On future requests, client sends ONLY the Session ID cookie.
//   5. SERVER looks up the Session ID in its memory to find the user's data!
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Express Session Configuration
// -----------------------------------------------------------------------------
const SESSION_SECRET = process.env.SESSION_SECRET || 'super-secure-session-signing-secret-key-999!';

app.use(session({
  name: 'app_session_id',        // Custom cookie name (replaces default 'connect.sid' to obscure tech stack)
  secret: SESSION_SECRET,        // Secret used to sign the session ID cookie (HMAC)
  resave: false,                 // Don't save session if unmodified (saves store resources)
  saveUninitialized: false,      // Don't create session until something is stored (GDPR compliant)
  cookie: {
    httpOnly: true,              // 🛡️ XSS Defense: JS cannot access this cookie
    secure: false,               // Set to true in production with HTTPS
    sameSite: 'lax',             // 🛡️ CSRF Defense
    maxAge: 1000 * 60 * 30       // Session lifespan: 30 minutes
  }
}));

// In-Memory User Database
const usersDB = [];

// Seed default users for immediate testing
(async () => {
  const userHash = await bcrypt.hash('password123', 10);
  const adminHash = await bcrypt.hash('admin123', 10);
  usersDB.push(
    { id: 1, username: 'john_doe', email: 'john@example.com', passwordHash: userHash, role: 'user' },
    { id: 2, username: 'admin_shiva', email: 'admin@example.com', passwordHash: adminHash, role: 'admin' }
  );
})();

// -----------------------------------------------------------------------------
// 2. Authentication Middleware
// -----------------------------------------------------------------------------

/**
 * Middleware: Verify that the user has an active, authenticated session
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: You must be logged in to access this resource.',
      loginUrl: '/api/auth/login'
    });
  }
  next();
}

/**
 * Middleware: Role-Based Access Control (RBAC)
 */
function requireRole(requiredRole) {
  return (req, res, next) => {
    // First ensure authenticated
    if (!req.session || !req.session.user) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Please log in.' });
    }

    if (req.session.user.role !== requiredRole) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: Requires '${requiredRole}' role. Your role is '${req.session.user.role}'.`
      });
    }

    next();
  };
}

// -----------------------------------------------------------------------------
// 3. API Endpoints
// -----------------------------------------------------------------------------

// REGISTER
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, role = 'user' } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ success: false, error: 'All fields are required' });
    }

    const exists = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      return res.status(409).json({ success: false, error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      id: usersDB.length + 1,
      username,
      email: email.toLowerCase(),
      passwordHash,
      role: role === 'admin' ? 'admin' : 'user'
    };
    usersDB.push(newUser);

    res.status(201).json({
      success: true,
      message: 'Registration successful! You can now log in.',
      user: { id: newUser.id, username: newUser.username, role: newUser.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// LOGIN with Session Regeneration (Mitigates Session Fixation)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password required' });
    }

    const user = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    // 🛡️ CRITICAL SECURITY STEP: Regenerate session ID upon login!
    // Prevents Session Fixation attacks where attacker pre-seeds a session ID.
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Failed to create secure session' });
      }

      // Attach user payload to the server-side session object
      req.session.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        loggedInAt: new Date().toISOString()
      };

      // Also track request counter for this specific session
      req.session.visitCount = 1;

      res.json({
        success: true,
        message: `Welcome ${user.username}! Session established.`,
        sessionId: req.sessionID,
        user: req.session.user,
        cookieConfig: {
          name: 'app_session_id',
          httpOnly: true,
          maxAge: '30 minutes'
        }
      });
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET CURRENT USER / SESSION STATUS
app.get('/api/auth/me', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.json({
      isAuthenticated: false,
      user: null,
      message: 'No active session found. Please log in.'
    });
  }

  // Increment session visit counter
  req.session.visitCount = (req.session.visitCount || 0) + 1;

  res.json({
    isAuthenticated: true,
    sessionId: req.sessionID,
    sessionUser: req.session.user,
    sessionVisitCount: req.session.visitCount,
    cookieExpiresInSeconds: Math.round(req.session.cookie.maxAge / 1000)
  });
});

// PROTECTED MEMBER ROUTE
app.get('/api/protected/dashboard', requireAuth, (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to the Protected User Dashboard!',
    secretUserData: {
      accountBalance: '$14,250.00',
      loyaltyTier: 'Gold Member',
      currentUser: req.session.user
    }
  });
});

// PROTECTED ADMIN ROUTE
app.get('/api/protected/admin', requireRole('admin'), (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to the Secure Admin Control Center!',
    adminPrivileges: {
      serverUptime: process.uptime().toFixed(2) + ' seconds',
      registeredUsersCount: usersDB.length,
      usersList: usersDB.map(u => ({ id: u.id, username: u.username, role: u.role }))
    }
  });
});

// LOGOUT (Destroy Session & Clear Cookie)
app.post('/api/auth/logout', (req, res) => {
  if (!req.session) {
    return res.json({ success: true, message: 'Already logged out' });
  }

  const destroyedSessionId = req.sessionID;

  // 1. Destroy server-side session in store
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, error: 'Could not log out' });
    }

    // 2. Clear client-side cookie
    res.clearCookie('app_session_id');

    res.json({
      success: true,
      message: 'Session destroyed on server and cookie cleared on client.',
      purgedSessionId: destroyedSessionId
    });
  });
});

// -----------------------------------------------------------------------------
// 4. Interactive Web GUI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>🗄️ Express Sessions & Stateful Auth Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0d1117;
      --card: #161b22;
      --card-border: #30363d;
      --accent: #8957e5;
      --accent-hover: #7c3aed;
      --emerald: #238636;
      --rose: #da3633;
      --amber: #d29922;
      --text: #c9d1d9;
      --text-muted: #8b949e;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 30px 20px;
      line-height: 1.6;
    }
    .container { max-width: 1100px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 30px; }
    h1 { font-size: 2.2rem; font-weight: 700; background: linear-gradient(135deg, #a78bfa, #f472b6); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); font-size: 1.05rem; margin-top: 8px; }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px; margin-bottom: 30px; }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.4);
    }
    .card h2 { font-size: 1.2rem; font-weight: 600; margin-bottom: 14px; display: flex; align-items: center; gap: 8px; }

    .form-group { margin-bottom: 14px; }
    label { display: block; font-size: 0.85rem; font-weight: 500; color: var(--text-muted); margin-bottom: 6px; }
    input, select {
      width: 100%;
      padding: 10px 14px;
      border-radius: 6px;
      border: 1px solid var(--card-border);
      background: #0d1117;
      color: var(--text);
      font-size: 0.95rem;
      outline: none;
    }
    input:focus, select:focus { border-color: var(--accent); }

    button {
      width: 100%;
      padding: 11px 16px;
      border: none;
      border-radius: 6px;
      background: var(--accent);
      color: white;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      transition: all 0.2s;
    }
    button:hover { background: var(--accent-hover); }
    button.danger { background: var(--rose); }
    button.danger:hover { background: #b62324; }
    button.success { background: var(--emerald); }
    button.success:hover { background: #2ea043; }
    button.secondary { background: #21262d; border: 1px solid var(--card-border); }
    button.secondary:hover { background: #30363d; }

    .result-box {
      margin-top: 14px;
      padding: 14px;
      background: #0d1117;
      border: 1px solid var(--card-border);
      border-radius: 6px;
      font-family: 'Fira Code', monospace;
      font-size: 0.82rem;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 240px;
      overflow-y: auto;
      color: #58a6ff;
    }

    .status-pill {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .pill-offline { background: #da363325; color: #f85149; border: 1px solid #da3633; }
    .pill-online { background: #23863625; color: #3fb950; border: 1px solid #238636; }

    .info-card {
      background: #161b22;
      border: 1px solid var(--card-border);
      border-left: 4px solid var(--accent);
      padding: 16px;
      border-radius: 6px;
      margin-bottom: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🗄️ Express Session & Stateful Auth Lab</h1>
      <p class="subtitle">Experience how server-side sessions authenticate requests, enforce RBAC roles, and prevent session fixation.</p>
    </header>

    <!-- Step-by-Step Modular Learning Directory Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b, #111827); border: 1px solid #4338ca; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
        <h2 style="font-size: 1.15rem; color: #a5b4fc; margin: 0;">📚 Divided Step-by-Step Learning Directory (sessions/)</h2>
        <span style="font-size: 0.8rem; background: #4338ca; color: #e0e7ff; padding: 3px 10px; border-radius: 999px; font-weight: 600;">5 Focused Standalone Modules</span>
      </div>
      <p style="font-size: 0.88rem; color: #cbd5e1; margin-bottom: 14px;">
        To make sessions easy to learn without overwhelming you in one huge file, this topic has been divided into 5 simple-to-advanced lessons with individual frontends:
      </p>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; font-size: 0.82rem;">
        <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; border-left: 3px solid #10b981;">
          <strong style="color: #34d399;">🟢 Step 1: Basics</strong><br>
          <span style="color: #94a3b8;">Coat check & Counter</span><br>
          <code style="color: #cbd5e1;">npm run session:1</code>
        </div>
        <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; border-left: 3px solid #f59e0b;">
          <strong style="color: #fbbf24;">🟡 Step 2: Auth</strong><br>
          <span style="color: #94a3b8;">Login & 2-step logout</span><br>
          <code style="color: #cbd5e1;">npm run session:2</code>
        </div>
        <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; border-left: 3px solid #ec4899;">
          <strong style="color: #f472b6;">🟠 Step 3: Security</strong><br>
          <span style="color: #94a3b8;">Fixation & regenerate</span><br>
          <code style="color: #cbd5e1;">npm run session:3</code>
        </div>
        <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; border-left: 3px solid #a855f7;">
          <strong style="color: #c084fc;">🟣 Step 4: RBAC</strong><br>
          <span style="color: #94a3b8;">Roles & rolling TTL</span><br>
          <code style="color: #cbd5e1;">npm run session:4</code>
        </div>
        <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; border-left: 3px solid #06b6d4;">
          <strong style="color: #22d3ee;">🔴 Step 5: Stores</strong><br>
          <span style="color: #94a3b8;">Redis & multi-device</span><br>
          <code style="color: #cbd5e1;">npm run session:5</code>
        </div>
      </div>
    </div>

    <div class="info-card">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <div>
          <strong>Current Auth Status: </strong>
          <span id="authStatusPill" class="status-pill pill-offline">Checking Session...</span>
        </div>
        <div style="font-size: 0.85rem; color: var(--text-muted);" id="activeSessionDetails">
          No session
        </div>
      </div>
    </div>

    <div class="grid">
      <!-- 1. Quick Login with Pre-seeded Accounts -->
      <div class="card">
        <h2><span>🔑</span> 1. User Login</h2>
        <div class="form-group">
          <label>Pre-seeded Test Accounts:</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
            <button class="secondary" onclick="fillCredentials('john@example.com', 'password123')">👤 User (John)</button>
            <button class="secondary" onclick="fillCredentials('admin@example.com', 'admin123')">👑 Admin (Shiva)</button>
          </div>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="loginEmail" value="john@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="loginPass" value="password123">
        </div>
        <div style="display: flex; gap: 10px;">
          <button class="success" onclick="doLogin()">🚀 Log In</button>
          <button class="danger" onclick="doLogout()">🚪 Log Out</button>
        </div>
        <div id="loginResult" class="result-box">Ready to authenticate.</div>
      </div>

      <!-- 2. Test Protected Routes -->
      <div class="card">
        <h2><span>🛡️</span> 2. Test Protected Routes (RBAC)</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">
          Send requests to routes protected by session middleware.
        </p>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <button class="secondary" onclick="checkWhoAmI()">👤 Check /api/auth/me</button>
          <button onclick="testDashboard()">📊 Access /api/protected/dashboard (Any User)</button>
          <button style="background: #a855f7;" onclick="testAdmin()">⚡ Access /api/protected/admin (Admin Only)</button>
        </div>
        <div id="protectedResult" class="result-box">Click a button to test access...</div>
      </div>

      <!-- 3. Coat Check Architecture Model -->
      <div class="card">
        <h2><span>🧥</span> 3. How Sessions Work ("Coat Check")</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted);">
          1. <strong>Coat Check Desk (Server)</strong>: Stores your heavy bag (user profile, permissions, shopping cart).<br><br>
          2. <strong>Claim Ticket (Cookie)</strong>: Hands client an opaque random number (e.g., <code>app_session_id=s%3Aa1b2...</code>).<br><br>
          3. <strong>Instant Revocation</strong>: Server can rip up the ticket at any moment (logout), rendering the client ticket instantly useless!
        </p>
      </div>
    </div>
  </div>

  <script>
    function fillCredentials(email, pass) {
      document.getElementById('loginEmail').value = email;
      document.getElementById('loginPass').value = pass;
    }

    async function checkWhoAmI() {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      document.getElementById('protectedResult').innerHTML = JSON.stringify(data, null, 2);
      updateStatusDisplay(data);
    }

    function updateStatusDisplay(data) {
      const pill = document.getElementById('authStatusPill');
      const details = document.getElementById('activeSessionDetails');
      if (data.isAuthenticated) {
        pill.className = 'status-pill pill-online';
        pill.innerText = 'LOGGED IN (' + data.sessionUser.role.toUpperCase() + ')';
        details.innerHTML = 'User: <strong>' + data.sessionUser.username + '</strong> | Visits: ' + data.sessionVisitCount + ' | SessionID: ' + data.sessionId.substring(0, 10) + '...';
      } else {
        pill.className = 'status-pill pill-offline';
        pill.innerText = 'NOT LOGGED IN';
        details.innerHTML = 'No active session';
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
      document.getElementById('loginResult').innerHTML = JSON.stringify(data, null, 2);
      checkWhoAmI();
    }

    async function doLogout() {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('loginResult').innerHTML = JSON.stringify(data, null, 2);
      document.getElementById('protectedResult').innerHTML = '(Logged out)';
      checkWhoAmI();
    }

    async function testDashboard() {
      const res = await fetch('/api/protected/dashboard');
      const data = await res.json();
      document.getElementById('protectedResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function testAdmin() {
      const res = await fetch('/api/protected/admin');
      const data = await res.json();
      document.getElementById('protectedResult').innerHTML = JSON.stringify(data, null, 2);
    }

    // Check status on load
    checkWhoAmI();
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
    console.log(`🗄️ Step 24: Express Sessions & Stateful Auth Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`📖 Open in browser to test session regeneration, roles & logout`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
