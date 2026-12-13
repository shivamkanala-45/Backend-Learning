// =============================================================================
// 🎭 SECURITY SECTION 3: CSRF (Cross-Site Request Forgery)
// =============================================================================
//
// 🧠 1. WHAT IS CSRF (CROSS-SITE REQUEST FORGERY)?
// -----------------------------------------------------------------------------
// CSRF is an attack where a malicious website tricks a victim's ALREADY
// LOGGED-IN browser into sending an unwanted, state-changing request (like
// transferring money, changing an email, or deleting an account) to another
// website where the victim is currently authenticated!
//
// 🏢 REAL-WORLD ANALOGY: THE OBEDIENT BUTLER & THE STAMPED ENVELOPE
// -----------------------------------------------------------------------------
// Imagine your browser is a loyal butler who holds your VIP bank stamp
// (your session cookie) in his pocket:
//   1. Whenever ANY envelope addressed to `mybank.com` leaves your house, the
//      butler AUTOMATICALLY stamps it with your VIP bank badge.
//   2. A stranger (`evil-site.com`) slips a forged letter ("Transfer $5,000 to
//      Attacker") into your mailbox addressed to `mybank.com`.
//   3. Your butler sees `mybank.com` on the address, stamps your VIP badge on
//      it automatically, and mails it! The bank sees a valid stamp and pays out!
//
// ⚠️ KEY INSIGHT: WHY ATTACKERS DON'T NEED TO KNOW YOUR COOKIE VALUE!
// -----------------------------------------------------------------------------
// Unlike XSS (where an attacker tries to steal data), in CSRF the attacker
// NEVER needs to read or know your session cookie!
// Because browsers **automatically attach matching cookies** to HTTP requests
// sent to `mybank.com`—even when the form or request originated from
// `evil-site.com`!
//
// 🔄 2. COMPLETE BANK-TRANSFER CSRF ATTACK FLOW:
// -----------------------------------------------------------------------------
//   [1] Victim logs into `https://mybank.com`
//          │
//          ▼ Server sets `Set-Cookie: bank_session=alice_secret_sid`
//   [2] Victim keeps that tab/session active and visits `https://evil-prizes.com`
//          │
//          ▼ Evil page silently auto-submits a hidden HTML form:
//            <form action="https://mybank.com/api/bank/transfer" method="POST">
//              <input type="hidden" name="to" value="attacker_acct">
//              <input type="hidden" name="amount" value="5000">
//            </form>
//   [3] Victim's browser sees destination = `mybank.com` and AUTOMATICALLY attaches:
//            `Cookie: bank_session=alice_secret_sid`
//          │
//          ▼
//   [4] `mybank.com` sees a valid `bank_session` cookie and executes the
//       $5,000 transfer! (Note: Same-Origin Policy stops `evil-prizes.com` from
//       reading the response, NOT from sending the state-changing POST!)
//
// 🛡️ 3. THE THREE MAIN CSRF DEFENSES IN EXPRESS:
// -----------------------------------------------------------------------------
// DEFENSE A — `SameSite` Cookie Attribute:
//   • `SameSite: 'Strict'`: Cookie is NEVER sent on any cross-site request (not
//     even when clicking a normal link from Gmail to your site). Strongest CSRF
//     defense, slight UX friction on external links.
//   • `SameSite: 'Lax'` (Modern browser default): Cookie is WITHHELD on dangerous
//     cross-site `POST`/`PUT`/`DELETE`/fetch/iframe requests, while still sent
//     on safe top-level `GET` link navigations. Great security + UX balance!
//   • `SameSite: 'None'` (Requires `secure: true` / HTTPS): Cookie IS sent on
//     cross-site requests (needed only for embedded widgets/cross-domain SSO).
//     If you use `SameSite: 'None'`, CSRF tokens + Origin checks are MANDATORY!
//
// DEFENSE B — `Origin` / `Referer` Header Validation:
//   • Browsers attach `Origin` (or `Referer`) on state-changing requests (`POST`,
//     `PUT`, `PATCH`, `DELETE`), and JavaScript on `evil-site.com` CANNOT forge
//     those forbidden headers!
//   • Express middleware checks that `req.headers.origin` (or `Referer` origin)
//     matches our trusted frontend origin(s) and rejects mismatches with `403`.
//
// DEFENSE C — CSRF Tokens (Synchronizer / Double-Submit Token Pattern):
//   • Server generates a high-entropy random token (`crypto.randomBytes(32)`)
//     tied to the user's session (or signed cookie).
//   • Frontend reads the token (via `/api/csrf-token` or a non-HttpOnly CSRF
//     cookie) and explicitly attaches it as a custom header: `X-CSRF-Token`.
//   • WHY IT STOPS CSRF:
//       1. Evil sites cannot read `/api/csrf-token` or your cookies (blocked by SOP!).
//       2. Plain HTML `<form>` submissions CANNOT attach custom `X-CSRF-Token` headers!
//
// 🎟️ 4. JWT IN COOKIES vs JWT IN `Authorization` HEADER:
// -----------------------------------------------------------------------------
//   • JWT in `Authorization: Bearer <token>` header:
//     Your frontend JavaScript must MANUALLY read the token from memory and add
//     `headers: { Authorization: 'Bearer ...' }`. Evil websites CANNOT force a
//     browser to auto-attach an `Authorization` header across origins—so manual
//     Bearer tokens naturally resist traditional CSRF!
//
//   • JWT stored in a Cookie (`res.cookie('jwt', token, { httpOnly: true })`):
//     Even though the token is a JWT instead of a session ID, it is STILL inside
//     a cookie! Browsers auto-attach cookies—so **JWTs in cookies ARE STILL
//     VULNERABLE to CSRF** unless you apply `SameSite: 'Lax'/'Strict'`, Origin
//     checks, and/or CSRF tokens!
//
// ❌ 5. COMMON MISTAKES & BEST PRACTICES:
// -----------------------------------------------------------------------------
//   • Mistake 1: Performing state changes on `GET` routes (`/api/transfer?to=x`)
//     — `GET` is bypassed even by `SameSite=Lax` link clicks or `<img>` tags!
//   • Mistake 2: Assuming CORS blocks `<form method="POST">` CSRF (HTML forms do
//     NOT trigger CORS preflight!).
//   • Mistake 3: Thinking "we use JWT so we have zero CSRF risk" while storing
//     that JWT or Refresh Token inside a cookie without `SameSite` + Origin/CSRF checks.
//   • Note: The old `csurf` npm package is deprecated; modern Express apps combine
//     `SameSite: 'lax'/'strict'` + `Origin` verification + custom `crypto` CSRF tokens.
// =============================================================================

const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 9103;
const JWT_SECRET = 'csrf-demo-jwt-secret-key';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const TRUSTED_ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
const csrfTokenStore = new Map();

const bankAccount = {
  owner: 'alice',
  balance: 10000,
  sameSitePolicy: null,
  transfers: []
};

function recordLedger(entry) {
  bankAccount.transfers.unshift({
    id: bankAccount.transfers.length + 1,
    timestamp: new Date().toLocaleTimeString(),
    ...entry
  });
}

// -----------------------------------------------------------------------------
// 1. Express Security Middlewares: Cookie Auth, Bearer Auth, Origin & CSRF Token
// -----------------------------------------------------------------------------
function requireAuthenticatedCookie(req, res, next) {
  const token = req.cookies.auth_jwt;
  if (!token) {
    return res.status(401).json({ success: false, error: 'Missing auth_jwt cookie. Login first!' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired auth_jwt cookie.' });
  }
}

function requireBearerJwt(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing Authorization: Bearer <token> header.' });
  }
  try {
    req.user = jwt.verify(auth.slice(7), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid Bearer JWT.' });
  }
}

function verifyOriginMiddleware(req, res, next) {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (originHeader) {
    if (!TRUSTED_ORIGINS.has(originHeader)) {
      recordLedger({ mode: 'PROTECTED', status: 'BLOCKED', defense: 'Origin Check', reason: `Untrusted Origin: ${originHeader}` });
      return res.status(403).json({
        success: false,
        defense: 'Origin Header Validation',
        error: `CSRF Blocked: Untrusted Origin '${originHeader}'.`
      });
    }
    return next();
  }

  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!TRUSTED_ORIGINS.has(refOrigin)) {
        recordLedger({ mode: 'PROTECTED', status: 'BLOCKED', defense: 'Referer Check', reason: `Untrusted Referer: ${refOrigin}` });
        return res.status(403).json({
          success: false,
          defense: 'Referer Header Validation',
          error: `CSRF Blocked: Untrusted Referer '${refOrigin}'.`
        });
      }
      return next();
    } catch {
      return res.status(403).json({ success: false, error: 'Malformed Referer header.' });
    }
  }

  recordLedger({ mode: 'PROTECTED', status: 'BLOCKED', defense: 'Origin/Referer Missing', reason: 'No Origin/Referer on mutation' });
  return res.status(403).json({
    success: false,
    error: 'CSRF Blocked: Missing Origin/Referer header on state-changing request.'
  });
}

