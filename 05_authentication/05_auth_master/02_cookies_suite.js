// =============================================================================
// 👑 AUTH MASTER - PILLAR 2: HTTP Cookies & Security Suite
// =============================================================================
//
// 🧠 ARCHITECTURAL FOCUS:
// -----------------------------------------------------------------------------
// The HTTP Cookie is the primary transport mechanism for stateful web apps.
// This master suite demonstrates:
//   1. Client-accessible vs HttpOnly cookie dispatching.
//   2. Cryptographic cookie signing using HMAC-SHA256 (`cookie-parser(secret)`).
//   3. Inspection of incoming request headers (`req.headers.cookie`).
//   4. Clean lifecycle management and safe token expiration.
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 8002;

const COOKIE_SECRET = process.env.COOKIE_SECRET || 'master-suite-cookie-secret-key-1010';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(COOKIE_SECRET));

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Set Cookie with configurable attributes
app.post('/api/cookie/dispatch', (req, res) => {
  const { name = 'sec_token', value = 'auth_payload_123', isHttpOnly = true, isSigned = true, sameSite = 'strict' } = req.body;

  res.cookie(name, value, {
    httpOnly: Boolean(isHttpOnly),
    signed: Boolean(isSigned),
    sameSite: sameSite,
    maxAge: 3600000 // 1 hour
  });

  res.json({
    success: true,
    message: `Dispatched cookie '${name}'`,
    configuration: {
      name,
      value,
      httpOnly: isHttpOnly,
      signed: isSigned,
      sameSite
    }
  });
});

// Full Cookie Jar Inspector
app.get('/api/cookie/inspect', (req, res) => {
  res.json({
    rawHeader: req.headers.cookie || '(none)',
    unsignedCookies: req.cookies,
    signedCookies: req.signedCookies
  });
});

// Clear all cookies
app.post('/api/cookie/clear', (req, res) => {
  // Clear common cookies
  const cookiesToClear = ['sec_token', 'ui_theme', 'user_identity', 'bank_session'];
  cookiesToClear.forEach(name => res.clearCookie(name));

  res.json({ success: true, message: 'All suite cookies cleared from browser jar.' });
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
  <title>Auth Master Suite • Pillar 2: Cookies & Security</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #f59e0b;
      --accent-green: #34d399;
      --accent-red: #f87171;
      --accent-cyan: #38bdf8;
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
    .card h2 { font-size: 1.2rem; margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; }

    .form-group { margin-bottom: 1rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.4rem; }
    input[type="text"], select {
      width: 100%;
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      color: var(--text);
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
    }
    .checkbox-group {
      display: flex;
      gap: 1.5rem;
      margin: 1rem 0;
      font-size: 0.85rem;
    }
    .checkbox-item { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; }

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
      <span class="badge">Master Suite • Pillar 2 of 5</span>
      <h1>HTTP Cookies & Security Flags Suite</h1>
      <p class="subtitle">Dispatch and analyze unsigned, signed, HttpOnly, and SameSite cookie packets live.</p>
    </header>

    <div class="grid-2">
      <!-- Cookie Dispatcher -->
      <div class="card">
        <h2>🍪 Dispatch Test Cookie</h2>
        <div class="form-group">
          <label>Cookie Key Name:</label>
          <input type="text" id="cookieName" value="sec_token">
        </div>
        <div class="form-group">
          <label>Cookie String Value:</label>
          <input type="text" id="cookieValue" value="user_session_payload_789">
        </div>
        <div class="form-group">
          <label>SameSite Policy:</label>
          <select id="sameSiteSelect">
            <option value="lax">Lax (Default)</option>
            <option value="strict" selected>Strict (Maximum Protection)</option>
            <option value="none">None (Third-Party Context)</option>
          </select>
        </div>

        <div class="checkbox-group">
          <label class="checkbox-item">
            <input type="checkbox" id="httpOnlyCheck" checked>
            <span>httpOnly: true</span>
          </label>
          <label class="checkbox-item">
            <input type="checkbox" id="signedCheck" checked>
            <span>signed: true (HMAC)</span>
          </label>
        </div>

        <button class="btn btn-amber" onclick="dispatchCookie()">🚀 Dispatch Cookie</button>
      </div>

      <!-- Live Inspector -->
      <div class="card">
        <h2>
          <span>🔍 Server Cookie Jar Inspector</span>
          <button class="btn btn-outline" style="width: auto; padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="clearCookies()">Clear</button>
        </h2>
        <div class="log-box" id="inspectOutput">Click "Dispatch Cookie" to inspect jar...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">Senior Full-Stack Interview Question</span>
      <div class="interview-q">"When should an API use Authorization: Bearer vs an HttpOnly Cookie?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>HttpOnly Cookies:</strong> Best for standard <em>browser-to-backend web applications</em>. The browser manages storage and attaches cookies automatically. Coupled with <code>httpOnly: true</code> and <code>SameSite=Lax</code>, it provides the highest resistance against both XSS and CSRF with zero frontend JavaScript token management.</li>
          <li><strong>Authorization: Bearer Header:</strong> Best for <em>mobile applications (iOS/Android), CLI tools, public APIs, and microservices</em>. Native apps and external developers don't have built-in cookie jars and prefer explicit HTTP headers.</li>
          <li><strong>Modern Hybrid:</strong> Modern SPAs often combine both: Access Token in memory (for Bearer headers) + Refresh Token in an HttpOnly cookie!</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    async function inspectJar() {
      const res = await fetch('/api/cookie/inspect');
      const data = await res.json();
      document.getElementById('inspectOutput').textContent = JSON.stringify(data, null, 2);
    }

    async function dispatchCookie() {
      const name = document.getElementById('cookieName').value;
      const value = document.getElementById('cookieValue').value;
      const sameSite = document.getElementById('sameSiteSelect').value;
      const isHttpOnly = document.getElementById('httpOnlyCheck').checked;
      const isSigned = document.getElementById('signedCheck').checked;

      await fetch('/api/cookie/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, value, sameSite, isHttpOnly, isSigned })
      });

      await inspectJar();
    }

    async function clearCookies() {
      await fetch('/api/cookie/clear', { method: 'POST' });
      await inspectJar();
    }

    // Initial inspection
    inspectJar();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`👑 AUTH MASTER - PILLAR 2: Cookies & Security Suite`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
