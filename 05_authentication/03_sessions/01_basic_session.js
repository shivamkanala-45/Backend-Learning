// =============================================================================
// 🟢 STEP 1: Basic Session & Visit Counter (The Core Concept)
// =============================================================================
//
// 🧠 WHAT IS A SESSION?
// -----------------------------------------------------------------------------
// Think of a Session like a "Coat Check" at a fancy event:
//   1. You hand your heavy coat and bag to the attendant (Your user data).
//   2. The attendant stores your coat safely in the back room (Server RAM / Database).
//   3. In return, the attendant gives you a tiny plastic token (Session ID, e.g., "s_123").
//   4. You don't have to carry your heavy coat around all night!
//   5. Whenever you need your coat, you just show that tiny token.
//
// ⚖️ WHY NOT JUST USE COOKIES? (Cookie vs Session)
// -----------------------------------------------------------------------------
// | Feature        | Cookie (Client-Side)          | Session (Server-Side)        |
// |----------------|-------------------------------|------------------------------|
// | Where stored?  | In browser's hard drive/RAM   | On the Server (RAM or DB)    |
// | Storage limit  | ~4 KB total                   | Unlimited (Server storage)   |
// | Security       | Client can read & tamper      | Secure! Client only holds ID |
// | Revocation     | Server cannot easily invalidate| Server can delete in 1 click |
//
// ⚙️ HOW EXPRESS-SESSION WORKS UNDER THE HOOD:
// -----------------------------------------------------------------------------
// 1. A client visits your website.
// 2. `express-session` checks if the request has a session cookie (`connect.sid`).
// 3. If NO: It generates a cryptographically random Session ID (e.g., `abc123xyz`),
//    signs it using your `SESSION_SECRET`, and sends it to the browser as a cookie.
// 4. If YES: It reads the cookie, verifies the signature, and loads the corresponding
//    session data from server memory onto `req.session`.
// 5. You can attach any data to `req.session`, like:
//    `req.session.views = (req.session.views || 0) + 1;`
// 6. When the response finishes, Express automatically saves `req.session` back to the store!
// =============================================================================

const express = require('express');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Session Configuration
// -----------------------------------------------------------------------------
// In step 1, we use the simplest, clearest configuration possible so you can
// easily understand and explain every single line.
app.use(session({
  // Name of the cookie sent to the browser
  name: 'session_demo_id',

  // Secret used to cryptographically sign the session ID so users can't tamper with it
  secret: 'my-super-simple-secret-key-12345',

  // Do NOT save the session back to the store if it wasn't modified during the request
  resave: false,

  // Do NOT create a session cookie until something is actually stored in req.session
  saveUninitialized: false,

  // Cookie settings
  cookie: {
    // JavaScript in the browser CANNOT read this cookie (prevents XSS attacks)
    httpOnly: true,

    // Set to true only in production with HTTPS
    secure: false,

    // Cookie expires after 10 minutes (in milliseconds)
    maxAge: 1000 * 60 * 10
  }
}));

// -----------------------------------------------------------------------------
// 2. API Routes
// -----------------------------------------------------------------------------

/**
 * Route: Inspect the current session & increment the visit counter
 * Every time you visit or refresh, req.session.visitCount goes up!
 */
app.get('/api/session/visit', (req, res) => {
  // Check if visitCount exists; if not, start at 1, otherwise increment
  req.session.visitCount = (req.session.visitCount || 0) + 1;

  // Let's also save the timestamp of their first and latest visit
  if (!req.session.firstVisit) {
    req.session.firstVisit = new Date().toLocaleTimeString();
  }
  req.session.lastVisit = new Date().toLocaleTimeString();

  res.json({
    success: true,
    message: `You have visited this page ${req.session.visitCount} times!`,
    sessionData: {
      sessionId: req.sessionID, // The unique token identifying this user
      visitCount: req.session.visitCount,
      firstVisit: req.session.firstVisit,
      lastVisit: req.session.lastVisit,
      cookieMaxAgeRemaining: Math.round(req.session.cookie.maxAge / 1000) + ' seconds'
    }
  });
});

/**
 * Route: Store custom data into the session (e.g., Theme preference, User nickname)
 */
app.post('/api/session/set-custom', (req, res) => {
  const { nickname, favoriteColor } = req.body;

  if (!nickname) {
    return res.status(400).json({ success: false, error: 'Nickname is required' });
  }

  // Storing custom data directly onto the server-side session object
  req.session.nickname = nickname;
  req.session.favoriteColor = favoriteColor || '#6366f1';

  res.json({
    success: true,
    message: `Saved custom data to server session for Session ID: ${req.sessionID}`,
    session: {
      nickname: req.session.nickname,
      favoriteColor: req.session.favoriteColor
    }
  });
});

