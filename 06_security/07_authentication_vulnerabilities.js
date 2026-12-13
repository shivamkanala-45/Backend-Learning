// =============================================================================
// 🎟️ SECURITY SECTION 7: Authentication Vulnerabilities & Token Lifecycle
// =============================================================================
//
// 🧠 1. WHY NAIVE JWT AUTHENTICATION HAS SECURITY GAPS:
// -----------------------------------------------------------------------------
// Many beginners create one 30-day JWT on login and store it in `localStorage`.
// Look at the four vulnerabilities that creates:
//   1. XSS Theft: Any injected script can steal `localStorage.getItem('token')`.
//   2. Unrevocable Long Access: If a laptop is stolen or user is banned, a 30-day
//      stateless JWT keeps working for 30 days!
//   3. No Refresh Theft Detection: If a single static refresh token is stolen,
//      both the user and the attacker can keep refreshing silently forever.
//   4. Algorithm Confusion (`alg: none`): Calling `jwt.verify(t, secret)` without
//      restricting `algorithms: ['HS256']` is a classic JWT hardening mistake.
//
// 🛡️ 2. ACCESS TOKENS vs REFRESH TOKENS (DUAL-TOKEN ARCHITECTURE):
// -----------------------------------------------------------------------------
//   • ACCESS TOKEN (Short-lived: 5–15 min in prod; 15s in this lab):
//     - Sent in `Authorization: Bearer <token>` header.
//     - Kept ONLY in frontend JavaScript memory (RAM), NEVER `localStorage`!
//     - Has a unique `jti` (JWT ID) and short `exp` (expiration timestamp).
//
//   • REFRESH TOKEN (Long-lived: 7–30 days):
//     - Stored in an `HttpOnly`, `SameSite=Strict` (or `Lax`), `Secure` cookie
//       so client JavaScript cannot steal it.
//     - NEVER stored in plaintext in PostgreSQL! Store its **SHA-256 hash**
//       inside `refresh_tokens` (just like API keys), so even a DB leak cannot
//       be used to mint new access tokens!
//
// 🔄 3. REFRESH TOKEN ROTATION & REUSE DETECTION:
// -----------------------------------------------------------------------------
// Static refresh tokens are risky. With **Refresh Token Rotation**:
//   1. Client sends Refresh Token #1 (`familyId = F1`) to `POST /api/auth/refresh`.
//   2. Server hashes Token #1, finds it in PostgreSQL (`used = false, revoked = false`).
//   3. Server marks Token #1 `used = true`, generates a BRAND-NEW Refresh Token #2
//      (same `familyId = F1`) + new Access Token, and updates the cookie.
//   4. 🚨 THEFT / REUSE DETECTION:
//      Suppose an attacker stole Token #1 earlier and replays it AFTER the
//      legitimate user already rotated to Token #2!
//      Server sees `used === true` for Token #1! Because a valid client never
//      replays a rotated token, the server detects theft and **REVOKES THE ENTIRE
//      TOKEN FAMILY (`UPDATE refresh_tokens SET revoked = true WHERE family_id = $1`)**—
//      locking out the attacker immediately!
//
// 🚪 4. TOKEN REVOCATION & THE LOGOUT LIMITATION:
// -----------------------------------------------------------------------------
// ⚠️ THE CLASSIC STATELESS JWT LOGOUT LIMITATION:
// Suppose Alice logs in (Access Token valid for 15 minutes) and immediately clicks
// "Logout" at 12:01:
//   - Deleting her Refresh Token from PostgreSQL + clearing the cookie stops her
//     from getting NEW Access Tokens.
//   - **HOWEVER**, her existing Access Token is still mathematically valid until
//     12:15! Because `jwt.verify()` checks only the signature and `exp`!
//
// HOW PRODUCTION SYSTEMS SOLVE URGENT REVOCATION:
//   • Keep Access Tokens short (`5–15 min`) so the exposure window is tiny.
//   • For high-security endpoints (password change, logout-everywhere, admin ban),
//     also record the Access Token's `jti` in a short-TTL **Revocation Blocklist**
//     (Redis or PostgreSQL `revoked_access_jtis` expiring at `exp`)—or bump
//     `users.token_version` and check it on sensitive routes!
// =============================================================================

const path = require('path');
const crypto = require('crypto');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9107;

// In production, always inject from process.env (see Section 6: Secrets Management)
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-replace-with-64-hex-chars-01';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-replace-with-64-hex-chars-02';
const ACCESS_TTL_SECONDS = 15; // Short 15s window so you can watch expiration & silent refresh live!

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

function sha256Hex(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

// -----------------------------------------------------------------------------
// 1. PostgreSQL Layer (refresh_tokens + revoked_access_jtis + Simulator)
// -----------------------------------------------------------------------------
const demoUser = {
  id: 101,
  email: 'alice@company.com',
  role: 'admin',
  passwordHash: bcrypt.hashSync('AlicePass123!', 10)
};

const simRefreshTokens = [];
const simRevokedJtis = new Map(); // jti -> expiresAtMs
let nextRowId = 1;

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('CREATE TABLE IF NOT EXISTS')) return { rows: [] };

    if (normalized.startsWith('INSERT INTO refresh_tokens')) {
      const row = {
        id: nextRowId++,
        user_id: params[0],
        family_id: params[1],
        token_hash: params[2],
        used: false,
        revoked: false,
        expires_at: params[3],
        created_at: new Date().toISOString()
      };
      simRefreshTokens.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('SELECT id, user_id, family_id, token_hash, used, revoked, expires_at FROM refresh_tokens WHERE token_hash = $1')) {
      return { rows: simRefreshTokens.filter((r) => r.token_hash === params[0]) };
    }

    if (normalized.startsWith('UPDATE refresh_tokens SET used = true WHERE id = $1')) {
      const row = simRefreshTokens.find((r) => r.id === params[0]);
      if (row) row.used = true;
      return { rows: row ? [row] : [] };
    }

    if (normalized.startsWith('UPDATE refresh_tokens SET revoked = true WHERE family_id = $1')) {
      simRefreshTokens.forEach((r) => {
        if (r.family_id === params[0]) r.revoked = true;
      });
      return { rows: [] };
    }

    if (normalized.startsWith('SELECT id, user_id, family_id, token_hash, used, revoked, expires_at, created_at FROM refresh_tokens WHERE used = true')) {
      return { rows: simRefreshTokens.filter((r) => r.used).slice(-1) };
    }

    if (normalized.startsWith('SELECT id, user_id, family_id, token_hash, used, revoked, expires_at, created_at FROM refresh_tokens')) {
      return { rows: [...simRefreshTokens].reverse().slice(0, 12) };
    }

    if (normalized.startsWith('INSERT INTO revoked_access_jtis')) {
      simRevokedJtis.set(params[0], params[1]);
      return { rows: [] };
    }

    if (normalized.startsWith('SELECT jti FROM revoked_access_jtis WHERE jti = $1')) {
      const exp = simRevokedJtis.get(params[0]);
      return { rows: exp && exp > Date.now() ? [{ jti: params[0] }] : [] };
    }

    if (normalized.startsWith('DELETE FROM refresh_tokens')) {
      simRefreshTokens.length = 0;
      simRevokedJtis.clear();
      nextRowId = 1;
      return { rows: [] };
    }

    return { rows: [] };
  }
};

let db = simulatorPool;