function verifyCsrfTokenMiddleware(req, res, next) {
  const submittedToken = req.headers['x-csrf-token'] || req.body?._csrf;
  const expectedToken = csrfTokenStore.get(req.user.sessionJti);

  if (!submittedToken || !expectedToken) {
    recordLedger({ mode: 'PROTECTED', status: 'BLOCKED', defense: 'X-CSRF-Token', reason: 'Missing CSRF token' });
    return res.status(403).json({
      success: false,
      defense: 'CSRF Token Validation',
      error: 'CSRF Blocked: Missing X-CSRF-Token header.'
    });
  }

  const bufA = Buffer.from(String(submittedToken));
  const bufB = Buffer.from(String(expectedToken));
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    recordLedger({ mode: 'PROTECTED', status: 'BLOCKED', defense: 'X-CSRF-Token', reason: 'Token mismatch' });
    return res.status(403).json({
      success: false,
      defense: 'CSRF Token Validation',
      error: 'CSRF Blocked: Invalid CSRF token!'
    });
  }

  next();
}

// -----------------------------------------------------------------------------
// 2. Auth, Bank Transfer & Cross-Site Behavior Simulator Endpoints
// -----------------------------------------------------------------------------
app.post('/api/auth/login-cookie', (req, res) => {
  const sameSitePolicy = ['strict', 'lax', 'none'].includes(req.body?.sameSitePolicy)
    ? req.body.sameSitePolicy
    : 'lax';
  const sessionJti = crypto.randomBytes(16).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');

  csrfTokenStore.set(sessionJti, csrfToken);
  bankAccount.sameSitePolicy = sameSitePolicy;

  const jwtCookie = jwt.sign({ username: 'alice', sessionJti }, JWT_SECRET, { expiresIn: '1h' });
  const cookieOptions = { httpOnly: true, sameSite: sameSitePolicy, maxAge: 3600000 };
  if (sameSitePolicy === 'none') cookieOptions.secure = true;

  res.cookie('auth_jwt', jwtCookie, cookieOptions);

  res.json({
    success: true,
    authMode: 'JWT inside HttpOnly Cookie',
    sameSitePolicy,
    csrfToken,
    message: `Logged in! auth_jwt cookie issued with SameSite=${sameSitePolicy.toUpperCase()}.`
  });
});

app.post('/api/auth/login-bearer', (req, res) => {
  const bearerToken = jwt.sign({ username: 'alice', authType: 'bearer' }, JWT_SECRET, { expiresIn: '1h' });
  res.json({
    success: true,
    authMode: 'JWT inside Authorization: Bearer Header',
    bearerToken,
    message: 'Bearer JWT issued. Browsers NEVER auto-attach Authorization headers across origins!'
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies.auth_jwt;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      csrfTokenStore.delete(decoded.sessionJti);
    } catch { /* ignore */ }
  }
  res.clearCookie('auth_jwt');
  bankAccount.sameSitePolicy = null;
  res.json({ success: true, message: 'Logged out and cleared auth_jwt cookie.' });
});

app.get('/api/bank/account', (req, res) => {
  res.json({
    owner: bankAccount.owner,
    balance: bankAccount.balance,
    hasAuthCookie: Boolean(req.cookies.auth_jwt),
    sameSitePolicy: bankAccount.sameSitePolicy,
    transfers: bankAccount.transfers
  });
});

