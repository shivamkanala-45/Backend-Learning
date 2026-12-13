// =============================================================================
// 🚦 SECURITY SECTION 5: Rate Limiting & Brute-Force Protection
// =============================================================================
//
// 🧠 1. WHAT IS RATE LIMITING?
// -----------------------------------------------------------------------------
// Rate Limiting restricts how many HTTP requests a client (by IP address,
// user ID, or API key) can make within a specific time window (e.g., 100
// requests per 15 minutes, or 5 login attempts per minute).
//
// 🏢 REAL-WORLD ANALOGY: THE NIGHTCLUB BOUNCER & THE BANK ATM
// -----------------------------------------------------------------------------
//   • Global Rate Limit (Bouncer at the Door): Even normal visitors can only
//     enter at a reasonable pace so the club doesn't get crushed by a crowd.
//   • Route-Specific Login Limit (Bank ATM PIN Lock): You might check your
//     receipt 20 times, but if you enter the wrong PIN 5 times in a row, the
//     ATM temporarily locks you out to stop guessing!
//
// ⚠️ 2. WHY RATE LIMITING MATTERS FOR BACKEND SECURITY:
// -----------------------------------------------------------------------------
//   1. Stops Brute-Force & Credential Stuffing: Prevents attackers from trying
//      thousands of passwords per second on `POST /api/auth/login`.
//   2. Prevents OTP / Email / SMS Flooding: Protects `/forgot-password` and
//      verification endpoints from costing you money or spamming users.
//   3. Mitigates API Scraping & DoS (Denial of Service): Stops one greedy
//      client from saturating your PostgreSQL pool (`max: 10`) or CPU!
//
// 🌐 3. GLOBAL vs ROUTE-SPECIFIC LIMITS & HTTP 429:
// -----------------------------------------------------------------------------
//   • GLOBAL LIMITER (`app.use('/api', globalLimiter)`):
//     Generous ceiling across all API endpoints (e.g., 100 req / 15 min, or
//     12 req / 30s in our interactive lab so you can test it easily!).
//   • ROUTE-SPECIFIC LIMITER (`app.post('/api/auth/login', loginLimiter, ...)`):
//     Much stricter ceiling on sensitive endpoints (e.g., 5 attempts / 60s),
//     often keyed by BOTH IP + target email (`${ip}:${email}`).
//   • HTTP `429 Too Many Requests`:
//     When a client exceeds the limit, the server MUST reject the request with
//     status `429` BEFORE running controllers or Bcrypt/DB queries—saving CPU!
//     Standard response headers tell well-behaved clients when to retry:
//       - `RateLimit-Limit`: Max allowed requests in the window
//       - `RateLimit-Remaining`: Requests left in the current window
//       - `RateLimit-Reset`: Unix timestamp (or seconds) when window resets
//       - `Retry-After`: Seconds the client should wait before retrying
//
// 🗄️ 4. REDIS-BASED PRODUCTION CONSIDERATIONS (CRITICAL!):
// -----------------------------------------------------------------------------
// This educational lab uses an in-memory `Map` so it runs with zero external
// services. In **PRODUCTION**, an in-memory store FAILS for 3 reasons:
//   1. Horizontal Scaling: Behind a load balancer (PM2 cluster, Kubernetes,
//      Docker replicas), 4 Node instances each have separate RAM! A limit of 5
//      becomes 4 × 5 = 20 attempts!
//   2. Server Restarts: Every deploy wipes the `Map`, resetting attacker bans.
//   3. Memory Growth: Millions of unique spoofed/bot IPs can bloat Node RAM.
//
// ✅ PRODUCTION SOLUTION: `express-rate-limit` + `rate-limit-redis` + `trust proxy`
// -----------------------------------------------------------------------------
//   const rateLimit = require('express-rate-limit');
//   const { RedisStore } = require('rate-limit-redis');
//   const Redis = require('ioredis');
//   const redisClient = new Redis(process.env.REDIS_URL);
//
//   // CRITICAL behind NGINX / Cloudflare / Render / AWS ALB:
//   app.set('trust proxy', 1); // Otherwise req.ip is the load balancer's IP!
//
//   const loginLimiter = rateLimit({
//     windowMs: 15 * 60 * 1000,
//     max: 5,
//     standardHeaders: true,  // Sends RateLimit-* headers
//     legacyHeaders: false,
//     skipSuccessfulRequests: true, // Don't punish users who log in cleanly
//     store: new RedisStore({ sendCommand: (...args) => redisClient.call(...args) })
//   });
//
// ❌ 5. COMMON MISTAKES:
// -----------------------------------------------------------------------------
//   • Forgetting `app.set('trust proxy', 1)` behind a reverse proxy—everyone
//     shares the proxy's single IP, so one abuser locks out ALL your users!
//   • Placing rate limiting AFTER expensive `bcrypt.compare()` or DB queries.
//   • Trusting client-spoofable headers like `X-Forwarded-For` blindly without
//     configuring Express `trust proxy` depth properly.
// =============================================================================

