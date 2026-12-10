// =============================================================================
// 👑 STEP 26: Unified Authentication Master Application
// =============================================================================
// 💡 PREFER A STEP-BY-STEP BREAKDOWN WITH DEDICATED FRONTENDS?
// Check out the dedicated '05_auth_master/' folder for 5 progressive runnable pillars:
//   Pillar 1: 05_authentication/05_auth_master/01_passwords_suite.js         (Port 8001) -> npm run master:1
//   Pillar 2: 05_authentication/05_auth_master/02_cookies_suite.js           (Port 8002) -> npm run master:2
//   Pillar 3: 05_authentication/05_auth_master/03_sessions_suite.js          (Port 8003) -> npm run master:3
//   Pillar 4: 05_authentication/05_auth_master/04_jwt_suite.js               (Port 8004) -> npm run master:4
//   Pillar 5: 05_authentication/05_auth_master/05_sessions_vs_jwt_showdown.js (Port 8005) -> npm run master:5
// Guide:     05_authentication/05_auth_master/README.md
// =============================================================================
//
// This Master Application brings all 4 Authentication Pillars together into
// a single cohesive, production-ready interactive testing suite:
//
//   1. 🔐 Passwords & Hashing (Bcrypt, Salt Rounds, Scrypt, Timing Attacks)
//   2. 🍪 HTTP Cookies & Security Flags (HttpOnly, Signed Cookies, SameSite)
//   3. 🗄️ Express Sessions (Stateful Auth, Session IDs, Fixation Defense)
//   4. 🎟️ JSON Web Tokens / JWT (Stateless Auth, Bearer Header, Refresh Rotation)
//   5. ⚔️ Sessions vs JWT: Live Architecture Comparison & Trade-off Matrix
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Secrets
const COOKIE_SECRET = process.env.COOKIE_SECRET || 'master-cookie-secret-key-xyz-789';
const SESSION_SECRET = process.env.SESSION_SECRET || 'master-session-secret-key-abc-456';
const JWT_SECRET = process.env.JWT_SECRET || 'master-jwt-super-secret-key-123';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'master-jwt-refresh-secret-456';

// Parsers & Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(COOKIE_SECRET));

// Session Middleware
app.use(session({
  name: 'master_session_token',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false, // In production, true
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 // 1 hour
  }
}));

// In-Memory Databases
const usersDB = [];
const activeRefreshTokens = new Set();

// Seed initial users
(async () => {
  const hashUser = await bcrypt.hash('user123', 10);
  const hashAdmin = await bcrypt.hash('admin123', 10);

  usersDB.push(
    { id: 1, username: 'neo', email: 'neo@matrix.io', passwordHash: hashUser, role: 'user', balance: 500 },
    { id: 2, username: 'morpheus', email: 'morpheus@matrix.io', passwordHash: hashAdmin, role: 'admin', balance: 9999 }
  );
})();

// =============================================================================
// 1. Passwords & Hashing Routes
// =============================================================================

app.post('/api/master/hash-benchmark', async (req, res) => {
  const { password = 'P@ssword123!', rounds = 10 } = req.body;
  const numRounds = Math.min(Math.max(parseInt(rounds, 10) || 10, 4), 13); // Clamp between 4 and 13

  // SHA-256
  const shaStart = performance.now();
  const sha256 = crypto.createHash('sha256').update(password).digest('hex');
  const shaDuration = (performance.now() - shaStart).toFixed(4);

  // Bcrypt
  const bcryptStart = performance.now();
  const bcryptHash = await bcrypt.hash(password, numRounds);
  const bcryptDuration = (performance.now() - bcryptStart).toFixed(2);

  // Scrypt
  const scryptStart = performance.now();
  const salt = crypto.randomBytes(16).toString('hex');
  const scryptKey = await new Promise((resolve) => {
    crypto.scrypt(password, salt, 64, (err, derived) => resolve(derived.toString('hex')));
  });
  const scryptDuration = (performance.now() - scryptStart).toFixed(2);

  res.json({
    passwordTested: password,
    roundsUsed: numRounds,
    metrics: [
      { name: 'SHA-256 (Fast Hash)', duration: `${shaDuration} ms`, hash: sha256, safety: 'DANGEROUS for passwords' },
      { name: `Bcrypt (${numRounds} rounds)`, duration: `${bcryptDuration} ms`, hash: bcryptHash, safety: 'RECOMMENDED' },
      { name: 'Node crypto.scrypt', duration: `${scryptDuration} ms`, hash: `${salt}:${scryptKey.substring(0, 30)}...`, safety: 'HIGH' }
    ]
  });
});

