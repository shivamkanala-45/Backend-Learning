// =============================================================================
// 🟠 LEVEL 3: Signed Cookies & Tampering Detection with HMAC-SHA256
// =============================================================================
//
// 🧠 WHAT IS A SIGNED COOKIE?
// -----------------------------------------------------------------------------
// When you set a standard cookie:
//   res.cookie('role', 'user')
// The browser receives `role=user`. A malicious user can open DevTools -> Application
// -> Cookies, and simply edit the value to `role=admin`!
//
// To prevent this client-side forgery, Express provides SIGNED COOKIES:
//   1. The server computes a Cryptographic Hash (HMAC-SHA256) of the cookie value
//      using a private, server-only secret: `COOKIE_SECRET`.
//   2. The cookie value is formatted as:
//      `s:{value}.{signature}`
//      (e.g., `s:user.B48b9vP2sL9Z0w...`)
//   3. When the browser sends the cookie back:
//      - Express re-hashes the value using the secret key.
//      - If the computed signature matches -> `req.signedCookies['role'] = 'user'`
//      - If ANY character was changed -> Signature mismatch! Express marks it as
//        tampered (`req.signedCookies['role'] = false`).
//
// ⚠️ SIGNED vs ENCRYPTED:
// - SIGNED = Tamper-Evident. The client CAN still read the text in plain sight,
//   but CANNOT modify it without invalidating the signature!
// - ENCRYPTED = Secret / Scrambled. The client CANNOT read or modify it.
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 7003;

// Private server secret (NEVER expose to client!)
const COOKIE_SECRET = process.env.COOKIE_SECRET || 'secret-hmac-signing-key-9988';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Passing COOKIE_SECRET to cookieParser enables req.signedCookies!
app.use(cookieParser(COOKIE_SECRET));

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Issue a legit signed cookie
app.post('/api/cookies/issue-signed', (req, res) => {
  const { role = 'member', username = 'shiva_dev' } = req.body;

  const payload = JSON.stringify({ username, role });

  // Setting signed: true tells Express to append the HMAC signature
  res.cookie('user_identity', payload, {
    signed: true,
    httpOnly: false, // Set to false so students can view/tamper with it in DevTools or frontend!
    maxAge: 1000 * 60 * 60
  });

  res.json({
    success: true,
    message: 'Signed cookie issued!',
    rawPayload: payload,
    explanation: 'Express appended an HMAC-SHA256 signature prefixed by "s:".'
  });
});

// Verify and inspect signed cookies received from client
app.get('/api/cookies/verify-signature', (req, res) => {
  const rawCookieHeader = req.headers.cookie || '(none)';
  const signedCookies = req.signedCookies;
  const unsignedCookies = req.cookies;

  const identity = signedCookies['user_identity'];

  let status = 'valid';
  let message = '✅ Signature matches! Data is authentic and untampered.';

  if (identity === false) {
    status = 'tampered';
    message = '🚨 TAMPER DETECTED: The client modified this cookie value! Express rejected the HMAC signature.';
  } else if (!identity && unsignedCookies['user_identity']) {
    status = 'unsigned';
    message = '⚠️ Cookie present but lacks valid signature prefix (was sent as unsigned).';
  } else if (!identity) {
    status = 'missing';
    message = 'ℹ️ No user_identity cookie received.';
  }

  res.json({
    status,
    message,
    parsedSignedCookie: identity,
    rawCookieHeader,
    allSignedCookies: signedCookies,
    allUnsignedCookies: unsignedCookies
  });
});

