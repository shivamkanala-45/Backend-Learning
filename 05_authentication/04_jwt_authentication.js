// =============================================================================
// 🎟️ STEP 25: JWT (JSON Web Tokens) Master Hub
// =============================================================================
//
// 💡 MODULAR STEP-BY-STEP LEARNING FOLDER CREATED:
// -----------------------------------------------------------------------------
// This topic has been divided into 5 focused lessons with dedicated frontends in:
// `05_authentication/04_jwt/`
//
//   🟢 Level 1: 05_authentication/04_jwt/01_jwt_fundamentals_anatomy.js (npm run jwt:1)
//   🟡 Level 2: 05_authentication/04_jwt/02_jwt_auth_middleware.js (npm run jwt:2)
//   🟠 Level 3: 05_authentication/04_jwt/03_jwt_roles_and_rbac.js (npm run jwt:3)
//   🟣 Level 4: 05_authentication/04_jwt/04_jwt_resource_ownership.js (npm run jwt:4)
//   🔴 Level 5: 05_authentication/04_jwt/05_dual_token_refresh_architecture.js (npm run jwt:5)
//   📖 README:  05_authentication/04_jwt/README.md
//
// 🧠 WHAT IS A JWT?
// -----------------------------------------------------------------------------
// Unlike Sessions (which are STATEFUL and require the server to look up data in RAM
// or a database on EVERY request), JWTs are STATELESS.
//
// A JWT is like a "Cryptographically Signed Passport":
//   - The passport contains your identity: `{ "id": 42, "role": "admin" }`
//   - The government (your server) stamps it with a digital signature using a SECRET key.
//   - When you present this passport, the server DOES NOT need to check a database!
//     It simply verifies the signature using mathematical verification!
//
// 🔬 THE 3 PARTS OF A JWT:
// -----------------------------------------------------------------------------
// A JWT string has 3 parts separated by dots (`.`):
//   `header.payload.signature`
//
// 1. HEADER (Red):
//    JSON containing the signing algorithm & token type:
//    `{ "alg": "HS256", "typ": "JWT" }` -> Base64Url encoded
//
// 2. PAYLOAD (Purple):
//    The actual claims/data:
//    `{ "userId": 101, "role": "admin", "iat": 1700000000, "exp": 1700000900 }`
//    ⚠️ FATAL MISCONCEPTION: JWT payload is ENCODED, NOT ENCRYPTED!
//    Anyone who intercepts the token can read the payload instantly at jwt.io!
//    NEVER put passwords, credit cards, or API keys inside the payload!
//
// 3. SIGNATURE (Blue):
//    HMACSHA256(
//      base64UrlEncode(header) + "." + base64UrlEncode(payload),
//      JWT_SECRET
//    )
//    If an attacker changes `"role": "user"` to `"role": "admin"`, the signature
//    becomes completely invalid and verification FAILS immediately!
//
// 🔄 DUAL TOKEN ARCHITECTURE (The Enterprise Standard):
// -----------------------------------------------------------------------------
// Because JWTs are stateless, you cannot "delete" a JWT before it expires!
// Solution:
//   - ACCESS TOKEN: Short lifespan (e.g. 15 minutes). Sent in `Authorization: Bearer <token>`.
//   - REFRESH TOKEN: Long lifespan (e.g. 7 days). Stored safely in an HttpOnly cookie.
//   - When Access Token expires, frontend calls `/api/jwt/refresh` with the Refresh Token
//     to get a fresh Access Token without prompting user to re-login!
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 3000;

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'access-secret-key-super-safe-12345';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'refresh-secret-key-super-safe-67890';

// Lifespans
const ACCESS_TOKEN_EXPIRY = '15m';  // 15 minutes (short lived)
const REFRESH_TOKEN_EXPIRY = '7d';  // 7 days (long lived)

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Mock In-Memory Database
const users = [];
// Refresh token whitelist (in production, store in Redis or database)
let activeRefreshTokens = new Set();

