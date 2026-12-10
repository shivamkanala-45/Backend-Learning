// =============================================================================
// 🟡 LEVEL 2: JWT Authentication Middleware & Bearer Tokens
// =============================================================================
//
// 🧠 HOW BEARER TOKEN AUTHENTICATION WORKS:
// -----------------------------------------------------------------------------
// 1. LOGIN:
//    - User POSTs { email, password }.
//    - Server checks credentials with bcrypt.
//    - Server generates signed JWT and sends it back in JSON: `{ token: "ey..." }`.
//    - Frontend saves token in memory (or localStorage / secure cookie).
//
// 2. MAKING AUTHENTICATED REQUESTS:
//    - For every protected API call, the client attaches the token in the HTTP header:
//      `Authorization: Bearer <token>`
//
// 3. THE `authenticate` MIDDLEWARE:
//    - Intercepts incoming request.
//    - Extracts the token from the `Authorization` header.
//    - Calls `jwt.verify(token, SECRET)`.
//    - If valid, attaches the decoded user data: `req.user = decoded`.
//    - Calls `next()`. The route handler can immediately access `req.user`!
//
// ⚠️ HANDLING JWT ERRORS:
// - `TokenExpiredError`: The token's `exp` timestamp has passed. (Return 401).
// - `JsonWebTokenError`: Malformed token or invalid signature. (Return 401).
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 6002;
const JWT_SECRET = 'level2-auth-middleware-secret-key-444';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-Memory User Database
const usersDB = [];

// Seed default user for testing
(async () => {
  const hash = await bcrypt.hash('password123', 10);
  usersDB.push({
    id: 1,
    username: 'alex_coder',
    email: 'alex@example.com',
    passwordHash: hash
  });
})();

// -----------------------------------------------------------------------------
// 1. The Reusable JWT Authentication Middleware
// -----------------------------------------------------------------------------
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];

  // Check if header exists and starts with "Bearer "
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: Authorization header missing or not in Bearer format.'
    });
  }

  // Extract the raw token string
  const token = authHeader.split(' ')[1];

  try {
    // Verify digital signature and expiration
    const decoded = jwt.verify(token, JWT_SECRET);

    // Attach decoded user claims directly to req
    req.user = decoded;

    // Advance to next middleware or route controller!
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        statusCode: 401,
        error: '401 Unauthorized: Access token has expired. Please log in again.'
      });
    }

    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: Invalid token signature. Access denied.'
    });
  }
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// LOGIN: Issue JWT upon valid password
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const user = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  // Generate JWT token with user claims
  const token = jwt.sign(
    { userId: user.id, username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: '30m' }
  );

  res.json({
    success: true,
    message: `Logged in as ${user.username}!`,
    token,
    user: { id: user.id, username: user.username, email: user.email }
  });
});

// PROTECTED ROUTE: Requires authenticateToken middleware
app.get('/api/protected/profile', authenticateToken, (req, res) => {
  // If execution reaches here, req.user is 100% verified!
  res.json({
    success: true,
    message: `Access GRANTED to private profile!`,
    authenticatedUser: req.user,
    secretData: {
      accountBalance: '$19,450.00',
      loyaltyStatus: 'Platinum Member',
      accountCreated: '2026-01-15'
    }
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
  <title>Level 2: JWT Auth Middleware</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #f59e0b;
      --primary-hover: #d97706;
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

    .form-group { margin-bottom: 12px; }
    label { display: block; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); margin-bottom: 6px; }
    input {
      width: 100%;
      padding: 9px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #090d16;
      color: var(--text);
      font-size: 0.92rem;
      outline: none;
    }
    input:focus { border-color: var(--primary); }

    button {
      padding: 10px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
      width: 100%;
    }
    button.primary { background: var(--primary); color: #000; }
    button.primary:hover { background: var(--primary-hover); }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .token-preview {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      color: #38bdf8;
      word-break: break-all;
      margin-top: 10px;
      max-height: 80px;
      overflow-y: auto;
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
      margin-top: 12px;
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
    <span class="badge">Level 2: Bearer Authentication</span>
    <h1>JWT Authentication Middleware Pattern</h1>
    <p class="lead">See how the <code>authenticateToken</code> middleware extracts Bearer tokens, verifies signatures, and protects private routes.</p>

    <div class="grid">
      <!-- 1. Login Card -->
      <div class="card">
        <h2><span>🔑</span> 1. Login & Obtain JWT</h2>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="email" value="alex@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="password" value="password123">
        </div>
        <button class="primary" onclick="doLogin()">🚀 Log In to Get JWT</button>
        <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 10px;">Stored Client Token:</div>
        <div class="token-preview" id="tokenBox">No token yet. Click "Log In" above!</div>
      </div>

      <!-- 2. Test Protected Route -->
      <div class="card">
        <h2><span>🛡️</span> 2. Test /api/protected/profile</h2>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 12px;">Test the route under 3 distinct authentication conditions:</p>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <button class="secondary" style="background: #059669; color: white;" onclick="testProfile('valid')">✅ Test With Valid Token</button>
          <button class="secondary" style="background: #b91c1c; color: white;" onclick="testProfile('missing')">❌ Test Without Token (401)</button>
          <button class="secondary" onclick="testProfile('fake')">⚠️ Test With Fake/Tampered Token (401)</button>
        </div>
        <div class="terminal-box" id="profileOutput">// Click a test button above...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: JWT Middleware Flow:</h3>
      <p><strong>Question:</strong> "How do you implement and protect routes with a JWT authentication middleware in Express?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "The client sends the token in the <code>Authorization</code> HTTP header formatted as <code>Bearer &lt;token&gt;</code>. Our middleware checks for the presence of this header, splits off the Bearer prefix, and passes the token string into <code>jwt.verify(token, JWT_SECRET)</code>. If the signature is valid and the token hasn't expired, we attach the decoded payload to the request object (<code>req.user = decoded</code>) and call <code>next()</code>. If the token is missing, invalid, or expired, we halt the request and return HTTP 401 Unauthorized."
      </p>
    </div>
  </div>

  <script>
    let savedToken = '';

    async function doLogin() {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (data.success) {
        savedToken = data.token;
        document.getElementById('tokenBox').innerText = data.token;
        document.getElementById('profileOutput').innerText = '✓ Login successful! Token received. Now test the protected route on the right!';
      } else {
        alert(data.error);
      }
    }

    async function testProfile(scenario) {
      const headers = {};
      if (scenario === 'valid') {
        if (!savedToken) { alert('Please log in first to generate a token!'); return; }
        headers['Authorization'] = 'Bearer ' + savedToken;
      } else if (scenario === 'fake') {
        headers['Authorization'] = 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fakePayload.invalidSignature';
      }

      const res = await fetch('/api/protected/profile', { headers });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK (Authorized)' : '❌ HTTP ' + res.status + ' (Unauthorized)';

      document.getElementById('profileOutput').innerText = 
        'STATUS: ' + statusText + '\\n' +
        'SCENARIO: ' + scenario.toUpperCase() + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }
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
    console.log(`🟡 LEVEL 2: JWT Authentication Middleware Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test Bearer token authentication & 401s`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };

