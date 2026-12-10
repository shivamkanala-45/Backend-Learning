// =============================================================================
// 🟠 STEP 3: Session Fixation Defense & Security Hardening
// =============================================================================
//
// 🧠 WHAT IS A SESSION FIXATION ATTACK?
// -----------------------------------------------------------------------------
// Imagine this scenario:
//   1. Attacker visits a bank website and gets an anonymous session ID: `SID_999`.
//   2. Attacker tricks a victim into using this ID (e.g., via a crafted link or XSS).
//   3. Victim logs in with their real bank username and password.
//   4. ⚠️ THE FLAW: If the server keeps the SAME `SID_999` and simply attaches the
//      user's data to it, the attacker ALREADY KNOWS THE SESSION ID!
//   5. The attacker simply sends `Cookie: session_id=SID_999` and is now logged into
//      the victim's bank account without ever knowing their password!
//
// 🛡️ THE FIX: `req.session.regenerate()`
// -----------------------------------------------------------------------------
// ALWAYS regenerate the session ID immediately after verifying credentials:
//
//   req.session.regenerate((err) => {
//     // Express-session destroys the old ID and issues a brand-new, random ID!
//     // Even if the attacker knew the old ID, it is now dead and useless.
//     req.session.user = { id: user.id, username: user.username };
//   });
//
// 🛡️ ESSENTIAL COOKIE SECURITY CONFIGURATIONS:
// -----------------------------------------------------------------------------
// 1. `name: 'secure_app_sid'`
//    - Overrides the default 'connect.sid'.
//    - Prevents attackers from fingerprinting that your backend is running Node.js/Express.
// 2. `httpOnly: true`
//    - Prevents client JavaScript from accessing the cookie via `document.cookie`.
//    - Stops XSS attackers from stealing the session token.
// 3. `secure: process.env.NODE_ENV === 'production'`
//    - Transmits cookie ONLY over encrypted HTTPS connections.
// 4. `sameSite: 'lax'`
//    - Mitigates Cross-Site Request Forgery (CSRF) by preventing the cookie from being
//      sent on cross-origin POST requests.
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Hardened Session Configuration
// -----------------------------------------------------------------------------
app.use(session({
  name: 'secure_app_sid',         // Obscure tech stack (replaces default 'connect.sid')
  secret: 'hardened-session-security-secret-key-456!',
  resave: false,                  // Don't save if unmodified
  saveUninitialized: true,        // Allow initial anonymous session for demonstration
  cookie: {
    httpOnly: true,               // Defense against XSS
    secure: false,                // Keep false on localhost, true on HTTPS in production
    sameSite: 'lax',              // Defense against CSRF
    maxAge: 1000 * 60 * 15        // 15 minutes TTL
  }
}));

// Pre-seeded user for testing
const testUser = {
  id: 42,
  username: 'charlie_dev',
  email: 'charlie@example.com',
  passwordHash: bcrypt.hashSync('securePass123', 10)
};

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// Check Current Session Status
app.get('/api/session/status', (req, res) => {
  res.json({
    sessionId: req.sessionID,
    isAuthenticated: !!(req.session && req.session.user),
    user: req.session.user || null
  });
});

/**
 * ❌ VULNERABLE LOGIN ROUTE (Demonstration Only!)
 * This route reuses the existing anonymous Session ID instead of regenerating it.
 */
app.post('/api/auth/login-vulnerable', (req, res) => {
  const { email, password } = req.body;

  if (email !== testUser.email || !bcrypt.compareSync(password, testUser.passwordHash)) {
    return res.status(401).json({ success: false, error: 'Invalid credentials' });
  }

  const keptSessionId = req.sessionID;

  // ⚠️ SECURITY HOLE: Attached user to old, pre-existing session ID without regenerating!
  req.session.user = {
    id: testUser.id,
    username: testUser.username,
    email: testUser.email
  };

  res.json({
    success: true,
    mode: 'VULNERABLE (No Regeneration)',
    sessionId: keptSessionId,
    warning: 'Session ID did NOT change! An attacker holding this ID now owns the account!',
    user: req.session.user
  });
});

/**
 * ✅ SECURE LOGIN ROUTE (Best Practice!)
 * Uses req.session.regenerate() to issue a brand new Session ID.
 */