// Seed initial users
(async () => {
  const userHash = await bcrypt.hash('user123', 10);
  const adminHash = await bcrypt.hash('admin123', 10);
  users.push(
    { id: 1, username: 'charlie_dev', email: 'charlie@example.com', passwordHash: userHash, role: 'developer' },
    { id: 2, username: 'sarah_admin', email: 'sarah@example.com', passwordHash: adminHash, role: 'admin' }
  );
})();

// -----------------------------------------------------------------------------
// 1. Helper Functions: Token Generation & Verification
// -----------------------------------------------------------------------------

function generateAccessToken(user) {
  // Only put public claims inside payload!
  const payload = {
    userId: user.id,
    username: user.username,
    role: user.role
  };

  return jwt.sign(payload, JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
    issuer: 'MyAuthApi',
    audience: 'MyWebApp'
  });
}

function generateRefreshToken(user) {
  const payload = {
    userId: user.id,
    username: user.username
  };

  return jwt.sign(payload, JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRY,
    issuer: 'MyAuthApi'
  });
}

// -----------------------------------------------------------------------------
// 2. Authentication & RBAC Middlewares
// -----------------------------------------------------------------------------

/**
 * Middleware: Verifies the JWT Access Token in the Authorization header
 * Expected format: `Authorization: Bearer <token>`
 */
function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      error: 'Missing Authorization header. Expected: Bearer <token>'
    });
  }

  // Extract token
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({
      success: false,
      error: 'Malformed Authorization header. Format must be: Bearer <token>'
    });
  }

  const token = parts[1];

  // Verify token cryptographically
  jwt.verify(token, JWT_ACCESS_SECRET, (err, decodedUser) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          error: 'TokenExpiredError: Access token has expired. Please refresh your token.',
          expiredAt: err.expiredAt
        });
      }
      return res.status(403).json({
        success: false,
        error: 'JsonWebTokenError: Invalid or tampered token.'
      });
    }

    // Attach verified user payload to request object
    req.user = decodedUser;
    next();
  });
}