// ❌ Vulnerable Cookie Endpoint (no Origin check, no CSRF token)
app.post('/api/bank/transfer-vulnerable', requireAuthenticatedCookie, (req, res) => {
  const amount = Math.max(1, Number(req.body.amount) || 500);
  const to = String(req.body.to || 'evil_acct');
  bankAccount.balance -= amount;
  recordLedger({ mode: 'VULNERABLE (Cookie Only)', status: 'EXECUTED', to, amount });

  res.json({
    success: true,
    warning: `⚠️ Transfer of $${amount} to ${to} SUCCEEDED using cookie alone!`,
    account: bankAccount
  });
});

// ✅ Protected Cookie Endpoint (Cookie + Origin + X-CSRF-Token)
app.post(
  '/api/bank/transfer-protected',
  requireAuthenticatedCookie,
  verifyOriginMiddleware,
  verifyCsrfTokenMiddleware,
  (req, res) => {
    const amount = Math.max(1, Number(req.body.amount) || 500);
    const to = String(req.body.to || 'friend');
    bankAccount.balance -= amount;
    recordLedger({ mode: 'PROTECTED (Cookie+Origin+CSRF)', status: 'EXECUTED', to, amount });

    res.json({
      success: true,
      message: `✅ Transfer of $${amount} to ${to} approved (Cookie + Origin + X-CSRF-Token verified).`,
      account: bankAccount
    });
  }
);

// ✅ Bearer Header Endpoint (Manual Authorization header)
app.post('/api/bank/transfer-bearer', requireBearerJwt, (req, res) => {
  const amount = Math.max(1, Number(req.body.amount) || 250);
  const to = String(req.body.to || 'savings');
  bankAccount.balance -= amount;
  recordLedger({ mode: 'BEARER HEADER', status: 'EXECUTED', to, amount });

  res.json({
    success: true,
    message: `✅ Transfer of $${amount} to ${to} succeeded via manual Authorization: Bearer header!`,
    account: bankAccount
  });
});

// Cross-site browser behavior simulator (SameSite Strict vs Lax vs None vs Bearer)
app.post('/api/csrf/simulate-cross-site', (req, res) => {
  const { sameSite = 'lax', vector = 'hidden-post-form', authStorage = 'cookie' } = req.body;

  if (authStorage === 'bearer') {
    return res.json({
      cookieOrHeaderAttached: false,
      outcome: 'CSRF IMMUNE (Traditional Form/Link)',
      explanation:
        'Evil websites cannot force a browser to attach an `Authorization: Bearer` header automatically. Only XSS (not CSRF) could touch tokens in JS.'
    });
  }

  let cookieAttached = false;
  if (sameSite === 'none') {
    cookieAttached = true;
  } else if (sameSite === 'lax') {
    cookieAttached = vector === 'top-level-get-link';
  } else if (sameSite === 'strict') {
    cookieAttached = false;
  }

  res.json({
    sameSite,
    vector,
    cookieAttachedByBrowser: cookieAttached,
    outcome: cookieAttached
      ? '⚠️ BROWSER ATTACHED COOKIE! Origin check + X-CSRF-Token on Express are needed to stop this.'
      : '🛡️ BROWSER WITHHELD COOKIE! SameSite blocked the cross-site credential automatically.',
    note: vector === 'top-level-get-link'
      ? 'Remember: NEVER execute transfers or deletions on GET routes!'
      : 'Plain HTML <form method="POST"> skips CORS preflight—always protect cookie endpoints!'
  });
});

app.post('/api/bank/reset', (req, res) => {
  bankAccount.balance = 10000;
  bankAccount.transfers = [];
  res.json({ success: true, account: bankAccount });
});