const path = require('path');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9105;

// In production behind NGINX / ALB / Cloudflare: app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. PostgreSQL Audit Layer (Live PG when USE_POSTGRES=true, else Simulator)
// -----------------------------------------------------------------------------
const demoUser = {
  id: 1,
  email: 'alice@company.com',
  passwordHash: bcrypt.hashSync('AlicePass123!', 10)
};

const simulatorAuditEvents = [];
let nextEventId = 1;

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    if (normalized.startsWith('CREATE TABLE IF NOT EXISTS')) return { rows: [] };
    if (normalized.startsWith('INSERT INTO rate_limit_audit')) {
      const row = {
        id: nextEventId++,
        limiter_name: params[0],
        client_key: params[1],
        status_code: params[2],
        details: params[3],
        created_at: new Date().toISOString()
      };
      simulatorAuditEvents.unshift(row);
      if (simulatorAuditEvents.length > 25) simulatorAuditEvents.pop();
      return { rows: [row] };
    }
    if (normalized.startsWith('SELECT id, limiter_name, client_key, status_code, details, created_at FROM rate_limit_audit')) {
      return { rows: simulatorAuditEvents.slice(0, 15) };
    }
    if (normalized.startsWith('DELETE FROM rate_limit_audit')) {
      simulatorAuditEvents.length = 0;
      nextEventId = 1;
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
      CREATE TABLE IF NOT EXISTS rate_limit_audit (
        id SERIAL PRIMARY KEY,
        limiter_name VARCHAR(50) NOT NULL,
        client_key VARCHAR(120) NOT NULL,
        status_code INT NOT NULL,
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    db = { mode: 'postgresql-live', query: (t, p) => pgPool.query(t, p) };
  } catch (err) {
    console.warn('⚠️ PostgreSQL unavailable, using simulator:', err.message);
  }
}

async function logAuditEvent(limiterName, clientKey, statusCode, details) {
  await db.query(
    'INSERT INTO rate_limit_audit (limiter_name, client_key, status_code, details) VALUES ($1, $2, $3, $4);',
    [limiterName, clientKey, statusCode, details]
  );
}

// -----------------------------------------------------------------------------
// 2. Reusable Express Rate Limiter Factory (Models express-rate-limit + Redis)
// -----------------------------------------------------------------------------
const limiterStores = [];

function createRateLimiter({ name, windowMs, max, keyGenerator, message }) {
  // In production, replace this Map with a shared RedisStore (atomic INCR + PEXPIRE)
  const hits = new Map();
  limiterStores.push({ name, hits, windowMs, max });

  return async function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = keyGenerator ? keyGenerator(req) : (req.ip || 'unknown');

    let record = hits.get(key);
    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
      hits.set(key, record);
    }

    record.count += 1;
    const remaining = Math.max(0, max - record.count);
    const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));

    // Attach standard IETF RateLimit headers on every response
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(retryAfterSec));

    if (record.count > max) {
      res.setHeader('Retry-After', String(retryAfterSec));
      await logAuditEvent(name, key, 429, `Blocked (${record.count}/${max} in window)`);

      return res.status(429).json({
        success: false,
        statusCode: 429,
        error: 'TOO_MANY_REQUESTS',
        limiter: name,
        message: message || `Rate limit exceeded. Try again in ${retryAfterSec}s.`,
        retryAfterSeconds: retryAfterSec
      });
    }

    next();
  };
}

// Tier 1: Global API Rate Limiter (12 requests per 30s for easy interactive testing)
const globalApiLimiter = createRateLimiter({
  name: 'global_api',
  windowMs: 30 * 1000,
  max: 12,
  message: 'Global API limit reached (12 req / 30s). Slow down!'
});

// Tier 2: Strict Route-Specific Login Limiter (5 attempts per 60s per IP + email)
const loginLimiter = createRateLimiter({
  name: 'login_strict',
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: (req) => `${req.ip || 'local'}:${String(req.body?.email || 'anon').toLowerCase()}`,
  message: 'Too many failed login attempts for this account. Wait 60s before retrying.'
});

// Tier 3: Expensive Export/Report Route Limiter (3 requests per 30s)
const reportLimiter = createRateLimiter({
  name: 'report_export',
  windowMs: 30 * 1000,
  max: 3,
  message: 'Report export limit reached (3 req / 30s).'
});

// Apply global limiter ONLY to /api/* except status/reset helper routes
app.use('/api/v1', globalApiLimiter);

