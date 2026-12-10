// =============================================================================
// 🔴 LEVEL 5: Dual-Token Architecture (Access + Refresh Tokens) & Revocation
// =============================================================================
//
// 🧠 THE FATAL FLAW OF STATELESS JWTs:
// -----------------------------------------------------------------------------
// Because JWTs are stateless and self-contained, ONCE ISSUED, A TOKEN CANNOT BE REVOKED!
// If an employee is fired or a user's laptop is stolen:
//   - If the token has a 30-day lifespan, the attacker has access for 30 DAYS!
//   - The server has no way to say "stop accepting this token" without querying
//     a database on every request (which destroys the point of stateless JWTs!).
//
// 🛡️ THE PRODUCTION SOLUTION: DUAL-TOKEN ARCHITECTURE
// -----------------------------------------------------------------------------
// We issue TWO tokens with different lifespans and storage locations:
//
// 1. ACCESS TOKEN (Short-lived, e.g. 15 minutes):
//    - Used to authenticate regular API calls (`Authorization: Bearer <token>`).
//    - Kept in frontend JavaScript memory (RAM). Never in localStorage!
//    - If stolen, it expires in minutes, drastically limiting the damage window.
//
// 2. REFRESH TOKEN (Long-lived, e.g. 7 days):
//    - Stored inside an `HttpOnly` cookie (JavaScript cannot access it = XSS safe).
//    - Its only purpose is to hit `/api/auth/refresh` to get a new Access Token.
//    - Tracked in a server whitelist: If revoked upon logout, the user cannot refresh!
//
// 🔄 THE SILENT REFRESH CYCLE:
// 1. Client calls API with Access Token.
// 2. Access Token expires -> Server returns 401.
// 3. Frontend catches 401, calls `/api/auth/refresh` sending the Refresh Cookie.
// 4. Server verifies refresh cookie, generates a fresh Access Token.
// 5. Frontend retries original request seamlessly without user interruption!
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 6005;

const ACCESS_SECRET = 'enterprise-access-token-secret-111';
const REFRESH_SECRET = 'enterprise-refresh-token-secret-222';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Server-side Refresh Token Whitelist (Simulating database/Redis table)
// Maps token string -> { userId, username, createdAt }
const activeRefreshTokens = new Map();

// -----------------------------------------------------------------------------
// 1. Authentication Middleware
// -----------------------------------------------------------------------------
function verifyAccessToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Access token required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, ACCESS_SECRET);
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'TOKEN_EXPIRED',
        message: 'Access token has expired! Call /api/auth/refresh to renew.'
      });
    }
    return res.status(401).json({ success: false, error: 'INVALID_TOKEN' });
  }
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// LOGIN: Issues short-lived Access Token & HttpOnly Refresh Token
app.post('/api/auth/login', (req, res) => {
  const { username = 'shiva_pro' } = req.body;
  const user = { userId: 505, username };

  // 1. Access Token: 20 SECONDS lifespan for interactive demonstration
  const accessToken = jwt.sign(user, ACCESS_SECRET, { expiresIn: '20s' });

  // 2. Refresh Token: 7 DAYS lifespan
  const refreshToken = jwt.sign(user, REFRESH_SECRET, { expiresIn: '7d' });

  // Store in server-side whitelist
  activeRefreshTokens.set(refreshToken, {
    userId: user.userId,
    username: user.username,
    issuedAt: new Date().toLocaleTimeString()
  });

  // Set Refresh Token inside secure HttpOnly cookie
  res.cookie('app_refresh_token', refreshToken, {
    httpOnly: true,
    secure: false, // true in HTTPS production
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7 // 7 days
  });

  res.json({
    success: true,
    message: 'Authenticated! Access Token valid for 20s. Refresh Token saved in HttpOnly cookie.',
    accessToken,
    expiresInSeconds: 20
  });
});