// =============================================================================
// 2. Cookie Security Routes
// =============================================================================

app.post('/api/master/cookie/set', (req, res) => {
  const { type, name, value } = req.body;

  if (type === 'signed_httponly') {
    res.cookie(name || 'sec_token', value || 'auth_payload_123', {
      httpOnly: true,
      signed: true,
      sameSite: 'strict',
      maxAge: 3600000
    });
  } else {
    // Normal client-accessible cookie
    res.cookie(name || 'ui_theme', value || 'dark_mode', {
      httpOnly: false,
      signed: false,
      sameSite: 'lax',
      maxAge: 3600000
    });
  }

  res.json({ success: true, message: `Cookie '${name}' dispatched with mode: ${type}` });
});

app.get('/api/master/cookie/inspect', (req, res) => {
  res.json({
    rawHeader: req.headers.cookie || '(none)',
    unsignedCookies: req.cookies,
    signedCookies: req.signedCookies
  });
});

app.post('/api/master/cookie/clear', (req, res) => {
  res.clearCookie('sec_token');
  res.clearCookie('ui_theme');
  res.clearCookie('master_session_token');
  res.clearCookie('master_jwt_refresh');
  res.json({ success: true, message: 'All cookies cleared.' });
});

// =============================================================================
// 3. Session Authentication Routes (Stateful)
// =============================================================================

app.post('/api/master/session/login', async (req, res) => {
  const { email, password } = req.body;
  const user = usersDB.find(u => u.email.toLowerCase() === (email || '').toLowerCase());

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  // Prevent Session Fixation
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ success: false, error: 'Session creation failed' });

    req.session.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      balance: user.balance
    };
    req.session.loginType = 'SESSION_STATEFUL';

    res.json({
      success: true,
      authMethod: 'SESSION (Stateful)',
      sessionId: req.sessionID,
      user: req.session.user
    });
  });
});

app.get('/api/master/session/profile', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ success: false, error: 'Unauthorized: No active session' });
  }
  res.json({
    success: true,
    authMethod: 'SESSION',
    sessionId: req.sessionID,
    user: req.session.user
  });
});

app.post('/api/master/session/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('master_session_token');
    res.json({ success: true, message: 'Session terminated on server.' });
  });
});

// =============================================================================
// 4. JWT Authentication Routes (Stateless)
// =============================================================================

app.post('/api/master/jwt/login', async (req, res) => {
  const { email, password } = req.body;
  const user = usersDB.find(u => u.email.toLowerCase() === (email || '').toLowerCase());

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  const accessToken = jwt.sign(
    { userId: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { userId: user.id },
    JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  activeRefreshTokens.add(refreshToken);

  res.cookie('master_jwt_refresh', refreshToken, {
    httpOnly: true,
    secure: false,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.json({
    success: true,
    authMethod: 'JWT (Stateless)',
    accessToken,
    user: { id: user.id, username: user.username, role: user.role }
  });
});

app.get('/api/master/jwt/profile', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing or malformed Bearer token' });
  }

  const token = authHeader.split(' ')[1];
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, error: 'Token verification failed: ' + err.message });
    }
    res.json({
      success: true,
      authMethod: 'JWT',
      verifiedClaims: decoded
    });
  });
});

// =============================================================================
// 5. Interactive Master Web Application
// =============================================================================