async function initDb() {
  if (process.env.USE_POSTGRES !== 'true') return;
  const pgPool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'postgres',
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432,
    connectionTimeoutMillis: 2000
  });
  try {
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        family_id VARCHAR(64) NOT NULL,
        token_hash VARCHAR(64) UNIQUE NOT NULL,
        used BOOLEAN DEFAULT FALSE,
        revoked BOOLEAN DEFAULT FALSE,
        expires_at BIGINT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS revoked_access_jtis (
        jti VARCHAR(64) PRIMARY KEY,
        expires_at BIGINT NOT NULL
      );
    `);
    db = { mode: 'postgresql-live', query: (t, p) => pgPool.query(t, p) };
  } catch (err) {
    console.warn('⚠️ PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Token Issuance & Hardened Verification Middlewares
// -----------------------------------------------------------------------------
async function issueTokenPair(user, familyId) {
  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();

  const accessToken = jwt.sign(
    { userId: user.id, email: user.email, role: user.role, jti: accessJti, familyId },
    ACCESS_SECRET,
    { expiresIn: ACCESS_TTL_SECONDS, algorithm: 'HS256' }
  );

  const refreshExpiresMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const refreshToken = jwt.sign(
    { userId: user.id, familyId, jti: refreshJti },
    REFRESH_SECRET,
    { expiresIn: '7d', algorithm: 'HS256' }
  );

  // Store ONLY the SHA-256 hash of the refresh token in PostgreSQL!
  await db.query(
    'INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at) VALUES ($1, $2, $3, $4);',
    [user.id, familyId, sha256Hex(refreshToken), refreshExpiresMs]
  );

  return { accessToken, refreshToken, accessJti, familyId };
}

function setRefreshCookie(res, refreshToken) {
  res.cookie('secure_refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth', // Scope cookie strictly to auth endpoints!
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

// Middleware A: Pure Stateless Verification (shows logout limitation!)
function verifyStatelessAccess(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing Authorization: Bearer <accessToken>' });
  }
  try {
    // Explicit algorithms whitelist prevents alg:none / algorithm confusion attacks
    req.user = jwt.verify(auth.slice(7), ACCESS_SECRET, { algorithms: ['HS256'] });
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: err.name === 'TokenExpiredError' ? 'ACCESS_TOKEN_EXPIRED' : 'INVALID_ACCESS_TOKEN',
      message: err.message
    });
  }
}

// Middleware B: Hardened Verification WITH JTI Blocklist Check (solves logout limitation!)
async function verifyRevocableAccess(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing Authorization: Bearer <accessToken>' });
  }
  try {
    const decoded = jwt.verify(auth.slice(7), ACCESS_SECRET, { algorithms: ['HS256'] });
    const revCheck = await db.query('SELECT jti FROM revoked_access_jtis WHERE jti = $1;', [decoded.jti]);
    if (revCheck.rows.length > 0) {
      return res.status(401).json({
        success: false,
        error: 'ACCESS_TOKEN_REVOKED',
        message: 'Access Token jti was explicitly revoked on logout!'
      });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: err.name === 'TokenExpiredError' ? 'ACCESS_TOKEN_EXPIRED' : 'INVALID_ACCESS_TOKEN',
      message: err.message
    });
  }
}

// -----------------------------------------------------------------------------
// 3. Auth Lifecycle Endpoints: Login, Rotation + Reuse Detection, Logout
// -----------------------------------------------------------------------------
app.post('/api/auth/login', async (req, res) => {
  const { email = 'alice@company.com', password = 'AlicePass123!' } = req.body;
  const ok =
    String(email).toLowerCase() === demoUser.email &&
    (await bcrypt.compare(String(password), demoUser.passwordHash));

  if (!ok) {
    return res.status(401).json({ success: false, error: 'Invalid email or password.' });
  }

  const familyId = crypto.randomBytes(8).toString('hex');
  const pair = await issueTokenPair(demoUser, familyId);
  setRefreshCookie(res, pair.refreshToken);

  res.json({
    success: true,
    message: `Logged in! Access Token expires in ${ACCESS_TTL_SECONDS}s. Refresh Token stored in HttpOnly cookie & hashed in DB.`,
    accessToken: pair.accessToken,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    familyId: pair.familyId,
    accessJti: pair.accessJti
  });
});

// REFRESH WITH ROTATION + REUSE DETECTION
app.post('/api/auth/refresh', async (req, res) => {
  // Optional body override exists ONLY so the interactive lab can simulate replaying a stolen old token
  const incomingRefresh = req.cookies.secure_refresh_token || req.body?.simulateReplayToken;
  if (!incomingRefresh) {
    return res.status(401).json({ success: false, error: 'No refresh token cookie present.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(incomingRefresh, REFRESH_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ success: false, error: 'INVALID_OR_EXPIRED_REFRESH_TOKEN', message: err.message });
  }

  const tokenHash = sha256Hex(incomingRefresh);
  const rowsRes = await db.query(
    'SELECT id, user_id, family_id, token_hash, used, revoked, expires_at FROM refresh_tokens WHERE token_hash = $1;',
    [tokenHash]
  );
  const tokenRow = rowsRes.rows[0];

  if (!tokenRow) {
    return res.status(403).json({ success: false, error: 'Refresh token not recognized in database.' });
  }

  // 🚨 REUSE DETECTION: If this token was ALREADY rotated (`used === true`) or revoked!
  if (tokenRow.used || tokenRow.revoked) {
    await db.query('UPDATE refresh_tokens SET revoked = true WHERE family_id = $1;', [tokenRow.family_id]);
    res.clearCookie('secure_refresh_token', { path: '/api/auth' });

    return res.status(403).json({
      success: false,
      securityAlert: 'REFRESH_TOKEN_REUSE_DETECTED',
      message: `🚨 Reuse detected on rotated token! Entire family '${tokenRow.family_id}' has been REVOKED in PostgreSQL.`,
      actionTaken: 'All sessions in this token family invalidated; user must re-authenticate.'
    });
  }

  // Mark old token used (one-time use!) and issue rotated pair in same family
  await db.query('UPDATE refresh_tokens SET used = true WHERE id = $1;', [tokenRow.id]);
  const newPair = await issueTokenPair(demoUser, tokenRow.family_id);
  setRefreshCookie(res, newPair.refreshToken);

  res.json({
    success: true,
    message: 'Rotated! Old refresh token marked used=true; brand-new Access + Refresh tokens issued.',
    accessToken: newPair.accessToken,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    familyId: newPair.familyId,
    accessJti: newPair.accessJti
  });
});

// LOGOUT: Revokes Refresh Family + Optionally Blocklists Current Access JTI
app.post('/api/auth/logout', async (req, res) => {
  const revokeAccessJti = Boolean(req.body?.revokeAccessJti);
  const refreshCookie = req.cookies.secure_refresh_token;

  if (refreshCookie) {
    try {
      const dec = jwt.verify(refreshCookie, REFRESH_SECRET, { algorithms: ['HS256'] });
      await db.query('UPDATE refresh_tokens SET revoked = true WHERE family_id = $1;', [dec.familyId]);
    } catch { /* ignore */ }
  }

  const auth = req.headers.authorization || '';
  let accessJtiRevoked = null;
  if (revokeAccessJti && auth.startsWith('Bearer ')) {
    try {
      const accDec = jwt.verify(auth.slice(7), ACCESS_SECRET, { algorithms: ['HS256'] });
      await db.query('INSERT INTO revoked_access_jtis (jti, expires_at) VALUES ($1, $2);', [
        accDec.jti,
        accDec.exp * 1000
      ]);
      accessJtiRevoked = accDec.jti;
    } catch { /* ignore expired */ }
  }

  res.clearCookie('secure_refresh_token', { path: '/api/auth' });
  res.json({
    success: true,
    refreshFamilyRevoked: true,
    accessJtiRevoked,
    explanation: revokeAccessJti
      ? 'Logged out AND added current Access Token JTI to short-TTL revocation blocklist!'
      : 'Refresh token revoked & cookie cleared—HOWEVER, a pure stateless endpoint still accepts the existing Access Token until its exp!'
  });
});

// Two protected endpoints to contrast pure stateless vs JTI-revocable verification
app.get('/api/protected/stateless', verifyStatelessAccess, (req, res) => {
  res.json({
    success: true,
    mode: 'Pure Stateless JWT (No DB check)',
    user: req.user,
    warning: 'Notice: Even after logout, this succeeds until exp unless JTI blocklist or short TTL expires!'
  });
});

app.get('/api/protected/strict', verifyRevocableAccess, (req, res) => {
  res.json({
    success: true,
    mode: 'Hardened JWT + JTI Revocation Blocklist',
    user: req.user
  });
});

// Educational Reuse-Attack Simulator (finds a previously rotated `used=true` token and replays it)
app.post('/api/auth/simulate-reuse-attack', async (req, res) => {
  const usedRes = await db.query(
    'SELECT id, user_id, family_id, token_hash, used, revoked, expires_at, created_at FROM refresh_tokens WHERE used = true ORDER BY id DESC LIMIT 1;'
  );
  const stolenOldRow = usedRes.rows[0];
  if (!stolenOldRow) {
    return res.status(400).json({
      success: false,
      message: 'First click "1. Login" and "2. Rotate Refresh Token" so there is an old rotated token to replay!'
    });
  }

  await db.query('UPDATE refresh_tokens SET revoked = true WHERE family_id = $1;', [stolenOldRow.family_id]);
  res.clearCookie('secure_refresh_token', { path: '/api/auth' });

  return res.status(403).json({
    success: false,
    securityAlert: 'REFRESH_TOKEN_REUSE_DETECTED',
    replayedTokenRowId: stolenOldRow.id,
    familyId: stolenOldRow.family_id,
    message: `🚨 Attacker replayed old rotated token #${stolenOldRow.id}! Entire family '${stolenOldRow.family_id}' is now REVOKED in PostgreSQL.`,
    nextStep: 'Notice in the table below that BOTH the old token AND the newest active token now show revoked = true!'
  });
});