// REFRESH: Generates a new Access Token using the Refresh Cookie
app.post('/api/auth/refresh', (req, res) => {
  const refreshToken = req.cookies.app_refresh_token;

  if (!refreshToken) {
    return res.status(401).json({ error: 'Refresh token cookie missing. Please log in.' });
  }

  // Check if refresh token is in server whitelist (Revocation check!)
  if (!activeRefreshTokens.has(refreshToken)) {
    return res.status(403).json({
      error: 'REFRESH_REVOKED',
      message: 'This refresh token has been revoked or invalidated! Please log in again.'
    });
  }

  try {
    const payload = jwt.verify(refreshToken, REFRESH_SECRET);

    // Issue a brand new Access Token!
    const newAccessToken = jwt.sign(
      { userId: payload.userId, username: payload.username },
      ACCESS_SECRET,
      { expiresIn: '20s' }
    );

    res.json({
      success: true,
      message: 'Access Token renewed successfully via Refresh Token!',
      accessToken: newAccessToken,
      expiresInSeconds: 20
    });
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired refresh token' });
  }
});

// PROTECTED RESOURCE
app.get('/api/protected/reports', verifyAccessToken, (req, res) => {
  res.json({
    success: true,
    message: `Access GRANTED to executive cloud reports!`,
    accessedBy: req.user.username,
    metrics: { revenueGrowth: '+24.5%', serverUptime: '99.99%' }
  });
});

