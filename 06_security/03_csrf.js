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

// Trusted origins allowed to perform state-changing requests
const TRUSTED_ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);

// Server-side store mapping session/user to expected CSRF token & bank balance
const csrfTokenStore = new Map();
const bankAccount = { owner: 'alice', balance: 10000, transfers: [] };

// -----------------------------------------------------------------------------
// 1. Express Security Middlewares: Origin Check + CSRF Token Verification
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

// Defense B: Validate Origin or Referer on mutating methods (POST, PUT, PATCH, DELETE)
function verifyOriginMiddleware(req, res, next) {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (originHeader) {
    if (!TRUSTED_ORIGINS.has(originHeader)) {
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

  // Note: If neither Origin nor Referer is present on a browser mutation, reject strictly
  return res.status(403).json({
    success: false,
    error: 'CSRF Blocked: Missing Origin/Referer header on state-changing request.'
  });
}

// Defense C: Verify X-CSRF-Token header matches the server-issued token
function verifyCsrfTokenMiddleware(req, res, next) {
  const submittedToken = req.headers['x-csrf-token'] || req.body?._csrf;
  const expectedToken = csrfTokenStore.get(req.user.sessionJti);

  if (!submittedToken || !expectedToken) {
    return res.status(403).json({
      success: false,
      defense: 'CSRF Token Validation',
      error: 'CSRF Blocked: Missing X-CSRF-Token header.'
    });
  }

  // Constant-time comparison prevents timing leaks
  const bufA = Buffer.from(String(submittedToken));
  const bufB = Buffer.from(String(expectedToken));
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return res.status(403).json({
      success: false,
      defense: 'CSRF Token Validation',
      error: 'CSRF Blocked: Invalid CSRF token!'
    });
  }

  next();
}

// -----------------------------------------------------------------------------
// 2. Auth & Bank Transfer Routes (Vulnerable vs Protected Comparison)
// -----------------------------------------------------------------------------

// Login: Sets JWT in an HttpOnly cookie + issues a fresh CSRF token
app.post('/api/auth/login-cookie', (req, res) => {
  const { sameSitePolicy = 'lax' } = req.body;
  const sessionJti = crypto.randomBytes(16).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');

  csrfTokenStore.set(sessionJti, csrfToken);

  const jwtCookie = jwt.sign({ username: 'alice', sessionJti }, JWT_SECRET, { expiresIn: '1h' });

  const cookieOptions = {
    httpOnly: true,
    sameSite: sameSitePolicy, // 'strict', 'lax', or 'none'
    maxAge: 3600000
  };
  if (sameSitePolicy === 'none') {
    cookieOptions.secure = true;
  }

  res.cookie('auth_jwt', jwtCookie, cookieOptions);

  res.json({
    success: true,
    message: `Logged in! JWT stored in HttpOnly cookie (SameSite=${sameSitePolicy}).`,
    csrfToken, // Client keeps this in memory / JS to send in X-CSRF-Token header
    warning: 'Notice: Storing JWT inside a cookie STILL requires CSRF defense!'
  });
});

// ❌ Vulnerable Endpoint: Checks cookie only (no CSRF token, no Origin check)
app.post('/api/bank/transfer-vulnerable', requireAuthenticatedCookie, (req, res) => {
  const amount = Number(req.body.amount) || 500;
  const to = String(req.body.to || 'attacker');
  bankAccount.balance -= amount;
  bankAccount.transfers.push({ mode: 'VULNERABLE', to, amount });

  res.json({
    success: true,
    warning: 'Transfer succeeded with cookie alone! A cross-site form could trigger this.',
    account: bankAccount
  });
});

// ✅ Protected Endpoint: Cookie Auth + Origin Validation + CSRF Token Check
app.post(
  '/api/bank/transfer-protected',
  requireAuthenticatedCookie,
  verifyOriginMiddleware,
  verifyCsrfTokenMiddleware,
  (req, res) => {
    const amount = Number(req.body.amount) || 500;
    const to = String(req.body.to || 'friend');
    bankAccount.balance -= amount;
    bankAccount.transfers.push({ mode: 'PROTECTED', to, amount });

    res.json({
      success: true,
      message: 'Transfer succeeded ONLY because cookie + Origin + X-CSRF-Token all matched!',
      account: bankAccount
    });
  }
);

app.post('/api/bank/reset', (req, res) => {
  bankAccount.balance = 10000;
  bankAccount.transfers = [];
  res.json({ success: true, account: bankAccount });
});

// -----------------------------------------------------------------------------
// 3. Interactive CSRF Simulation UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Section 3: CSRF Defense Lab</title>
  <style>
    body { font-family: system-ui, sans-serif; background:#090d16; color:#f3f4f6; padding:28px; max-width:960px; margin:0 auto; line-height:1.6; }
    .card { background:#111827; border:1px solid #1f2937; border-radius:12px; padding:18px; margin-bottom:18px; }
    button { padding:9px 14px; border:none; border-radius:6px; background:#059669; color:#fff; font-weight:600; cursor:pointer; margin:4px 6px 8px 0; }
    .danger { background:#dc2626; }
    .muted { background:#374151; }
    pre { background:#050811; border:1px solid #1f2937; padding:12px; border-radius:8px; overflow:auto; color:#93c5fd; font-size:0.84rem; }
  </style>
</head>
<body>
  <h1>Section 3: CSRF (Cross-Site Request Forgery) Lab</h1>
  <div class="card">
    <button onclick="loginCookie('lax')">1. Login (JWT in Cookie, SameSite=Lax)</button>
    <button class="danger" onclick="callProtected(false)">2a. Attack Protected Route (No CSRF Token)</button>
    <button onclick="callProtected(true)">2b. Legit Protected Route (With X-CSRF-Token)</button>
    <button class="danger" onclick="callVulnerable()">3. Vulnerable Route (Cookie Only)</button>
    <button class="muted" onclick="resetBank()">Reset Balance</button>
    <pre id="out">// Click "1. Login" first to receive auth_jwt cookie + CSRF token...</pre>
  </div>
  <script>
    let savedCsrfToken = '';
    async function loginCookie(policy) {
      const r = await fetch('/api/auth/login-cookie', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sameSitePolicy: policy })
      });
      const data = await r.json();
      savedCsrfToken = data.csrfToken || '';
      document.getElementById('out').textContent = JSON.stringify(data, null, 2);
    }
    async function callProtected(includeCsrf) {
      const headers = { 'Content-Type': 'application/json' };
      if (includeCsrf) headers['X-CSRF-Token'] = savedCsrfToken;
      const r = await fetch('/api/bank/transfer-protected', {
        method: 'POST', headers, body: JSON.stringify({ to: 'bob', amount: 500 })
      });
      document.getElementById('out').textContent = JSON.stringify({ status: r.status, body: await r.json() }, null, 2);
    }
    async function callVulnerable() {
      const r = await fetch('/api/bank/transfer-vulnerable', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: 'evil_acct', amount: 500 })
      });
      document.getElementById('out').textContent = JSON.stringify({ status: r.status, body: await r.json() }, null, 2);
    }
    async function resetBank() {
      const r = await fetch('/api/bank/reset', { method: 'POST' });
      document.getElementById('out').textContent = JSON.stringify(await r.json(), null, 2);
    }
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🎭 Section 3 (CSRF) running at http://localhost:${PORT}\n`);
  });
}

module.exports = {
  app,
  verifyOriginMiddleware,
  verifyCsrfTokenMiddleware,
  requireAuthenticatedCookie
};