// -----------------------------------------------------------------------------
// 3. Professional Interactive CSRF Attack & Defense Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 3: CSRF Defense & SameSite Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --green:#34d399; --red:#f87171; --amber:#fbbf24; --blue:#38bdf8; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#1a1433 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(248,113,113,0.14); color:var(--red); border:1px solid rgba(248,113,113,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#fbbf24); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .vault-stats { display:flex; gap:10px; flex-wrap:wrap; }
    .stat-box { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:8px 14px; font-family:'JetBrains Mono',monospace; font-size:0.8rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.76rem; font-weight:600; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input, select { width:100%; padding:9px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; }
    .btn-green { background:#059669; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:230px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.82rem; margin-top:8px; }
    th, td { text-align:left; padding:8px; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.74rem; text-transform:uppercase; }
    .tag-ok { color:var(--green); font-weight:700; }
    .tag-blk { color:var(--red); font-weight:700; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 3 • CSRF Defense</span>
        <h1>Cross-Site Request Forgery (CSRF) Attack &amp; Defense Lab</h1>
        <p class="subtitle">Test cookie-based JWT vs Bearer header JWT, <code>SameSite</code> policies, <code>Origin</code> checks, and <code>X-CSRF-Token</code> validation.</p>
      </div>
      <div class="vault-stats">
        <div class="stat-box">Balance: <strong id="balDisplay" style="color:var(--green);">$10,000</strong></div>
        <div class="stat-box">Cookie: <strong id="cookieStatus">None</strong></div>
        <div class="stat-box">Bearer: <strong id="bearerStatus">None</strong></div>
      </div>
    </header>

    <div class="grid-2">
      <!-- Auth & Bank Transfer Tester -->
      <div class="card">
        <h2><span>🏦</span> 1. Bank Transfer: Vulnerable vs Protected vs Bearer</h2>
        <p class="hint">Step 1: Log in with a Cookie (<code>auth_jwt</code>) and/or Bearer JWT. Step 2: Try legitimate and forged requests.</p>

        <div class="btn-row">
          <button class="btn-green" onclick="loginCookie('lax')">Login Cookie (SameSite=Lax)</button>
          <button class="btn-green" onclick="loginCookie('strict')">Login Cookie (Strict)</button>
          <button class="btn-blue" onclick="loginBearer()">Login Bearer Header</button>
          <button class="btn-ghost" onclick="logoutCookie()">Logout</button>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label>Recipient</label>
            <input id="recipient" value="bob_friend" />
          </div>
          <div>
            <label>Amount ($)</label>
            <input id="amount" type="number" value="500" />
          </div>
        </div>

        <div class="btn-row">
          <button class="btn-red" onclick="sendVulnerable()">⚠️ Attack Vulnerable Cookie Route</button>
          <button class="btn-amber" onclick="sendProtected(false)">❌ Protected Route (Missing X-CSRF-Token → 403)</button>
          <button class="btn-green" onclick="sendProtected(true)">✅ Protected Route (With X-CSRF-Token → 200)</button>
          <button class="btn-blue" onclick="sendBearer()">🎟️ Transfer via Authorization: Bearer</button>
          <button class="btn-ghost" onclick="resetBank()">Reset Ledger</button>
        </div>

        <div class="terminal" id="actionOut">// Action response appears here...</div>
      </div>

      <!-- Cross-Site Behavior Simulator + Audit Ledger -->
      <div class="card">
        <h2><span>🎭</span> 2. Evil-Site.com Cross-Site Matrix Simulator</h2>
        <p class="hint">See when browsers auto-attach cookies vs when <code>SameSite</code> or <code>Bearer</code> stops the attack.</p>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
          <div>
            <label>Auth Storage</label>
            <select id="matStorage">
              <option value="cookie" selected>JWT in Cookie</option>
              <option value="bearer">JWT in Bearer Header</option>
            </select>
          </div>
          <div>
            <label>SameSite Policy</label>
            <select id="matSameSite">
              <option value="strict">Strict</option>
              <option value="lax" selected>Lax</option>
              <option value="none">None (HTTPS)</option>
            </select>
          </div>
          <div>
            <label>Cross-Site Vector</label>
            <select id="matVector">
              <option value="hidden-post-form" selected>Hidden POST &lt;form&gt;</option>
              <option value="top-level-get-link">Top-Level GET &lt;a href&gt;</option>
            </select>
          </div>
        </div>
        <button class="btn-blue" onclick="simulateCrossSite()">Simulate Browser Behavior</button>
        <div class="terminal" id="simOut" style="margin-top:10px; max-height:140px;">// Matrix result appears here...</div>

        <h3 style="font-size:0.95rem; margin:14px 0 6px;">Live Bank Security Audit Ledger</h3>
        <table>
          <thead><tr><th>Time</th><th>Mode</th><th>Result</th><th>Details</th></tr></thead>
          <tbody id="ledgerBody"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    let csrfToken = '';
    let bearerToken = '';

    async function refreshAccount() {
      const r = await fetch('/api/bank/account');
      const data = await r.json();
      document.getElementById('balDisplay').textContent = '$' + data.balance.toLocaleString();
      document.getElementById('cookieStatus').textContent = data.hasAuthCookie ? ('Active (' + (data.sameSitePolicy || 'lax') + ')') : 'None';
      document.getElementById('bearerStatus').textContent = bearerToken ? 'Active (Memory)' : 'None';

      const tbody = document.getElementById('ledgerBody');
      tbody.innerHTML = '';
      data.transfers.slice(0, 6).forEach(function (t) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = t.timestamp;
        const td2 = document.createElement('td'); td2.textContent = t.mode;
        const td3 = document.createElement('td'); td3.textContent = t.status;
        td3.className = t.status === 'EXECUTED' ? 'tag-ok' : 'tag-blk';
        const td4 = document.createElement('td'); td4.textContent = t.reason || ('$' + t.amount + ' → ' + t.to);
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
        tbody.appendChild(tr);
      });
    }

    async function loginCookie(policy) {
      const r = await fetch('/api/auth/login-cookie', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sameSitePolicy: policy })
      });
      const data = await r.json();
      csrfToken = data.csrfToken || '';
      document.getElementById('actionOut').textContent = JSON.stringify(data, null, 2);
      await refreshAccount();
    }

    async function loginBearer() {
      const r = await fetch('/api/auth/login-bearer', { method: 'POST' });
      const data = await r.json();
      bearerToken = data.bearerToken || '';
      document.getElementById('actionOut').textContent = JSON.stringify(data, null, 2);
      await refreshAccount();
    }

    async function logoutCookie() {
      const r = await fetch('/api/auth/logout', { method: 'POST' });
      csrfToken = ''; bearerToken = '';
      document.getElementById('actionOut').textContent = JSON.stringify(await r.json(), null, 2);
      await refreshAccount();
    }

    async function sendVulnerable() {
      const r = await fetch('/api/bank/transfer-vulnerable', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: document.getElementById('recipient').value, amount: document.getElementById('amount').value })
      });
      document.getElementById('actionOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshAccount();
    }

    async function sendProtected(withToken) {
      const headers = { 'Content-Type': 'application/json' };
      if (withToken) headers['X-CSRF-Token'] = csrfToken;
      const r = await fetch('/api/bank/transfer-protected', {
        method: 'POST', headers,
        body: JSON.stringify({ to: document.getElementById('recipient').value, amount: document.getElementById('amount').value })
      });
      document.getElementById('actionOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshAccount();
    }

    async function sendBearer() {
      const headers = { 'Content-Type': 'application/json' };
      if (bearerToken) headers['Authorization'] = 'Bearer ' + bearerToken;
      const r = await fetch('/api/bank/transfer-bearer', {
        method: 'POST', headers,
        body: JSON.stringify({ to: document.getElementById('recipient').value, amount: document.getElementById('amount').value })
      });
      document.getElementById('actionOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshAccount();
    }

    async function simulateCrossSite() {
      const r = await fetch('/api/csrf/simulate-cross-site', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authStorage: document.getElementById('matStorage').value,
          sameSite: document.getElementById('matSameSite').value,
          vector: document.getElementById('matVector').value
        })
      });
      document.getElementById('simOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    async function resetBank() {
      await fetch('/api/bank/reset', { method: 'POST' });
      await refreshAccount();
    }

    refreshAccount();
    simulateCrossSite();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🎭 Section 3 (CSRF Studio) running at http://localhost:${PORT}\n`);
  });
}

module.exports = {
  app,
  verifyOriginMiddleware,
  verifyCsrfTokenMiddleware,
  requireAuthenticatedCookie,
  requireBearerJwt
};