// LOGOUT / REVOCATION: Delete from server whitelist and clear cookie
app.post('/api/auth/logout', (req, res) => {
  const refreshToken = req.cookies.app_refresh_token;
  if (refreshToken) {
    activeRefreshTokens.delete(refreshToken); // Server-side revocation!
  }

  res.clearCookie('app_refresh_token');
  res.json({
    success: true,
    message: 'Logged out! Refresh token deleted from server whitelist and cookie cleared.'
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
  <title>Level 5: Dual-Token Architecture & Revocation</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #06b6d4;
      --primary-hover: #0891b2;
      --rose: #ef4444;
      --emerald: #10b981;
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
    .container { max-width: 1060px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(6, 182, 212, 0.15);
      color: #22d3ee;
      border: 1px solid rgba(6, 182, 212, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #22d3ee, #3b82f6);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .token-timer-bar {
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
    .timer-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.1rem;
      font-weight: bold;
      color: var(--amber);
      background: rgba(245, 158, 11, 0.1);
      border: 1px solid rgba(245, 158, 11, 0.3);
      padding: 4px 12px;
      border-radius: 8px;
    }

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
    <span class="badge">Level 5: Dual-Token Architecture</span>
    <h1>Dual-Token (Access + Refresh) & Revocation</h1>
    <p class="lead">How production architectures use short-lived Access Tokens (20s) with HttpOnly Refresh Cookies to enable silent renewal and instant revocation.</p>

    <!-- Timer & Controls Bar -->
    <div class="token-timer-bar">
      <div>
        <span style="font-size: 0.85rem; color: var(--text-muted);">ACCESS TOKEN TTL REMAINING: </span>
        <span class="timer-badge" id="countdownLabel">0s</span>
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="primary" style="width: auto;" onclick="doLogin()">🔑 Log In (Get 20s Token)</button>
        <button class="secondary" style="width: auto; background: #059669; color: white;" onclick="silentRefresh()">🔄 Silent Refresh</button>
        <button class="danger" style="width: auto;" onclick="doLogout()">🚪 Revoke & Logout</button>
      </div>
    </div>

    <div class="grid">
      <!-- 1. API Call Simulator -->
      <div class="card">
        <h2><span>📊</span> 1. Access Protected Route</h2>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 12px;">
          Sends Access Token to <code>/api/protected/reports</code>. Watch what happens when the 20-second countdown reaches 0:
        </p>
        <button class="secondary" style="background: #0284c7; color: white;" onclick="callProtectedReports()">⚡ Request /api/protected/reports</button>
        <div class="terminal-box" id="reportsOutput">// Click button above to request protected resource...</div>
      </div>

      <!-- 2. Dual Token Lifecycle Breakdown -->
      <div class="card">
        <h2><span>🛡️</span> 2. Why Both Tokens Are Essential</h2>
        <div style="font-size: 0.82rem; color: #cbd5e1; line-height: 1.6;">
          <strong style="color: #38bdf8;">Access Token (20s TTL):</strong><br>
          Held in frontend memory. If an attacker intercepts it, it dies in 20 seconds.<br><br>
          <strong style="color: #34d399;">Refresh Token (7 Days):</strong><br>
          Stored in a secure <code>HttpOnly</code> cookie. Used ONLY to request new Access Tokens.<br><br>
          <strong style="color: #f87171;">Server-Side Whitelist Revocation:</strong><br>
          When you click "Revoke & Logout", the server removes the refresh token from its store. The user is instantly logged out across all devices!
        </div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Dual-Token Architecture & Revocation:</h3>
      <p><strong>Question:</strong> "How does the Access Token vs Refresh Token pattern work, and how do you revoke a stateless JWT?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Because JWTs are stateless, you cannot destroy an access token before it expires without breaking statelessness. The industry standard solution is the <strong>Dual-Token Pattern</strong>:
        1. <strong>Access Token:</strong> Given a very short lifespan (e.g. 15 minutes) and sent in the <code>Authorization: Bearer</code> header.
        2. <strong>Refresh Token:</strong> Given a long lifespan (e.g. 7 days), stored in an <code>HttpOnly</code> cookie, and recorded in a server-side database/Redis whitelist.
        When the access token expires, the client silently calls <code>/refresh</code> to receive a fresh access token without prompting the user to re-login. To revoke access (e.g. on logout or account compromise), the server deletes the refresh token from the database, preventing any future renewals."
      </p>
    </div>
  </div>

  <script>
    let activeAccessToken = '';
    let remainingSeconds = 0;
    let timerInterval = null;

    async function doLogin() {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'shiva_pro' })
      });
      const data = await res.json();
      activeAccessToken = data.accessToken;
      remainingSeconds = data.expiresInSeconds;
      startCountdown();

      document.getElementById('reportsOutput').innerText = 
        '✓ Logged in! Access token generated (valid for 20s).\\n' +
        'Refresh token cookie set by server automatically.\\n\\n' +
        'Now click "Request /api/protected/reports" below!';
    }

    async function callProtectedReports() {
      const res = await fetch('/api/protected/reports', {
        headers: { 'Authorization': 'Bearer ' + activeAccessToken }
      });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK (Access Granted)' : '❌ 401 UNAUTHORIZED (' + (data.error || 'Expired') + ')';

      document.getElementById('reportsOutput').innerText = 
        'STATUS: ' + statusText + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }

    async function silentRefresh() {
      const res = await fetch('/api/auth/refresh', { method: 'POST' });
      const data = await res.json();

      if (data.success) {
        activeAccessToken = data.accessToken;
        remainingSeconds = data.expiresInSeconds;
        startCountdown();
        document.getElementById('reportsOutput').innerText = '✓ Silent Refresh Succeeded! New Access Token issued for 20s.';
      } else {
        document.getElementById('reportsOutput').innerText = '❌ Refresh failed: ' + data.message;
      }
    }

    async function doLogout() {
      clearInterval(timerInterval);
      remainingSeconds = 0;
      updateCountdown();
      activeAccessToken = '';

      const res = await fetch('/api/auth/logout', { method: 'POST' });
      const data = await res.json();
      document.getElementById('reportsOutput').innerText = JSON.stringify(data, null, 2);
    }

    function startCountdown() {
      clearInterval(timerInterval);
      updateCountdown();
      timerInterval = setInterval(() => {
        remainingSeconds--;
        if (remainingSeconds <= 0) {
          remainingSeconds = 0;
          clearInterval(timerInterval);
        }
        updateCountdown();
      }, 1000);
    }

    function updateCountdown() {
      const label = document.getElementById('countdownLabel');
      label.innerText = remainingSeconds + 's';
      label.style.color = remainingSeconds > 5 ? '#34d399' : '#f87171';
    }

    doLogin();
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
    console.log(`🔴 LEVEL 5: Dual-Token Architecture & Revocation Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test Access vs Refresh Tokens & Countdown`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