/**
 * Role-Based Access Control (RBAC) middleware for JWT
 */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
    }
    if (req.user.role !== role) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: Requires '${role}' privilege. Your role is '${req.user.role}'.`
      });
    }
    next();
  };
}

// -----------------------------------------------------------------------------
// 3. API Endpoints
// -----------------------------------------------------------------------------

// REGISTER
app.post('/api/jwt/register', async (req, res) => {
  try {
    const { username, email, password, role = 'developer' } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ success: false, error: 'username, email, and password required' });
    }

    const exists = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      return res.status(409).json({ success: false, error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      id: users.length + 1,
      username,
      email: email.toLowerCase(),
      passwordHash,
      role
    };
    users.push(newUser);

    res.status(201).json({
      success: true,
      message: 'User registered! You can now log in to acquire your JWT.',
      user: { id: newUser.id, username: newUser.username, role: newUser.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// LOGIN: Issues Access Token (JSON) and Refresh Token (HttpOnly Cookie)
app.post('/api/jwt/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Save refresh token in active set
    activeRefreshTokens.add(refreshToken);

    // Send Refresh Token as HttpOnly cookie (Prevents XSS theft)
    res.cookie('jwt_refresh', refreshToken, {
      httpOnly: true,
      secure: false, // In production, set to true with HTTPS
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    // Send Access Token in response body for frontend to store in memory
    res.json({
      success: true,
      message: 'Authentication successful!',
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_EXPIRY,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// REFRESH TOKEN: Exchange valid Refresh Token for a new Access Token
app.post('/api/jwt/refresh', (req, res) => {
  // Read refresh token from HttpOnly cookie OR body
  const refreshToken = req.cookies.jwt_refresh || req.body.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({ success: false, error: 'No refresh token provided' });
  }

  // Check if token is in active whitelist (allows revocation!)
  if (!activeRefreshTokens.has(refreshToken)) {
    return res.status(403).json({ success: false, error: 'Refresh token revoked or invalid' });
  }

  // Verify refresh token signature
  jwt.verify(refreshToken, JWT_REFRESH_SECRET, (err, decoded) => {
    if (err) {
      activeRefreshTokens.delete(refreshToken);
      return res.status(403).json({ success: false, error: 'Invalid or expired refresh token' });
    }

    const user = users.find(u => u.id === decoded.userId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    // Generate NEW Access Token
    const newAccessToken = generateAccessToken(user);

    res.json({
      success: true,
      message: 'New access token issued successfully!',
      accessToken: newAccessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_EXPIRY
    });
  });
});

// PROTECTED PROFILE (Any authenticated user)
app.get('/api/jwt/protected-profile', authenticateJWT, (req, res) => {
  res.json({
    success: true,
    message: 'Access granted to protected endpoint!',
    verifiedTokenPayload: req.user,
    data: {
      secretProject: 'Project Antigravity Alpha',
      assignedTasks: ['Implement Auth', 'Deploy to Cloud', 'Security Audit'],
      timestamp: new Date().toISOString()
    }
  });
});

// PROTECTED ADMIN PORTAL (Admin only)
app.get('/api/jwt/admin-portal', authenticateJWT, requireRole('admin'), (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to the High-Security Admin Portal!',
    adminInfo: {
      activeTokensCount: activeRefreshTokens.size,
      totalUsers: users.length,
      serverMemoryUsage: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2) + ' MB'
    }
  });
});

// LOGOUT: Revokes Refresh Token & Clears Cookie
app.post('/api/jwt/logout', (req, res) => {
  const refreshToken = req.cookies.jwt_refresh || req.body.refreshToken;
  if (refreshToken) {
    activeRefreshTokens.delete(refreshToken);
  }
  res.clearCookie('jwt_refresh');
  res.json({
    success: true,
    message: 'Logged out. Refresh token invalidated from whitelist and cookie cleared.'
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
  <title>🎟️ JWT (JSON Web Tokens) Deep Dive Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #030712;
      --card: #111827;
      --card-border: #1f2937;
      --accent: #ec4899;
      --accent-hover: #db2777;
      --jwt-red: #f43f5e;
      --jwt-purple: #a855f7;
      --jwt-blue: #06b6d4;
      --emerald: #10b981;
      --text: #f9fafb;
      --text-muted: #9ca3af;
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
    h1 { font-size: 2.2rem; font-weight: 700; background: linear-gradient(135deg, #f43f5e, #a855f7, #06b6d4); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); font-size: 1.05rem; margin-top: 8px; }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px; margin-bottom: 30px; }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5);
    }
    .card h2 { font-size: 1.2rem; font-weight: 600; margin-bottom: 14px; display: flex; align-items: center; gap: 8px; }

    .form-group { margin-bottom: 14px; }
    label { display: block; font-size: 0.85rem; font-weight: 500; color: var(--text-muted); margin-bottom: 6px; }
    input, select, textarea {
      width: 100%;
      padding: 10px 14px;
      border-radius: 6px;
      border: 1px solid var(--card-border);
      background: #030712;
      color: var(--text);
      font-size: 0.95rem;
      outline: none;
    }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); }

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
    button.secondary { background: #1f2937; }
    button.secondary:hover { background: #374151; }
    button.cyan { background: #0891b2; }
    button.cyan:hover { background: #0e7490; }

    .result-box {
      margin-top: 14px;
      padding: 14px;
      background: #030712;
      border: 1px solid var(--card-border);
      border-radius: 6px;
      font-family: 'Fira Code', monospace;
      font-size: 0.82rem;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 240px;
      overflow-y: auto;
      color: #38bdf8;
    }

    .token-display {
      font-family: 'Fira Code', monospace;
      font-size: 0.85rem;
      line-height: 1.5;
      padding: 14px;
      background: #030712;
      border: 1px solid var(--card-border);
      border-radius: 6px;
      word-break: break-all;
      margin-top: 10px;
    }
    .jwt-header { color: var(--jwt-red); font-weight: 600; }
    .jwt-payload { color: var(--jwt-purple); font-weight: 600; }
    .jwt-signature { color: var(--jwt-blue); font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🎟️ JWT (JSON Web Tokens) Deep Dive Lab</h1>
      <p class="subtitle">Understand stateless authentication, Header/Payload/Signature anatomy, and Access vs Refresh Token lifecycles.</p>
    </header>

    <div class="grid">
      <!-- 1. Authenticate & Obtain Tokens -->
      <div class="card">
        <h2><span>🔑</span> 1. Acquire JWT</h2>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
          <button class="secondary" onclick="preset('charlie@example.com', 'user123')">👤 User (Charlie)</button>
          <button class="secondary" onclick="preset('sarah@example.com', 'admin123')">👑 Admin (Sarah)</button>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="loginEmail" value="charlie@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="loginPass" value="user123">
        </div>
        <button onclick="loginJwt()">🚀 Log In & Generate Tokens</button>
        <div id="loginResult" class="result-box">No token acquired yet.</div>
      </div>

      <!-- 2. Test Protected Endpoints -->
      <div class="card">
        <h2><span>🛡️</span> 2. Call Protected Endpoints</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">
          Sends Bearer Token in <code>Authorization: Bearer &lt;token&gt;</code> header.
        </p>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <button class="cyan" onclick="callProtected('/api/jwt/protected-profile')">📄 Access /api/jwt/protected-profile</button>
          <button style="background: #a855f7;" onclick="callProtected('/api/jwt/admin-portal')">👑 Access /api/jwt/admin-portal (Admin)</button>
          <button class="secondary" onclick="refreshToken()">🔄 Refresh Access Token (/api/jwt/refresh)</button>
        </div>
        <div id="protectedResult" class="result-box">Response will appear here...</div>
      </div>

      <!-- 3. Live Token Inspector -->
      <div class="card">
        <h2><span>🔬</span> 3. JWT Anatomy Decoder</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">
          Visual representation of the 3 dot-separated components:
        </p>
        <div id="tokenVisual" class="token-display">
          <span style="color: var(--text-muted);">Acquire a token to inspect its 3 parts...</span>
        </div>
        <div style="margin-top: 14px; font-size: 0.8rem; display: flex; flex-direction: column; gap: 6px;">
          <div><span style="color: var(--jwt-red);">■ Header</span>: Algorithm & token type</div>
          <div><span style="color: var(--jwt-purple);">■ Payload</span>: User claims & expiration</div>
          <div><span style="color: var(--jwt-blue);">■ Signature</span>: HMACSHA256 cryptographic verification</div>
        </div>
      </div>
    </div>
  </div>

  <script>
    let currentAccessToken = null;

    function preset(email, pass) {
      document.getElementById('loginEmail').value = email;
      document.getElementById('loginPass').value = pass;
    }

    async function loginJwt() {
      const email = document.getElementById('loginEmail').value;
      const password = document.getElementById('loginPass').value;
      const res = await fetch('/api/jwt/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      document.getElementById('loginResult').innerHTML = JSON.stringify(data, null, 2);

      if (data.accessToken) {
        currentAccessToken = data.accessToken;
        renderJwtAnatomy(currentAccessToken);
      }
    }

    function renderJwtAnatomy(token) {
      const parts = token.split('.');
      if (parts.length === 3) {
        document.getElementById('tokenVisual').innerHTML = 
          '<span class="jwt-header">' + parts[0] + '</span>.' +
          '<span class="jwt-payload">' + parts[1] + '</span>.' +
          '<span class="jwt-signature">' + parts[2] + '</span>';
      }
    }

    async function callProtected(endpoint) {
      if (!currentAccessToken) {
        document.getElementById('protectedResult').innerHTML = '⚠️ Please log in first to obtain an Access Token!';
        return;
      }
      const res = await fetch(endpoint, {
        headers: {
          'Authorization': 'Bearer ' + currentAccessToken
        }
      });
      const data = await res.json();
      document.getElementById('protectedResult').innerHTML = JSON.stringify(data, null, 2);
    }

    async function refreshToken() {
      const res = await fetch('/api/jwt/refresh', { method: 'POST' });
      const data = await res.json();
      document.getElementById('protectedResult').innerHTML = JSON.stringify(data, null, 2);
      if (data.accessToken) {
        currentAccessToken = data.accessToken;
        renderJwtAnatomy(currentAccessToken);
      }
    }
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
    console.log(`🎟️ Step 25: JWT (JSON Web Tokens) Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`📖 Open in browser to test tokens, signatures & refresh flows`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
