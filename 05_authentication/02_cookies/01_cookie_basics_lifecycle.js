// =============================================================================
// 🟢 LEVEL 1: Cookie Basics, Lifecycle & The Visitor Badge Model
// =============================================================================
//
// 🧠 WHAT IS A COOKIE?
// -----------------------------------------------------------------------------
// HTTP is a STATELESS protocol. That means request #2 has NO idea who sent
// request #1! Every HTTP request is an isolated, anonymous event.
//
// Cookies solve this by acting like a "Visitor Badge" pinned to the client's chest:
//   1. The SERVER issues a badge:
//      Sends `Set-Cookie: userName=shiva` in the HTTP response headers.
//   2. The BROWSER saves the badge in its local cookie jar for that domain.
//   3. On EVERY future request to that domain, the browser AUTOMATICALLY includes:
//      `Cookie: userName=shiva` in the HTTP request headers!
//
// ⏱️ COOKIE LIFECYCLE: SESSION COOKIE vs PERSISTENT COOKIE
// -----------------------------------------------------------------------------
// - SESSION COOKIE (No maxAge or expires set):
//   Stored in temporary browser RAM. Destroyed the moment the browser window is closed.
// - PERSISTENT COOKIE (maxAge set in milliseconds):
//   Stored on the user's hard drive. Survives browser restarts until the expiration timer runs out!
//
// 🛠️ HOW EXPRESS HANDLES COOKIES:
// - `cookie-parser`: Middleware that reads `req.headers.cookie` and parses it into `req.cookies`.
// - `res.cookie('name', 'val', options)`: Sends `Set-Cookie` header.
// - `res.clearCookie('name')`: Sends `Set-Cookie` with expiration date in the past (1970).
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 7001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()); // Enables req.cookies

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Inspect all cookies sent by browser
app.get('/api/cookies/list', (req, res) => {
  res.json({
    totalCookies: Object.keys(req.cookies).length,
    cookies: req.cookies
  });
});

// Set a Session Cookie (dies on browser close)
app.post('/api/cookies/set-session', (req, res) => {
  const { badgeName = 'guest_visitor' } = req.body;

  // No maxAge = Session Cookie!
  res.cookie('session_badge', badgeName);

  res.json({
    success: true,
    message: `Set session cookie 'session_badge=${badgeName}'! (Will be deleted when browser closes).`
  });
});

// Set a Persistent Cookie (survives browser close for specified duration)
app.post('/api/cookies/set-persistent', (req, res) => {
  const { username = 'shiva_coder', seconds = 60 } = req.body;

  // maxAge in milliseconds
  res.cookie('persistent_user', username, {
    maxAge: Number(seconds) * 1000
  });

  res.json({
    success: true,
    message: `Set persistent cookie 'persistent_user=${username}' for ${seconds} seconds!`
  });
});

// Clear a Cookie
app.post('/api/cookies/clear', (req, res) => {
  const { cookieName } = req.body;

  if (!cookieName) {
    return res.status(400).json({ error: 'cookieName required' });
  }

  res.clearCookie(cookieName);
  res.json({
    success: true,
    message: `Cleared cookie '${cookieName}' from browser cookie jar!`
  });
});

// -----------------------------------------------------------------------------
// 2. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 1: HTTP Cookie Basics & Lifecycle</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #10b981;
      --primary-hover: #059669;
      --accent: #38bdf8;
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
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #34d399, #38bdf8);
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
    button.danger { background: var(--rose); color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .cookie-list-box {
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
    <span class="badge">Level 1: Core Fundamentals</span>
    <h1>HTTP Cookie Basics & Lifecycle</h1>
    <p class="lead">Understand how the <code>Set-Cookie</code> header turns stateless HTTP into stateful sessions, and compare Session vs Persistent cookies.</p>

    <div class="grid">
      <!-- 1. Set Cookies -->
      <div class="card">
        <h2><span>🍪</span> 1. Cookie Creation Lab</h2>
        <div class="form-group">
          <label>Badge Name (Session Cookie - Dies on browser close)</label>
          <input type="text" id="sessionName" value="VIP_Guest_Pass">
        </div>
        <button class="primary" style="margin-bottom: 14px;" onclick="setSessionCookie()">Issue Session Cookie</button>

        <div class="form-group">
          <label>Username (Persistent Cookie - Survives browser close)</label>
          <input type="text" id="persistUser" value="shiva_dev">
        </div>
        <div class="form-group">
          <label>Lifespan in Seconds</label>
          <input type="number" id="persistSec" value="60">
        </div>
        <button class="secondary" style="background: #0284c7; color: white;" onclick="setPersistentCookie()">Issue Persistent Cookie</button>
      </div>

      <!-- 2. Inspect Cookie Jar -->
      <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h2><span>🔍</span> 2. Browser Cookie Jar (What Server Sees)</h2>
        </div>
        <div style="display: flex; gap: 8px;">
          <button class="secondary" onclick="fetchCookies()">🔄 Refresh Cookie Jar</button>
          <button class="danger" onclick="clearCookies()">🗑️ Clear All Cookies</button>
        </div>
        <div class="cookie-list-box" id="cookieOutput">// Click "Refresh Cookie Jar" to inspect active cookies...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Cookie Lifecycle & HTTP Flow:</h3>
      <p><strong>Question:</strong> "How do cookies work over HTTP and what is the difference between a session cookie and a persistent cookie?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Because HTTP is stateless, the server sends a <code>Set-Cookie: name=value</code> header in its response. The browser stores it and automatically attaches <code>Cookie: name=value</code> to every subsequent request to that domain. A <strong>Session Cookie</strong> has no <code>maxAge</code> or <code>Expires</code> attribute; it is stored only in browser RAM and destroyed when the browser closes. A <strong>Persistent Cookie</strong> has a defined <code>maxAge</code> or <code>Expires</code> timestamp, is written to the client's disk, and survives browser restarts until it expires."
      </p>
    </div>
  </div>

  <script>
    async function fetchCookies() {
      const res = await fetch('/api/cookies/list');
      const data = await res.json();
      document.getElementById('cookieOutput').innerText = JSON.stringify(data, null, 2);
    }

    async function setSessionCookie() {
      const badgeName = document.getElementById('sessionName').value;
      await fetch('/api/cookies/set-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ badgeName })
      });
      fetchCookies();
    }

    async function setPersistentCookie() {
      const username = document.getElementById('persistUser').value;
      const seconds = document.getElementById('persistSec').value;
      await fetch('/api/cookies/set-persistent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, seconds })
      });
      fetchCookies();
    }

    async function clearCookies() {
      await fetch('/api/cookies/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookieName: 'session_badge' })
      });
      await fetch('/api/cookies/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookieName: 'persistent_user' })
      });
      fetchCookies();
    }

    fetchCookies();
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 3. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟢 LEVEL 1: HTTP Cookie Basics & Lifecycle Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test Session vs Persistent cookies`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