app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>🛡️ The Authentication Master Suite</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card: #131b2e;
      --card-border: #243049;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --emerald: #10b981;
      --rose: #f43f5e;
      --cyan: #06b6d4;
      --amber: #f59e0b;
      --text: #f8fafc;
      --text-muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 30px 20px;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 25px; }
    h1 { font-size: 2.4rem; font-weight: 800; background: linear-gradient(135deg, #818cf8, #c084fc, #38bdf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); font-size: 1.05rem; margin-top: 6px; }

    /* Tab Navigation */
    .tabs {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin-bottom: 25px;
      flex-wrap: wrap;
    }
    .tab-btn {
      padding: 10px 20px;
      border-radius: 8px;
      border: 1px solid var(--card-border);
      background: var(--card);
      color: var(--text-muted);
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    }
    .tab-btn:hover { color: var(--text); border-color: var(--accent); }
    .tab-btn.active {
      background: var(--accent);
      color: white;
      border-color: var(--accent);
      box-shadow: 0 0 15px rgba(99, 102, 241, 0.4);
    }

    .tab-content { display: none; }
    .tab-content.active { display: block; }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 20px; }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 22px;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);
    }
    .card h2 { font-size: 1.15rem; font-weight: 600; margin-bottom: 14px; display: flex; align-items: center; gap: 8px; }

    .form-group { margin-bottom: 12px; }
    label { display: block; font-size: 0.82rem; font-weight: 500; color: var(--text-muted); margin-bottom: 5px; }
    input, select {
      width: 100%;
      padding: 9px 12px;
      border-radius: 6px;
      border: 1px solid var(--card-border);
      background: #090d16;
      color: var(--text);
      font-size: 0.9rem;
      outline: none;
    }
    input:focus, select:focus { border-color: var(--accent); }

    button {
      width: 100%;
      padding: 10px 16px;
      border: none;
      border-radius: 6px;
      background: var(--accent);
      color: white;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 6px;
    }
    button:hover { background: var(--accent-hover); }
    button.secondary { background: #1e293b; border: 1px solid var(--card-border); }
    button.secondary:hover { background: #334155; }
    button.emerald { background: #059669; }
    button.emerald:hover { background: #047857; }
    button.rose { background: #e11d48; }
    button.rose:hover { background: #be123c; }

    .result-box {
      margin-top: 12px;
      padding: 12px;
      background: #090d16;
      border: 1px solid var(--card-border);
      border-radius: 6px;
      font-family: 'Fira Code', monospace;
      font-size: 0.8rem;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 220px;
      overflow-y: auto;
      color: #38bdf8;
    }

    /* Comparison Matrix Table */
    table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 0.85rem; }
    th, td { padding: 12px 14px; border: 1px solid var(--card-border); text-align: left; }
    th { background: #0e1526; color: var(--text-muted); font-size: 0.8rem; }
    tr:nth-child(even) { background: #0d1322; }

    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 0.72rem;
      font-weight: 600;
    }
    .badge-green { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .badge-red { background: rgba(244, 63, 94, 0.2); color: #fb7185; }
    .badge-amber { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🛡️ The Authentication Master Suite</h1>
      <p class="subtitle">Complete interactive laboratory for Passwords & Hashing, Cookies, Sessions, and JWT.</p>
    </header>

    <!-- Navigation Tabs -->
    <div class="tabs">
      <button class="tab-btn active" onclick="showTab('tab-compare')">⚔️ Sessions vs JWT Matrix</button>
      <button class="tab-btn" onclick="showTab('tab-hashing')">🔐 1. Passwords & Hashing</button>
      <button class="tab-btn" onclick="showTab('tab-cookies')">🍪 2. Cookies & Flags</button>
      <button class="tab-btn" onclick="showTab('tab-sessions')">🗄️ 3. Express Sessions</button>
      <button class="tab-btn" onclick="showTab('tab-jwt')">🎟️ 4. JWT Deep Dive</button>
    </div>

    <!-- TAB 1: Comparison Matrix -->
    <div id="tab-compare" class="tab-content active">
      <div class="card">
        <h2><span>⚔️</span> Architectural Showdown: Sessions vs JWT</h2>
        <p style="color: var(--text-muted); font-size: 0.9rem;">
          Choosing between Sessions and JWT depends on your architecture, scalability requirements, and revocation needs.
        </p>
        <table>
          <thead>
            <tr>
              <th>Feature / Dimension</th>
              <th>🗄️ Sessions (Stateful)</th>
              <th>🎟️ JWT (Stateless)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Storage Model</strong></td>
              <td>State kept on <strong>Server</strong> (Memory / Redis)</td>
              <td>State kept inside the <strong>Token</strong> itself</td>
            </tr>
            <tr>
              <td><strong>Server Memory Overhead</strong></td>
              <td><span class="badge badge-amber">Higher</span> (Grows with active users)</td>
              <td><span class="badge badge-green">Zero</span> (Server stores nothing)</td>
            </tr>
            <tr>
              <td><strong>Instant User Revocation</strong></td>
              <td><span class="badge badge-green">Trivial</span> (Delete session from store)</td>
              <td><span class="badge badge-red">Difficult</span> (Tokens valid until <code>exp</code>)</td>
            </tr>
            <tr>
              <td><strong>Payload Visibility</strong></td>
              <td>Opaque ID (Client cannot see data)</td>
              <td>Base64 Encoded (Readable by anyone!)</td>
            </tr>
            <tr>
              <td><strong>Horizontal Scaling</strong></td>
              <td>Requires Shared Redis Cluster or Sticky Sessions</td>
              <td><span class="badge badge-green">Effortless</span> (Any server can verify)</td>
            </tr>
            <tr>
              <td><strong>Best Use Cases</strong></td>
              <td>Traditional Web Apps, Admin Portals, Banking</td>
              <td>Microservices, Mobile Apps, High-scale REST APIs</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 2: Passwords & Hashing -->
    <div id="tab-hashing" class="tab-content">
      <div class="grid">
        <div class="card">
          <h2><span>⚡</span> Real-Time Hash Benchmark</h2>
          <div class="form-group">
            <label>Test Password</label>
            <input type="text" id="hashPass" value="P@ssw0rdSecure!2026">
          </div>
          <div class="form-group">
            <label>Bcrypt Salt Rounds (Cost Factor)</label>
            <select id="hashRounds">
              <option value="8">8 rounds (Fast - 256 iterations)</option>
              <option value="10" selected>10 rounds (Standard - 1,024 iterations)</option>
              <option value="12">12 rounds (Banking - 4,096 iterations)</option>
            </select>
          </div>
          <button onclick="runHashBenchmark()">⏱️ Benchmark Algorithms</button>
          <div id="hashResult" class="result-box">Click button to compute hashes...</div>
        </div>

        <div class="card">
          <h2><span>💡</span> Security Golden Rules</h2>
          <ul style="padding-left: 20px; font-size: 0.88rem; color: var(--text-muted); display: flex; flex-direction: column; gap: 10px;">
            <li><strong>Never use MD5 / SHA-1 / SHA-256 for passwords:</strong> They are designed to be fast. A GPU cracks them in seconds.</li>
            <li><strong>Always use a unique Salt:</strong> Prevents rainbow table attacks and guarantees identical passwords produce different hashes.</li>
            <li><strong>Use constant-time string comparison:</strong> Prevents timing side-channel attacks.</li>
          </ul>
        </div>
      </div>
    </div>

    <!-- TAB 3: Cookies -->
    <div id="tab-cookies" class="tab-content">
      <div class="grid">
        <div class="card">
          <h2><span>🍪</span> Set Cookie Experiment</h2>
          <div class="form-group">
            <label>Cookie Type</label>
            <select id="cookieType">
              <option value="signed_httponly">HttpOnly & Signed (Protected)</option>
              <option value="regular">Regular / Client Accessible</option>
            </select>
          </div>
          <div class="form-group">
            <label>Cookie Name</label>
            <input type="text" id="cookieName" value="user_token">
          </div>
          <div class="form-group">
            <label>Cookie Value</label>
            <input type="text" id="cookieVal" value="matrix_secret_data">
          </div>
          <button class="emerald" onclick="setMasterCookie()">🚀 Set Cookie</button>
          <div id="cookieSetResult" class="result-box">Ready to set cookie...</div>
        </div>

        <div class="card">
          <h2><span>🔍</span> Inspect Cookies & Headers</h2>
          <div style="display: flex; gap: 8px; margin-bottom: 12px;">
            <button class="secondary" onclick="inspectMasterCookies()">📥 Inspect Server Parse</button>
            <button class="rose" onclick="clearMasterCookies()">🧹 Clear All</button>
          </div>
          <div id="cookieInspectResult" class="result-box">Click 'Inspect Server Parse'...</div>
        </div>
      </div>
    </div>

    <!-- TAB 4: Sessions -->
    <div id="tab-sessions" class="tab-content">
      <div class="grid">
        <div class="card">
          <h2><span>🗄️</span> Stateful Session Authentication</h2>
          <div class="form-group">
            <label>Email (Seed: neo@matrix.io)</label>
            <input type="email" id="sessEmail" value="neo@matrix.io">
          </div>
          <div class="form-group">
            <label>Password (Seed: user123)</label>
            <input type="password" id="sessPass" value="user123">
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="emerald" onclick="sessionLogin()">🔑 Log In (Session)</button>
            <button class="rose" onclick="sessionLogout()">🚪 Log Out</button>
          </div>
          <div id="sessionLoginResult" class="result-box">Not logged in.</div>
        </div>

        <div class="card">
          <h2><span>🛡️</span> Session Protected Resource</h2>
          <button class="secondary" onclick="checkSessionProfile()">📄 Access /api/master/session/profile</button>
          <div id="sessionProfileResult" class="result-box">Click button to query session profile...</div>
        </div>
      </div>
    </div>

    <!-- TAB 5: JWT -->
    <div id="tab-jwt" class="tab-content">
      <div class="grid">
        <div class="card">
          <h2><span>🎟️</span> Stateless JWT Authentication</h2>
          <div class="form-group">
            <label>Email (Seed: morpheus@matrix.io)</label>
            <input type="email" id="jwtEmail" value="morpheus@matrix.io">
          </div>
          <div class="form-group">
            <label>Password (Seed: admin123)</label>
            <input type="password" id="jwtPass" value="admin123">
          </div>
          <button onclick="jwtLogin()">⚡ Generate JWT Access Token</button>
          <div id="jwtLoginResult" class="result-box">No token yet.</div>
        </div>

        <div class="card">
          <h2><span>🛡️</span> JWT Bearer Verification</h2>
          <button class="secondary" onclick="checkJwtProfile()">🔐 Call /api/master/jwt/profile with Bearer Token</button>
          <div id="jwtProfileResult" class="result-box">Click button to test Bearer header...</div>
        </div>
      </div>
    </div>
  </div>

  <script>
    let masterJwt = null;

    function showTab(tabId) {
      document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      event.target.classList.add('active');
      document.getElementById(tabId).classList.add('active');
    }

    async function runHashBenchmark() {
      const password = document.getElementById('hashPass').value;
      const rounds = document.getElementById('hashRounds').value;
      const res = await fetch('/api/master/hash-benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, rounds })
      });
      const data = await res.json();
      document.getElementById('hashResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function setMasterCookie() {
      const type = document.getElementById('cookieType').value;
      const name = document.getElementById('cookieName').value;
      const value = document.getElementById('cookieVal').value;
      const res = await fetch('/api/master/cookie/set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name, value })
      });
      const data = await res.json();
      document.getElementById('cookieSetResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function inspectMasterCookies() {
      const res = await fetch('/api/master/cookie/inspect');
      const data = await res.json();
      document.getElementById('cookieInspectResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function clearMasterCookies() {
      const res = await fetch('/api/master/cookie/clear', { method: 'POST' });
      const data = await res.json();
      document.getElementById('cookieInspectResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function sessionLogin() {
      const email = document.getElementById('sessEmail').value;
      const password = document.getElementById('sessPass').value;
      const res = await fetch('/api/master/session/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      document.getElementById('sessionLoginResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function sessionLogout() {
      const res = await fetch('/api/master/session/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('sessionLoginResult').innerHTML = JSON.stringify(data, null, 2);
      document.getElementById('sessionProfileResult').innerHTML = '(Logged out)';
    }

    async function checkSessionProfile() {
      const res = await fetch('/api/master/session/profile');
      const data = await res.json();
      document.getElementById('sessionProfileResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function jwtLogin() {
      const email = document.getElementById('jwtEmail').value;
      const password = document.getElementById('jwtPass').value;
      const res = await fetch('/api/master/jwt/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      document.getElementById('jwtLoginResult').innerHTML = JSON.stringify(data, null, 2);
      if (data.accessToken) masterJwt = data.accessToken;
    }

    async function checkJwtProfile() {
      if (!masterJwt) {
        document.getElementById('jwtProfileResult').innerHTML = '⚠️ Please generate a JWT first!';
        return;
      }
      const res = await fetch('/api/master/jwt/profile', {
        headers: { 'Authorization': 'Bearer ' + masterJwt }
      });
      const data = await res.json();
      document.getElementById('jwtProfileResult').innerHTML = JSON.stringify(data, null, 2);
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 6. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`👑 Step 26: Authentication Master Suite`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`📖 Open in browser to explore all 4 pillars and comparison matrix`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