app.post('/api/auth/login-secure', (req, res) => {
  const { email, password } = req.body;

  if (email !== testUser.email || !bcrypt.compareSync(password, testUser.passwordHash)) {
    return res.status(401).json({ success: false, error: 'Invalid credentials' });
  }

  const oldSessionId = req.sessionID;

  // 🛡️ REGENERATE SESSION ID: Completely new ID is generated; old one is purged!
  req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({ success: false, error: 'Failed to regenerate session' });
    }

    const newSessionId = req.sessionID;

    // Attach user payload to the FRESH new session
    req.session.user = {
      id: testUser.id,
      username: testUser.username,
      email: testUser.email
    };

    res.json({
      success: true,
      mode: 'SECURE (Session Regenerated)',
      oldSessionId: oldSessionId,
      newSessionId: newSessionId,
      guarantee: 'Session ID was replaced! Any attacker monitoring the old ID is completely locked out.',
      user: req.session.user
    });
  });
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    res.clearCookie('secure_app_sid');
    res.json({ success: true, message: 'Session purged & cookie cleared' });
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Security Lab UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 3: Session Fixation & Security Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #ec4899;
      --primary-hover: #db2777;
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
    .container { max-width: 1060px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(236, 72, 153, 0.15);
      color: #f472b6;
      border: 1px solid rgba(236, 72, 153, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #f472b6, #ec4899);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .attack-box {
      background: #88133722;
      border: 1px solid #9f123955;
      border-left: 4px solid #f43f5e;
      border-radius: 12px;
      padding: 18px 22px;
      margin-bottom: 24px;
    }
    .attack-box h3 { color: #fda4af; font-size: 1.1rem; margin-bottom: 6px; }

    .comparison-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 24px;
    }
    @media (max-width: 768px) {
      .comparison-grid { grid-template-columns: 1fr; }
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
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .session-tracker {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 16px;
    }
    .id-tag {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      color: #38bdf8;
      word-break: break-all;
      background: #0f172a;
      padding: 4px 8px;
      border-radius: 4px;
      border: 1px solid #1e293b;
      display: inline-block;
      margin-top: 4px;
    }

    button {
      padding: 12px 18px;
      border-radius: 8px;
      border: none;
      font-weight: 700;
      font-size: 0.9rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
      width: 100%;
    }
    button.vulnerable { background: #b91c1c; color: white; }
    button.vulnerable:hover { background: #991b1b; }
    button.secure { background: #059669; color: white; }
    button.secure:hover { background: #047857; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .result-terminal {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      margin-top: 14px;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .flags-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      font-size: 0.88rem;
    }
    .flags-table th, .flags-table td {
      padding: 10px 14px;
      border: 1px solid var(--border);
      text-align: left;
    }
    .flags-table th { background: #1f2937; color: var(--text); }
    .flags-table td code { font-family: 'JetBrains Mono', monospace; color: #a78bfa; }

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
    <span class="badge">Level 3: Security & Fixation</span>
    <h1>Session Fixation Attack & Defense</h1>
    <p class="lead">Compare what happens when a session ID is kept versus when it is regenerated using <code>req.session.regenerate()</code>.</p>

    <!-- Attack Concept -->
    <div class="attack-box">
      <h3>⚠️ What is Session Fixation?</h3>
      <p style="font-size: 0.92rem; color: #fecdd3;">
        An attacker captures or plants an anonymous session ID into a victim's browser. If the server does NOT change the session ID upon login, the attacker uses the exact same ID to enter the victim's account!
      </p>
    </div>

    <!-- Live Session ID Tracker -->
    <div class="session-tracker">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <div>
          <span style="color: var(--text-muted); font-size: 0.85rem; font-weight: 600;">YOUR CURRENT ACTIVE SESSION ID:</span><br>
          <span class="id-tag" id="currentSessionId">Loading...</span>
        </div>
        <div style="display: flex; gap: 8px;">
          <button class="secondary" style="width: auto; padding: 8px 14px; font-size: 0.8rem;" onclick="checkStatus()">🔄 Refresh Status</button>
          <button class="secondary" style="width: auto; padding: 8px 14px; font-size: 0.8rem; background: #991b1b; color: white;" onclick="doLogout()">🚪 Reset Session</button>
        </div>
      </div>
    </div>

    <!-- The Side-by-Side Simulation -->
    <div class="comparison-grid">
      <!-- Vulnerable Side -->
      <div class="card" style="border-color: #ef444455;">
        <h2 style="color: #f87171;"><span>❌</span> Vulnerable Login (No Regeneration)</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Logs in and attaches user info to the <strong>existing</strong> session ID.
        </p>
        <button class="vulnerable" onclick="runVulnerableLogin()">💥 Test Vulnerable Login</button>
        <div class="result-terminal" id="vulnOutput">// Click above to test...</div>
      </div>

      <!-- Secure Side -->
      <div class="card" style="border-color: #10b98155;">
        <h2 style="color: #34d399;"><span>🛡️</span> Secure Login (With req.session.regenerate)</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Destroys old session ID and creates a <strong>brand new</strong> ID upon login!
        </p>
        <button class="secure" onclick="runSecureLogin()">✨ Test Secure Login</button>
        <div class="result-terminal" id="secureOutput">// Click above to test...</div>
      </div>
    </div>

    <!-- Hardened Cookie Config Checklist -->
    <div class="card" style="margin-bottom: 24px;">
      <h2><span>🔒</span> Cookie Security Attributes Checklist</h2>
      <table class="flags-table">
        <thead>
          <tr>
            <th>Setting</th>
            <th>Value</th>
            <th>Security Threat Defended</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>name</code></td>
            <td><code>secure_app_sid</code></td>
            <td>Hides framework fingerprinting (default <code>connect.sid</code> reveals Express/Node.js).</td>
          </tr>
          <tr>
            <td><code>httpOnly</code></td>
            <td><code>true</code></td>
            <td><strong>XSS (Cross-Site Scripting)</strong>: JavaScript cannot read this cookie via <code>document.cookie</code>.</td>
          </tr>
          <tr>
            <td><code>secure</code></td>
            <td><code>true</code> (in prod)</td>
            <td><strong>MITM (Packet Sniffing)</strong>: Cookie is only transmitted over encrypted HTTPS.</td>
          </tr>
          <tr>
            <td><code>sameSite</code></td>
            <td><code>'lax'</code></td>
            <td><strong>CSRF (Cross-Site Request Forgery)</strong>: Cookie is excluded from external cross-site POSTs.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: How to explain Session Fixation:</h3>
      <p><strong>Question:</strong> "What is a Session Fixation attack and how do you prevent it in Express?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "A Session Fixation attack happens when an attacker gets a user to authenticate using a pre-existing session ID that the attacker already knows. If the server keeps that same session ID after authentication, the attacker can hijack the session. In Express, we prevent this by calling <code>req.session.regenerate()</code> upon successful login. This generates a completely new session ID and invalidates the previous one."
      </p>
    </div>
  </div>

  <script>
    async function checkStatus() {
      const res = await fetch('/api/session/status');
      const data = await res.json();
      document.getElementById('currentSessionId').innerText = data.sessionId;
    }

    async function runVulnerableLogin() {
      const beforeId = document.getElementById('currentSessionId').innerText;
      const res = await fetch('/api/auth/login-vulnerable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'charlie@example.com', password: 'securePass123' })
      });
      const data = await res.json();
      document.getElementById('vulnOutput').innerText = 
        'Before Login ID: ' + beforeId + '\\n' +
        'After Login ID:  ' + data.sessionId + '\\n\\n' +
        '⚠️ DANGER: ID stayed the same! Attacker can hijack account!';
      checkStatus();
    }

    async function runSecureLogin() {
      const beforeId = document.getElementById('currentSessionId').innerText;
      const res = await fetch('/api/auth/login-secure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'charlie@example.com', password: 'securePass123' })
      });
      const data = await res.json();
      document.getElementById('secureOutput').innerText = 
        'Old Session ID: ' + data.oldSessionId + '\\n' +
        'New Session ID: ' + data.newSessionId + '\\n\\n' +
        '🛡️ SECURE: ID was completely regenerated! Attacker is locked out!';
      checkStatus();
    }

    async function doLogout() {
      await fetch('/api/auth/logout', { method: 'POST' });
      document.getElementById('vulnOutput').innerText = '// Session reset';
      document.getElementById('secureOutput').innerText = '// Session reset';
      checkStatus();
    }

    checkStatus();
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
    console.log(`🟠 STEP 3: Session Fixation & Security Lab Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test vulnerable vs secure session regeneration`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