// Lab Inspection Helpers
app.get('/api/auth/tokens-inspect', async (req, res) => {
  const rows = await db.query(
    'SELECT id, user_id, family_id, token_hash, used, revoked, expires_at, created_at FROM refresh_tokens ORDER BY id DESC LIMIT 12;'
  );
  res.json({
    dbMode: db.mode,
    currentCookiePresent: Boolean(req.cookies.secure_refresh_token),
    currentCookieHashPrefix: req.cookies.secure_refresh_token
      ? sha256Hex(req.cookies.secure_refresh_token).slice(0, 16) + '...'
      : null,
    refreshTokensTable: rows.rows.map((r) => ({
      ...r,
      token_hash_preview: r.token_hash.slice(0, 16) + '...'
    }))
  });
});

app.post('/api/auth/reset-lab', async (req, res) => {
  await db.query('DELETE FROM refresh_tokens;');
  res.clearCookie('secure_refresh_token', { path: '/api/auth' });
  res.json({ success: true });
});

// -----------------------------------------------------------------------------
// 4. Interactive Token Lifecycle & Vulnerability Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 7: Auth Vulnerabilities & Token Rotation Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --indigo:#818cf8; --green:#34d399; --red:#f87171; --amber:#fbbf24; --blue:#38bdf8; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#1c1638 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(129,140,248,0.14); color:var(--indigo); border:1px solid rgba(129,140,248,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#818cf8); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .ttl-pill { padding:8px 14px; border-radius:10px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.82rem; color:var(--green); }
    .ttl-pill.expired { border-color:var(--red); color:var(--red); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; }
    .btn-indigo { background:#4f46e5; color:#fff; }
    .btn-green { background:#059669; color:#fff; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:250px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.8rem; margin-top:8px; }
    th, td { text-align:left; padding:8px; border-bottom:1px solid var(--border); font-family:'JetBrains Mono',monospace; }
    th { color:var(--muted); font-size:0.72rem; text-transform:uppercase; }
    .ok { color:var(--green); } .bad { color:var(--red); } .warn { color:var(--amber); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 7 • Authentication Vulnerabilities</span>
        <h1>Dual-Token Lifecycle, Rotation &amp; Revocation Lab</h1>
        <p class="subtitle">Watch 15s Access Tokens expire, test Refresh Token Rotation + Reuse Detection, and expose the Stateless JWT Logout Limitation.</p>
      </div>
      <div class="ttl-pill" id="ttlPill">Access Token: Not logged in</div>
    </header>

    <div class="grid-2">
      <!-- Lifecycle Controls -->
      <div class="card">
        <h2><span>🎟️</span> 1. Token Lifecycle &amp; Rotation Controls</h2>
        <p class="hint">Access Token lives ONLY in JS RAM; Refresh Token lives in an <code>HttpOnly, SameSite=Strict</code> cookie and is SHA-256 hashed in PostgreSQL.</p>
        <div class="btn-row">
          <button class="btn-indigo" onclick="doLogin()">1. Login (Issue 15s Access + Refresh)</button>
          <button class="btn-green" onclick="doRefresh()">2. Rotate Refresh Token</button>
          <button class="btn-blue" onclick="callApi('stateless')">Call Stateless API</button>
          <button class="btn-blue" onclick="callApi('strict')">Call Strict (JTI Blocklist) API</button>
        </div>
        <div class="btn-row">
          <button class="btn-amber" onclick="doLogout(false)">Logout (Refresh Only — Exposes Limitation!)</button>
          <button class="btn-red" onclick="doLogout(true)">Logout + Revoke Access JTI</button>
          <button class="btn-ghost" onclick="resetLab()">Reset DB</button>
        </div>
        <div class="terminal" id="actionOut">// Click "1. Login" to begin...</div>
      </div>

      <!-- Reuse Detection Attack Simulator -->
      <div class="card">
        <h2><span>🚨</span> 2. Refresh Token Theft / Reuse Detection</h2>
        <p class="hint">Try this flow: (1) Login → (2) Rotate Refresh Token → (3) Click "Replay Old Token" below. Watch PostgreSQL revoke the entire token family!</p>
        <div class="btn-row">
          <button class="btn-red" onclick="replayOldToken()">Simulate Attacker Replaying Stolen Old Refresh Token</button>
        </div>
        <div class="terminal" id="reuseOut">// Note: Refresh cookies cannot be read from JS (HttpOnly). To test reuse here, server compares cookie state or simulated replay!</div>
      </div>
    </div>

    <div class="card">
      <h2><span>🗄️</span> 3. PostgreSQL <code>refresh_tokens</code> Table Inspector (SHA-256 Hashes)</h2>
      <table>
        <thead><tr><th>ID</th><th>Family</th><th>SHA-256 Hash Preview</th><th>Used?</th><th>Revoked?</th></tr></thead>
        <tbody id="tokensBody"></tbody>
      </table>
    </div>
  </div>

  <script>
    let accessToken = '';
    let accessExpEpoch = 0;

    setInterval(function () {
      const pill = document.getElementById('ttlPill');
      if (!accessToken) {
        pill.className = 'ttl-pill';
        pill.textContent = 'Access Token: None (RAM empty)';
        return;
      }
      const left = Math.max(0, Math.ceil(accessExpEpoch - Date.now() / 1000));
      pill.className = left > 0 ? 'ttl-pill' : 'ttl-pill expired';
      pill.textContent = left > 0 ? 'Access Token TTL: ' + left + 's' : 'Access Token: EXPIRED (Click Rotate!)';
    }, 300);

    function parseJwtExp(tok) {
      try {
        const payload = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        return payload.exp || 0;
      } catch { return 0; }
    }

    async function inspectDb() {
      const r = await fetch('/api/auth/tokens-inspect');
      const data = await r.json();
      const tbody = document.getElementById('tokensBody');
      tbody.innerHTML = '';
      data.refreshTokensTable.forEach(function (row) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = '#' + row.id;
        const td2 = document.createElement('td'); td2.textContent = row.family_id;
        const td3 = document.createElement('td'); td3.textContent = row.token_hash_preview;
        const td4 = document.createElement('td'); td4.textContent = String(row.used); td4.className = row.used ? 'warn' : 'ok';
        const td5 = document.createElement('td'); td5.textContent = String(row.revoked); td5.className = row.revoked ? 'bad' : 'ok';
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4); tr.appendChild(td5);
        tbody.appendChild(tr);
      });
    }

    async function doLogin() {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
      const data = await r.json();
      accessToken = data.accessToken || '';
      accessExpEpoch = parseJwtExp(accessToken);
      document.getElementById('actionOut').textContent = JSON.stringify(data, null, 2);
      await inspectDb();
    }

    async function doRefresh() {
      const r = await fetch('/api/auth/refresh', { method: 'POST' });
      const data = await r.json();
      if (data.accessToken) {
        accessToken = data.accessToken;
        accessExpEpoch = parseJwtExp(accessToken);
      }
      document.getElementById('actionOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(data, null, 2);
      await inspectDb();
    }

    async function callApi(kind) {
      const r = await fetch('/api/protected/' + kind, {
        headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : {}
      });
      document.getElementById('actionOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function doLogout(revokeAccessJti) {
      const headers = { 'Content-Type': 'application/json' };
      if (accessToken) headers['Authorization'] = 'Bearer ' + accessToken;
      const r = await fetch('/api/auth/logout', {
        method: 'POST', headers, body: JSON.stringify({ revokeAccessJti })
      });
      // Note: Intentionally keeping 'accessToken' variable in JS demo ONLY so you can test calling Stateless vs Strict API right after logout!
      document.getElementById('actionOut').textContent = JSON.stringify(await r.json(), null, 2) +
        '\\n\\n👉 Now click "Call Stateless API" vs "Call Strict (JTI Blocklist) API" to see the difference!';
      await inspectDb();
    }

    async function replayOldToken() {
      const r = await fetch('/api/auth/simulate-reuse-attack', { method: 'POST' });
      document.getElementById('reuseOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await inspectDb();
    }

    async function resetLab() {
      await fetch('/api/auth/reset-lab', { method: 'POST' });
      accessToken = ''; accessExpEpoch = 0;
      document.getElementById('actionOut').textContent = '// Lab reset.';
      await inspectDb();
    }

    inspectDb();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🎟️ Section 7 (Authentication Vulnerabilities Lab) running at http://localhost:${PORT} [${db.mode}]\n`);
    });
  });
}

module.exports = {
  app,
  initDb,
  sha256Hex,
  verifyStatelessAccess,
  verifyRevocableAccess
};
