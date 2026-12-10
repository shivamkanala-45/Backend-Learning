// =============================================================================
// 👑 AUTH MASTER - PILLAR 4: JSON Web Tokens (Stateless Auth Suite)
// =============================================================================
//
// 🧠 ARCHITECTURAL FOCUS:
// -----------------------------------------------------------------------------
// In Stateless JWT Authentication:
//   1. The client logs in with email + password.
//   2. The server creates a cryptographically signed JWT containing claims:
//      `{ userId: 1, role: 'admin', exp: ... }`
//   3. The server sends back:
//      - Access Token (Short-lived, e.g. 15m) -> Handled by client in memory/headers.
//      - Refresh Token (Long-lived, e.g. 7d) -> Placed in an HttpOnly, Strict cookie.
//   4. The server DOES NOT query the database to verify requests!
//      It validates the cryptographic HMAC signature using `JWT_SECRET`.
//   5. The Revocation Challenge:
//      Because JWTs are stateless, they remain valid until `exp` expires unless a
//      blacklist or token-version counter is checked.
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 8004;

const JWT_SECRET = process.env.JWT_SECRET || 'master-jwt-access-secret-xyz-1010';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'master-jwt-refresh-secret-xyz-2020';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Mock DB
const usersDB = [];
const activeRefreshTokens = new Set();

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

// Stateless JWT Login
app.post('/api/jwt/login', async (req, res) => {
  const { email, password } = req.body;
  const user = usersDB.find(u => u.email.toLowerCase() === (email || '').toLowerCase());

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  // 1. Issue Access Token (Short-lived)
  const accessToken = jwt.sign(
    { userId: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '15m' }
  );

  // 2. Issue Refresh Token (Long-lived)
  const refreshToken = jwt.sign(
    { userId: user.id },
    JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  // Store refresh token in whitelist
  activeRefreshTokens.add(refreshToken);

  // Send refresh token in HttpOnly cookie
  res.cookie('master_jwt_refresh', refreshToken, {
    httpOnly: true,
    secure: false, // in prod: true
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.json({
    success: true,
    authModel: 'Stateless JWT',
    accessToken,
    user: { id: user.id, username: user.username, role: user.role }
  });
});

// Protected Profile (Verifies Bearer Token)
app.get('/api/jwt/profile', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: Missing or malformed Bearer header (format: Authorization: Bearer <token>)'
    });
  }

  const token = authHeader.split(' ')[1];

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Token verification failed (' + err.message + ')'
      });
    }

    res.json({
      success: true,
      authModel: 'Stateless JWT Verified',
      claims: decoded
    });
  });
});

// Silent Refresh Endpoint
app.post('/api/jwt/refresh', (req, res) => {
  const refreshToken = req.cookies['master_jwt_refresh'];

  if (!refreshToken || !activeRefreshTokens.has(refreshToken)) {
    return res.status(401).json({ success: false, error: 'Refresh token invalid or revoked' });
  }

  jwt.verify(refreshToken, JWT_REFRESH_SECRET, (err, decoded) => {
    if (err) {
      activeRefreshTokens.delete(refreshToken);
      return res.status(403).json({ success: false, error: 'Expired refresh token' });
    }

    const user = usersDB.find(u => u.id === decoded.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Issue new access token
    const newAccessToken = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    res.json({
      success: true,
      message: 'New Access Token minted via Refresh Token!',
      accessToken: newAccessToken
    });
  });
});

// Logout & Revoke Refresh Token
app.post('/api/jwt/logout', (req, res) => {
  const refreshToken = req.cookies['master_jwt_refresh'];
  if (refreshToken) {
    activeRefreshTokens.delete(refreshToken);
  }
  res.clearCookie('master_jwt_refresh');
  res.json({ success: true, message: 'Refresh token revoked from server whitelist!' });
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
  <title>Auth Master Suite • Pillar 4: Stateless JWT</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #38bdf8;
      --accent-green: #34d399;
      --accent-red: #f87171;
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
      background: rgba(56, 189, 248, 0.15);
      color: var(--accent);
      border: 1px solid rgba(56, 189, 248, 0.3);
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
    .btn-sky { background: #0284c7; color: white; }
    .btn-sky:hover { background: #0369a1; }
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
      <span class="badge">Master Suite • Pillar 4 of 5</span>
      <h1>JSON Web Tokens (Stateless Auth)</h1>
      <p class="subtitle">Experience dual-token authentication: Access Tokens in memory, Refresh Cookies in HttpOnly storage.</p>
    </header>

    <div class="grid-2">
      <!-- JWT Login Form -->
      <div class="card">
        <h2>🎟️ Stateless JWT Login</h2>
        <div style="font-size: 0.8rem; color: var(--accent); margin-bottom: 1rem;">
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

        <button class="btn btn-sky" onclick="login()">Log In & Mint Tokens</button>

        <div style="display: flex; gap: 0.5rem; margin-top: 0.75rem;">
          <button class="btn btn-outline" onclick="getProfile()">Verify Profile</button>
          <button class="btn btn-outline" onclick="refreshToken()">Silent Refresh</button>
          <button class="btn btn-outline" style="color: var(--accent-red);" onclick="logout()">Logout</button>
        </div>
      </div>

      <!-- Live Token & Claims Inspector -->
      <div class="card">
        <h2>🔍 Client Memory & Token Claims</h2>
        <div class="log-box" id="tokenLog">Click "Log In" to mint JWT...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">Senior Backend Interview Question</span>
      <div class="interview-q">"If JWTs are stateless, how do you handle user logout or force-revoke a stolen token?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>Short Lifespans:</strong> Give Access Tokens an extremely short lifespan (e.g. 5 to 15 minutes). When a user logs out, the client discards the access token, and it naturally expires in minutes.</li>
          <li><strong>Revoking Refresh Tokens:</strong> Refresh Tokens are long-lived (7–30 days) and <em>must be tracked on the server</em> (in Redis or PostgreSQL whitelist). On logout, delete the refresh token from the database. When the access token expires, the client can no longer refresh.</li>
          <li><strong>Instant Revocation (Token Versioning):</strong> Store a <code>token_version: Integer</code> on the user's database record. Embed <code>tokenVersion</code> in the JWT claims. To instantly revoke all active devices (e.g., after password change), increment <code>user.token_version += 1</code>. If the JWT version doesn't match the DB version, reject immediately.</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    let activeAccessToken = null;

    async function login() {
      const email = document.getElementById('emailInput').value;
      const password = document.getElementById('passwordInput').value;

      const res = await fetch('/api/jwt/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (data.accessToken) {
        activeAccessToken = data.accessToken;
      }

      document.getElementById('tokenLog').textContent = JSON.stringify(data, null, 2);
    }

    async function getProfile() {
      if (!activeAccessToken) {
        document.getElementById('tokenLog').textContent = '⚠️ No active access token in client memory! Log in first.';
        return;
      }

      const res = await fetch('/api/jwt/profile', {
        headers: { 'Authorization': 'Bearer ' + activeAccessToken }
      });
      const data = await res.json();
      document.getElementById('tokenLog').textContent = JSON.stringify(data, null, 2);
    }

    async function refreshToken() {
      const res = await fetch('/api/jwt/refresh', { method: 'POST' });
      const data = await res.json();
      if (data.accessToken) {
        activeAccessToken = data.accessToken;
      }
      document.getElementById('tokenLog').textContent = JSON.stringify(data, null, 2);
    }

    async function logout() {
      activeAccessToken = null;
      const res = await fetch('/api/jwt/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('tokenLog').textContent = JSON.stringify(data, null, 2);
    }
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`👑 AUTH MASTER - PILLAR 4: Stateless JWT`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