// -----------------------------------------------------------------------------
// 3. API Routes Demonstrating Global, Route-Specific & Login Rate Limits
// -----------------------------------------------------------------------------
app.get('/api/v1/feed', (req, res) => {
  res.json({
    success: true,
    message: 'Normal API response (protected by global 12 req / 30s limiter).',
    remaining: Number(res.getHeader('RateLimit-Remaining')),
    limit: Number(res.getHeader('RateLimit-Limit'))
  });
});

app.get('/api/v1/reports/export', reportLimiter, (req, res) => {
  res.json({
    success: true,
    message: 'Heavy report generated (protected by both Global + Route-Specific 3 req / 30s limiter!).',
    remainingForRoute: Number(res.getHeader('RateLimit-Remaining'))
  });
});

app.post('/api/v1/auth/login', loginLimiter, async (req, res) => {
  const { email = '', password = '' } = req.body;
  const isMatch =
    String(email).toLowerCase() === demoUser.email &&
    (await bcrypt.compare(String(password), demoUser.passwordHash));

  if (!isMatch) {
    await logAuditEvent('login_strict', `${req.ip || 'local'}:${email}`, 401, 'Invalid credentials');
    return res.status(401).json({
      success: false,
      error: 'Invalid email or password.',
      attemptsRemainingBefore429: Number(res.getHeader('RateLimit-Remaining'))
    });
  }

  await logAuditEvent('login_strict', `${req.ip || 'local'}:${email}`, 200, 'Login succeeded');
  res.json({
    success: true,
    message: 'Login succeeded!',
    user: { id: demoUser.id, email: demoUser.email }
  });
});

// Admin / Lab Status & Reset Controls (not rate-limited so UI always updates)
app.get('/api/rate-limit/status', async (req, res) => {
  const auditRes = await db.query(
    'SELECT id, limiter_name, client_key, status_code, details, created_at FROM rate_limit_audit ORDER BY id DESC LIMIT 15;'
  );
  const now = Date.now();
  const activeBuckets = limiterStores.map((s) => ({
    limiter: s.name,
    max: s.max,
    windowSeconds: s.windowMs / 1000,
    keys: [...s.hits.entries()].map(([k, v]) => ({
      key: k,
      count: v.count,
      resetsInSeconds: Math.max(0, Math.ceil((v.resetAt - now) / 1000))
    }))
  }));

  res.json({ dbMode: db.mode, activeBuckets, recentEvents: auditRes.rows });
});

app.post('/api/rate-limit/reset', async (req, res) => {
  limiterStores.forEach((s) => s.hits.clear());
  await db.query('DELETE FROM rate_limit_audit;');
  res.json({ success: true, message: 'All rate-limit counters and audit logs cleared.' });
});