/**
 * Route: Get current raw session contents
 */
app.get('/api/session/raw', (req, res) => {
  res.json({
    hasActiveSession: !!req.sessionID,
    sessionId: req.sessionID,
    sessionContents: req.session
  });
});

/**
 * Route: Reset / Destroy the current session
 * This removes the session from the server's memory and clears the browser cookie!
 */
app.post('/api/session/reset', (req, res) => {
  const oldSessionId = req.sessionID;

  // 1. Delete session from server memory
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, error: 'Could not reset session' });
    }

    // 2. Clear cookie from client's browser
    res.clearCookie('session_demo_id');

    res.json({
      success: true,
      message: 'Session successfully deleted from server and cookie cleared from browser!',
      destroyedSessionId: oldSessionId
    });
  });
});

// -----------------------------------------------------------------------------
// 3. Frontend Interactive UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 1: Basic Session & Visit Counter</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #6366f1;
      --primary-hover: #4f46e5;
      --accent: #06b6d4;
      --emerald: #10b981;
      --rose: #ef4444;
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
    .container { max-width: 1000px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(99, 102, 241, 0.15);
      color: #818cf8;
      border: 1px solid rgba(99, 102, 241, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #818cf8, #06b6d4);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 28px; }

    .concept-box {
      background: #1e1b4b33;
      border: 1px solid #4338ca55;
      border-left: 4px solid var(--primary);
      border-radius: 12px;
      padding: 18px 22px;
      margin-bottom: 28px;
    }
    .concept-box h3 { font-size: 1.1rem; color: #a5b4fc; margin-bottom: 6px; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
      gap: 20px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
      display: flex;
      flex-direction: column;
    }
    .card h2 {
      font-size: 1.15rem;
      font-weight: 700;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .counter-display {
      text-align: center;
      padding: 24px;
      background: rgba(0, 0, 0, 0.35);
      border-radius: 12px;
      border: 1px dashed var(--border);
      margin-bottom: 18px;
    }
    .counter-number {
      font-size: 3.5rem;
      font-weight: 800;
      color: var(--accent);
      line-height: 1;
      margin-bottom: 6px;
      font-family: 'JetBrains Mono', monospace;
    }
    .counter-label { font-size: 0.85rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }

    .form-group { margin-bottom: 14px; }
    label { display: block; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); margin-bottom: 6px; }
    input {
      width: 100%;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #090d16;
      color: var(--text);
      font-size: 0.95rem;
      outline: none;
      transition: all 0.2s;
    }
    input:focus { border-color: var(--primary); box-shadow: 0 0 0 2px rgba(99,102,241,0.2); }

    .btn-row { display: flex; gap: 10px; margin-top: auto; }
    button {
      flex: 1;
      padding: 11px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
    }
    button.primary { background: var(--primary); color: white; }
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
      font-size: 0.8rem;
      color: #38bdf8;
      max-height: 220px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
      margin-top: 14px;
    }

    .key-value-list { list-style: none; margin-top: 10px; }
    .key-value-list li {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #1f2937;
      font-size: 0.88rem;
    }
    .key-value-list li span.val { font-family: 'JetBrains Mono', monospace; color: var(--emerald); }

    .interview-card {
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 20px;
      margin-top: 24px;
    }
    .interview-card h3 { color: #facc15; font-size: 1.1rem; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
    .interview-card p { font-size: 0.92rem; color: #cbd5e1; margin-bottom: 8px; }
  </style>
</head>
<body>
  <div class="container">
    <span class="badge">Level 1: Fundamentals</span>
    <h1>Basic Session & Visit Counter</h1>
    <p class="lead">Understand how <code>express-session</code> stores server-side state and hands the client a tiny Session ID cookie.</p>

    <!-- Mental Model Concept Box -->
    <div class="concept-box">
      <h3>🧥 The Coat Check Analogy:</h3>
      <p style="font-size: 0.92rem; color: #c7d2fe;">
        When you make a request, the server stores your state (views, preferences) in its own memory.
        It hands your browser a tiny claim ticket cookie (<code>session_demo_id</code>). On every future request, your browser automatically sends this ticket so the server can look up your coat!
      </p>
    </div>

    <div class="grid">
      <!-- Card 1: Visit Counter -->
      <div class="card">
        <h2><span>🔄</span> Visit Counter (req.session)</h2>
        <div class="counter-display">
          <div class="counter-number" id="visitCount">0</div>
          <div class="counter-label">Session Page Visits</div>
        </div>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Each click sends an HTTP request. Express looks up the Session ID, reads <code>req.session.visitCount</code>, and increments it.
        </p>
        <div class="btn-row">
          <button class="primary" onclick="incrementVisit()">🚀 Visit Page / Increment</button>
          <button class="danger" onclick="resetSession()">🗑️ Reset Session</button>
        </div>
      </div>

      <!-- Card 2: Custom Session State -->
      <div class="card">
        <h2><span>🎨</span> Attach Custom Data</h2>
        <div class="form-group">
          <label>Your Nickname</label>
          <input type="text" id="nicknameInput" placeholder="e.g. Shiva, Alice">
        </div>
        <div class="form-group">
          <label>Favorite Color</label>
          <input type="color" id="colorInput" value="#6366f1" style="height: 42px; padding: 4px; cursor: pointer;">
        </div>
        <div class="btn-row">
          <button class="secondary" style="background: var(--primary);" onclick="saveCustomData()">💾 Save to Session</button>
        </div>
        <div id="customSavedInfo" style="margin-top: 12px; font-size: 0.85rem; color: var(--emerald);"></div>
      </div>
    </div>

    <!-- Live Session Inspector -->
    <div class="card" style="margin-bottom: 24px;">
      <h2><span>🔍</span> Live Session Inspector (What the Server Sees)</h2>
      <ul class="key-value-list">
        <li><span>Active Session ID:</span> <span class="val" id="dispSessionId">None</span></li>
        <li><span>First Visit Time:</span> <span class="val" id="dispFirstVisit">None</span></li>
        <li><span>Latest Visit Time:</span> <span class="val" id="dispLastVisit">None</span></li>
        <li><span>Cookie Remaining TTL:</span> <span class="val" id="dispTTL">None</span></li>
      </ul>
      <div class="terminal-box" id="rawSessionJson">// Click "Visit Page" to initialize session...</div>
    </div>

    <!-- How to Explain in an Interview -->
    <div class="interview-card">
      <h3><span>🎤</span> How to explain this in an Interview:</h3>
      <p><strong>Question:</strong> "What is a session and how is it different from a cookie?"</p>
      <p><strong>Your Answer:</strong> "A cookie is client-side storage limited to 4KB that is sent with every HTTP request. A session is server-side storage where user state lives in server memory or Redis. The client only holds an opaque, signed Session ID inside an <code>HttpOnly</code> cookie. The server receives that ID, looks up the session in memory, and attaches it to <code>req.session</code>."</p>
    </div>
  </div>

  <script>
    async function incrementVisit() {
      const res = await fetch('/api/session/visit');
      const data = await res.json();
      document.getElementById('visitCount').innerText = data.sessionData.visitCount;
      document.getElementById('dispSessionId').innerText = data.sessionData.sessionId;
      document.getElementById('dispFirstVisit').innerText = data.sessionData.firstVisit;
      document.getElementById('dispLastVisit').innerText = data.sessionData.lastVisit;
      document.getElementById('dispTTL').innerText = data.sessionData.cookieMaxAgeRemaining;
      refreshRawJson();
    }

    async function saveCustomData() {
      const nickname = document.getElementById('nicknameInput').value;
      const favoriteColor = document.getElementById('colorInput').value;
      const res = await fetch('/api/session/set-custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, favoriteColor })
      });
      const data = await res.json();
      document.getElementById('customSavedInfo').innerText = '✓ Saved nickname: "' + nickname + '" into server session!';
      refreshRawJson();
    }

    async function refreshRawJson() {
      const res = await fetch('/api/session/raw');
      const data = await res.json();
      document.getElementById('rawSessionJson').innerText = JSON.stringify(data, null, 2);
    }

    async function resetSession() {
      const res = await fetch('/api/session/reset', { method: 'POST' });
      const data = await res.json();
      document.getElementById('visitCount').innerText = '0';
      document.getElementById('dispSessionId').innerText = '(Destroyed)';
      document.getElementById('dispFirstVisit').innerText = '-';
      document.getElementById('dispLastVisit').innerText = '-';
      document.getElementById('dispTTL').innerText = '-';
      document.getElementById('customSavedInfo').innerText = '';
      document.getElementById('rawSessionJson').innerText = JSON.stringify(data, null, 2);
    }

    // Auto load on start
    incrementVisit();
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
    console.log(`🟢 STEP 1: Basic Session & Visit Counter Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to see how req.session increments in real-time`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