// Clear the cookie
app.post('/api/cookies/clear', (req, res) => {
  res.clearCookie('user_identity');
  res.json({ success: true, message: 'Identity cookie cleared!' });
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
  <title>Level 3: Signed Cookies & HMAC Tampering Defense</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0b0f19;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #f59e0b;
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
    .container { max-width: 1050px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--card-border); padding-bottom: 1.5rem; }
    .badge {
      display: inline-block;
      padding: 0.35rem 0.85rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background: rgba(245, 158, 11, 0.15);
      color: var(--accent);
      border: 1px solid rgba(245, 158, 11, 0.3);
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
    .card h2 { font-size: 1.2rem; margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem; }

    .form-group { margin-bottom: 1rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.4rem; }
    select, input[type="text"] {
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
    .btn-amber { background: #d97706; color: white; }
    .btn-amber:hover { background: #b45309; }
    .btn-red { background: #dc2626; color: white; }
    .btn-red:hover { background: #b91c1c; }

    .tamper-box {
      background: rgba(239, 68, 68, 0.05);
      border: 1px dashed rgba(239, 68, 68, 0.3);
      border-radius: 10px;
      padding: 1rem;
      margin-top: 1rem;
    }

    .status-banner {
      padding: 1rem 1.25rem;
      border-radius: 10px;
      margin-bottom: 1.5rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.95rem;
      font-weight: 600;
    }
    .status-valid { background: rgba(52, 211, 153, 0.1); border: 1px solid rgba(52, 211, 153, 0.3); color: var(--accent-green); }
    .status-tampered { background: rgba(248, 113, 113, 0.1); border: 1px solid rgba(248, 113, 113, 0.3); color: var(--accent-red); }
    .status-missing { background: rgba(156, 163, 175, 0.1); border: 1px solid rgba(156, 163, 175, 0.3); color: var(--text-muted); }

    .code-display {
      background: var(--code-bg);
      border-radius: 8px;
      padding: 1rem;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      color: #94a3b8;
      white-space: pre-wrap;
      word-break: break-all;
      border: 1px solid var(--card-border);
      max-height: 250px;
      overflow-y: auto;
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
      <span class="badge">Level 3 of 5 • Data Integrity</span>
      <h1>Signed Cookies & Tampering Detection</h1>
      <p class="subtitle">Experience how HMAC-SHA256 signatures detect client-side cookie forgery instantly.</p>
    </header>

    <div class="grid-2">
      <!-- Issue Signed Cookie -->
      <div class="card">
        <h2>1. Issue Legitimate Signed Cookie</h2>
        <div class="form-group">
          <label>Username:</label>
          <input type="text" id="usernameInput" value="alex_coder">
        </div>
        <div class="form-group">
          <label>Assigned Role:</label>
          <select id="roleInput">
            <option value="member">member (Standard Access)</option>
            <option value="editor">editor (Content Access)</option>
            <option value="admin">admin (Full Root Privileges)</option>
          </select>
        </div>
        <button class="btn btn-amber" onclick="issueCookie()">Sign & Issue Cookie</button>

        <div style="margin-top: 1rem;">
          <button class="btn" style="background: transparent; border: 1px solid var(--card-border); color: var(--text-muted);" onclick="clearCookie()">Clear Cookie</button>
        </div>
      </div>

      <!-- Tampering Simulator -->
      <div class="card">
        <h2>2. Hacker Tampering Simulator</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">
          An attacker tries to edit their cookie in DevTools to elevate their role without knowing the server secret.
        </p>
        
        <div class="form-group">
          <label>Raw In-Browser Cookie Value (document.cookie):</label>
          <input type="text" id="tamperInput" placeholder="No cookie found">
        </div>
        <button class="btn btn-red" onclick="applyTamperedCookie()">🚨 Save Tampered Cookie to Browser</button>

        <div class="tamper-box">
          <div style="font-size: 0.8rem; font-weight: 700; color: var(--accent-red); margin-bottom: 0.3rem;">💡 Try This Attack:</div>
          <div style="font-size: 0.8rem; color: #cbd5e1; line-height: 1.4;">
            Find <code>"role":"member"</code> in the input above and change it to <code>"role":"admin"</code>, then click the Red Tamper button!
          </div>
        </div>
      </div>
    </div>

    <!-- Server Verification Status -->
    <div class="card">
      <h2>3. Server-Side HMAC Verification (Express req.signedCookies)</h2>
      <div id="statusBanner" class="status-banner status-missing">
        Checking verification status...
      </div>

      <div class="form-group">
        <label>Server Response Inspection:</label>
        <div class="code-display" id="verificationOutput">Awaiting check...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">Senior Backend Interview Question</span>
      <div class="interview-q">"What is the difference between a Signed Cookie and an Encrypted Cookie?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>Signed Cookie (HMAC):</strong> Provides <em>INTEGRITY</em> and <em>AUTHENTICITY</em>. The data is still visible in plain text (or plain JSON) to the client, but it cannot be modified without invalidating the cryptographic signature. Ideal for lightweight role tags or user IDs where secrecy is not required, but tampering must be blocked.</li>
          <li><strong>Encrypted Cookie (e.g., AES-256-GCM):</strong> Provides <em>CONFIDENTIALITY</em> in addition to integrity. The raw data is scrambled into ciphertext, meaning neither the client nor any snooper can read or modify the underlying information.</li>
          <li><strong>Express Gotcha:</strong> <code>cookieParser(secret)</code> only <em>signs</em> cookies. If an attacker tampers with the value, Express sets <code>req.signedCookies[name] = false</code>.</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    async function checkVerification() {
      const res = await fetch('/api/cookies/verify-signature');
      const data = await res.json();

      const banner = document.getElementById('statusBanner');
      banner.className = 'status-banner';

      if (data.status === 'valid') {
        banner.classList.add('status-valid');
      } else if (data.status === 'tampered') {
        banner.classList.add('status-tampered');
      } else {
        banner.classList.add('status-missing');
      }
      banner.textContent = data.message;

      document.getElementById('verificationOutput').textContent = JSON.stringify(data, null, 2);

      // Read browser raw cookie for tampering input
      const match = document.cookie.match(/user_identity=([^;]+)/);
      if (match) {
        document.getElementById('tamperInput').value = decodeURIComponent(match[1]);
      } else {
        document.getElementById('tamperInput').value = '';
      }
    }

    async function issueCookie() {
      const username = document.getElementById('usernameInput').value;
      const role = document.getElementById('roleInput').value;

      await fetch('/api/cookies/issue-signed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, role })
      });

      await checkVerification();
    }

    async function applyTamperedCookie() {
      const val = document.getElementById('tamperInput').value;
      // Overwrite cookie in browser jar
      document.cookie = 'user_identity=' + encodeURIComponent(val) + '; path=/; max-age=3600';
      await checkVerification();
    }

    async function clearCookie() {
      await fetch('/api/cookies/clear', { method: 'POST' });
      await checkVerification();
    }

    // Initial check
    checkVerification();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🍪 LEVEL 3: Signed Cookies & Tampering Detection`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