// -----------------------------------------------------------------------------
// 4. Interactive Rate Limiting & HTTP 429 Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 5: Rate Limiting & HTTP 429 Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --blue:#38bdf8; --green:#34d399; --red:#f87171; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#1c1933 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(251,191,36,0.14); color:var(--amber); border:1px solid rgba(251,191,36,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#fbbf24); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.76rem; font-weight:600; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input { width:100%; padding:9px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-green { background:#059669; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.82rem; margin-top:8px; }
    th, td { text-align:left; padding:8px; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.74rem; text-transform:uppercase; }
    .s429 { color:var(--red); font-weight:700; }
    .s200 { color:var(--green); font-weight:700; }
    .s401 { color:var(--amber); font-weight:700; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 5 • Rate Limiting</span>
        <h1>Express Rate Limiting &amp; Brute-Force Lab</h1>
        <p class="subtitle">Test Global (<code>12/30s</code>), Report Export (<code>3/30s</code>), and Login Protection (<code>5/60s</code>) limiters, inspect <code>HTTP 429</code> + <code>Retry-After</code>, and review Redis cluster patterns.</p>
      </div>
      <button class="btn-ghost" onclick="resetAll()">Reset All Limiters</button>
    </header>

    <div class="grid-2">
      <!-- Login Protection -->
      <div class="card">
        <h2><span>🔐</span> 1. Brute-Force Login Limiter (5 Attempts / 60s)</h2>
        <p class="hint">Keyed by <code>IP + email</code>. Send 6 bad logins to watch Express return <code>429 Too Many Requests</code> before Bcrypt even runs!</p>
        <label>Email</label>
        <input id="loginEmail" value="alice@company.com" />
        <label>Password (Valid: <code>AlicePass123!</code>)</label>
        <input id="loginPass" value="WrongPassword!" />
        <div class="btn-row">
          <button class="btn-amber" onclick="tryLogin()">Send 1 Login Attempt</button>
          <button class="btn-red" onclick="burstLogin(6)">Burst 6 Bad Logins (Trigger 429)</button>
          <button class="btn-green" onclick="fillValidLogin()">Fill Valid Password</button>
        </div>
        <div class="terminal" id="loginOut">// Login responses &amp; RateLimit-* headers appear here...</div>
      </div>

      <!-- Global & Route-Specific Limiters -->
      <div class="card">
        <h2><span>⚡</span> 2. Global (12/30s) vs Report Export (3/30s)</h2>
        <p class="hint">Notice how strict route-specific limits protect expensive endpoints without blocking normal feed calls.</p>
        <div class="btn-row">
          <button class="btn-blue" onclick="hitFeed()">GET /api/v1/feed (Global)</button>
          <button class="btn-amber" onclick="burstReport(4)">Burst 4x GET /api/v1/reports/export</button>
        </div>
        <div class="terminal" id="routeOut">// Route rate-limit headers appear here...</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2><span>📊</span> 3. Live Window Counters &amp; Audit Events</h2>
        <div class="terminal" id="bucketsBox" style="max-height:140px; margin-bottom:10px;">// Active buckets...</div>
        <table>
          <thead><tr><th>Limiter</th><th>Key</th><th>Status</th><th>Details</th></tr></thead>
          <tbody id="auditBody"></tbody>
        </table>
      </div>

      <div class="card">
        <h2><span>🗄️</span> 4. Production Redis &amp; Reverse Proxy Checklist</h2>
        <p class="hint">Why in-memory Maps are only for local demos:</p>
        <div class="terminal">1. Shared Redis Store:
   Use express-rate-limit + rate-limit-redis so all Node.js
   instances behind your load balancer share one atomic counter.

2. Trust Proxy Setting:
   Set app.set('trust proxy', 1) behind NGINX / Render / AWS ALB
   so req.ip resolves to the real visitor IP, NOT the proxy IP!

3. Order Matters:
   Mount loginLimiter BEFORE bcrypt.compare() and DB queries so
   blocked attackers consume near-zero CPU.</div>
      </div>
    </div>
  </div>

  <script>
    function fillValidLogin() {
      document.getElementById('loginPass').value = 'AlicePass123!';
    }

    async function refreshStatus() {
      const r = await fetch('/api/rate-limit/status');
      const data = await r.json();
      document.getElementById('bucketsBox').textContent = JSON.stringify(data.activeBuckets, null, 2);
      const tbody = document.getElementById('auditBody');
      tbody.innerHTML = '';
      data.recentEvents.slice(0, 8).forEach(function (ev) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = ev.limiter_name;
        const td2 = document.createElement('td'); td2.textContent = ev.client_key;
        const td3 = document.createElement('td'); td3.textContent = ev.status_code;
        td3.className = ev.status_code === 429 ? 's429' : (ev.status_code === 200 ? 's200' : 's401');
        const td4 = document.createElement('td'); td4.textContent = ev.details;
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
        tbody.appendChild(tr);
      });
    }

    async function tryLogin() {
      const r = await fetch('/api/v1/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: document.getElementById('loginEmail').value, password: document.getElementById('loginPass').value })
      });
      const headers = {
        limit: r.headers.get('RateLimit-Limit'),
        remaining: r.headers.get('RateLimit-Remaining'),
        resetSec: r.headers.get('RateLimit-Reset'),
        retryAfter: r.headers.get('Retry-After')
      };
      document.getElementById('loginOut').textContent = 'HTTP ' + r.status + '\\nHeaders: ' + JSON.stringify(headers) + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshStatus();
    }

    async function burstLogin(n) {
      const log = [];
      for (let i = 1; i <= n; i++) {
        const r = await fetch('/api/v1/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: document.getElementById('loginEmail').value, password: 'bad-' + i })
        });
        const body = await r.json();
        log.push('Attempt #' + i + ' -> HTTP ' + r.status + ' (remaining=' + r.headers.get('RateLimit-Remaining') + ') ' + (body.error || ''));
      }
      document.getElementById('loginOut').textContent = log.join('\\n');
      await refreshStatus();
    }

    async function hitFeed() {
      const r = await fetch('/api/v1/feed');
      document.getElementById('routeOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshStatus();
    }

    async function burstReport(n) {
      const log = [];
      for (let i = 1; i <= n; i++) {
        const r = await fetch('/api/v1/reports/export');
        const body = await r.json();
        log.push('Export #' + i + ' -> HTTP ' + r.status + ' (Retry-After=' + (r.headers.get('Retry-After') || '-') + ') ' + (body.message || body.error));
      }
      document.getElementById('routeOut').textContent = log.join('\\n');
      await refreshStatus();
    }

    async function resetAll() {
      await fetch('/api/rate-limit/reset', { method: 'POST' });
      document.getElementById('loginOut').textContent = '// Counters reset.';
      document.getElementById('routeOut').textContent = '// Counters reset.';
      await refreshStatus();
    }

    refreshStatus();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🚦 Section 5 (Rate Limiting Lab) running at http://localhost:${PORT} [${db.mode}]\n`);
    });
  });
}

module.exports = { app, initDb, createRateLimiter, limiterStores };
