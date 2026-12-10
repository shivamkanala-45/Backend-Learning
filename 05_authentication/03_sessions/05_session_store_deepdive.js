// =============================================================================
// 🔴 STEP 5: Production Session Stores & Multi-Device Session Management
// =============================================================================
//
// 🧠 THE PROBLEM WITH DEFAULT MEMORYSTORE:
// -----------------------------------------------------------------------------
// When you initialize `express-session` without configuring a `store`, it uses
// the built-in `MemoryStore`.
//
// ⚠️ 3 Critical Reasons MemoryStore FAILS in Production:
// 1. MEMORY LEAK:
//    - Every new visitor allocates objects in Node.js RAM. Under high traffic,
//      RAM fills up, leading to `FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory`.
// 2. ZERO PERSISTENCE:
//    - Whenever you deploy new code or the server restarts, EVERY logged-in user
//      instantly loses their session and gets booted back to the login screen!
// 3. NO SCALABILITY ACROSS CLUSTERS / LOAD BALANCERS:
//    - In production, you run multiple server instances (Server A, Server B) behind NGINX.
//    - Request 1 hits Server A -> session saved in Server A's RAM.
//    - Request 2 hits Server B -> Server B's RAM does NOT have that session! User is logged out!
//
// 🚀 THE PRODUCTION SOLUTION: SHARED EXTERNAL STORE (REDIS / POSTGRESQL)
// -----------------------------------------------------------------------------
//                      ┌─────────────┐
//                      │ NGINX / LB  │
//                      └──────┬──────┘
//                             │
//                ┌────────────┴────────────┐
//                ▼                         ▼
//         ┌─────────────┐           ┌─────────────┐
//         │  Server A   │           │  Server B   │
//         └──────┬──────┘           └──────┬──────┘
//                │                         │
//                └────────────┬────────────┘
//                             ▼
//                  ┌────────────────────┐
//                  │ Redis Session Store│ (Shared, ultra-fast in-memory cache)
//                  └────────────────────┘
//
// In this lab, we build a custom Observable Session Store that models real Redis/DB
// behavior, allowing you to inspect all active sessions across devices in real-time,
// view multi-device logins, and implement "Revoke all other devices"!
// =============================================================================

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3005;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Custom Observable Session Store (Models Redis / SQL store)
// -----------------------------------------------------------------------------
// We instantiate an express-session Store instance so we can inspect and manage
// all active sessions, exactly how production Redis or connect-pg-simple behaves!
const Store = session.Store;

class ObservableSessionStore extends Store {
  constructor() {
    super();
    this.sessions = new Map(); // Simulates Redis key-value storage
  }

  // Get session by ID
  get(sid, callback) {
    const sess = this.sessions.get(sid);
    if (!sess) return callback(null, null);

    // Check expiration
    if (sess.cookie && sess.cookie.expires && new Date(sess.cookie.expires) <= new Date()) {
      this.destroy(sid, callback);
      return;
    }
    callback(null, sess);
  }

  // Save or update session
  set(sid, sess, callback) {
    this.sessions.set(sid, sess);
    if (callback) callback(null);
  }

  // Delete session (Logout / Revocation)
  destroy(sid, callback) {
    this.sessions.delete(sid);
    if (callback) callback(null);
  }

  // Custom helper: list all active sessions
  getAllActiveSessions() {
    const list = [];
    for (const [sid, sess] of this.sessions.entries()) {
      list.push({
        sid,
        user: sess.user || null,
        device: sess.device || 'Unknown Browser',
        ip: sess.ip || '127.0.0.1',
        createdAt: sess.createdAt || new Date().toISOString()
      });
    }
    return list;
  }
}

const customStore = new ObservableSessionStore();

// -----------------------------------------------------------------------------
// 2. Session Configuration with Custom Store
// -----------------------------------------------------------------------------
app.use(session({
  name: 'prod_cluster_sid',
  secret: 'production-enterprise-session-secret-key-888',
  store: customStore,             // 🌟 Uses external / custom store instead of default MemoryStore
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    maxAge: 1000 * 60 * 60        // 1 Hour
  }
}));

// -----------------------------------------------------------------------------
// 3. API Endpoints
// -----------------------------------------------------------------------------

// Simulate Login from a specific device
app.post('/api/auth/login-device', (req, res) => {
  const { username, deviceName } = req.body;
  if (!username) {
    return res.status(400).json({ error: 'Username required' });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Session creation failed' });

    req.session.user = {
      id: 101,
      username: username,
      email: `${username}@enterprise.com`
    };
    req.session.device = deviceName || 'Chrome on Windows';
    req.session.ip = '192.168.1.' + Math.floor(Math.random() * 200 + 10);
    req.session.createdAt = new Date().toLocaleTimeString();

    res.json({
      success: true,
      message: `Established active session for ${username} on [${req.session.device}]`,
      sessionId: req.sessionID,
      device: req.session.device
    });
  });
});

// View All Active Sessions stored in the Server Store
app.get('/api/store/sessions', (req, res) => {
  const activeList = customStore.getAllActiveSessions();
  res.json({
    totalActiveSessionsInStore: activeList.length,
    currentClientSessionId: req.sessionID,
    sessions: activeList
  });
});

// Revoke a Specific Session by ID (Remote Logout)
app.post('/api/store/revoke/:sid', (req, res) => {
  const targetSid = req.params.sid;
  customStore.destroy(targetSid, (err) => {
    if (err) return res.status(500).json({ error: 'Failed to revoke' });
    res.json({
      success: true,
      message: `Session ${targetSid} has been terminated from the central store!`,
      revokedSid: targetSid
    });
  });
});

// Revoke All OTHER Sessions for this User (Security Feature!)
app.post('/api/store/revoke-others', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Must be logged in' });
  }

  const currentSid = req.sessionID;
  const currentUsername = req.session.user.username;
  let revokedCount = 0;

  for (const [sid, sess] of customStore.sessions.entries()) {
    if (sess.user && sess.user.username === currentUsername && sid !== currentSid) {
      customStore.destroy(sid, () => {});
      revokedCount++;
    }
  }

  res.json({
    success: true,
    message: `Terminated ${revokedCount} other active sessions for user ${currentUsername}!`,
    keptSessionId: currentSid
  });
});

// Logout current session
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('prod_cluster_sid');
    res.json({ success: true, message: 'Current device logged out' });
  });
});

// -----------------------------------------------------------------------------
// 4. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 5: Production Stores & Multi-Device Management</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #06b6d4;
      --primary-hover: #0891b2;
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
    .container { max-width: 1100px; margin: 0 auto; }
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

    .comparison-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      font-size: 0.88rem;
      background: var(--card-bg);
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .comparison-table th, .comparison-table td {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      text-align: left;
    }
    .comparison-table th { background: #1f2937; color: var(--text); font-weight: 700; }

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
      gap: 6px;
      transition: all 0.2s;
    }
    button.primary { background: var(--primary); color: #000; }
    button.primary:hover { background: var(--primary-hover); }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }
    button.danger { background: var(--rose); color: white; }
    button.danger:hover { background: #dc2626; }

    .device-list { display: flex; flex-direction: column; gap: 12px; margin-top: 14px; }
    .device-item {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .device-info strong { color: #f3f4f6; font-size: 0.95rem; }
    .device-meta { font-size: 0.8rem; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; }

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
    <span class="badge">Level 5: Production & Stores</span>
    <h1>Production Session Stores & Multi-Device Management</h1>
    <p class="lead">Why default MemoryStore fails, how shared stores (Redis/PostgreSQL) scale sessions, and how to manage multi-device logins.</p>

    <!-- Architecture Comparison Table -->
    <table class="comparison-table">
      <thead>
        <tr>
          <th>Session Store</th>
          <th>Persistence?</th>
          <th>Multi-Server Clustering?</th>
          <th>Verdict</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>MemoryStore (Default)</strong></td>
          <td style="color: #f87171;">❌ No (Lost on restart)</td>
          <td style="color: #f87171;">❌ No (Isolated per process)</td>
          <td><span style="color: #f87171; font-weight: 700;">Development Only</span> (Memory leak hazard)</td>
        </tr>
        <tr>
          <td><strong>Redis Store (connect-redis)</strong></td>
          <td style="color: #34d399;">✅ Yes (In-memory DB)</td>
          <td style="color: #34d399;">✅ Yes (Shared across all nodes)</td>
          <td><span style="color: #34d399; font-weight: 700;">Gold Standard</span> (Ultra-fast, native TTL)</td>
        </tr>
        <tr>
          <td><strong>PostgreSQL Store (connect-pg-simple)</strong></td>
          <td style="color: #34d399;">✅ Yes (Relational DB)</td>
          <td style="color: #34d399;">✅ Yes (Shared DB)</td>
          <td><span style="color: #38bdf8; font-weight: 700;">Great for SQL stacks</span> (No extra Redis needed)</td>
        </tr>
      </tbody>
    </table>

    <div class="grid">
      <!-- Card 1: Simulate Multi-Device Login -->
      <div class="card">
        <h2><span>📱</span> 1. Simulate Device Logins</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Click below to simulate logging in as Shiva from different devices:
        </p>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <button class="secondary" onclick="simulateDeviceLogin('iPhone 15 Safari')">📱 Login as iPhone 15 Safari</button>
          <button class="secondary" onclick="simulateDeviceLogin('MacBook Pro Chrome')">💻 Login as MacBook Pro Chrome</button>
          <button class="secondary" onclick="simulateDeviceLogin('Work Desktop Firefox')">🖥️ Login as Work Desktop Firefox</button>
        </div>
      </div>

      <!-- Card 2: Security Actions -->
      <div class="card">
        <h2><span>🛡️</span> 2. Enterprise Session Controls</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Security options to terminate sessions centrally from the store:
        </p>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <button class="danger" onclick="revokeAllOthers()">⚡ Revoke All Other Devices</button>
          <button class="secondary" style="background: #991b1b; color: white;" onclick="logoutCurrent()">🚪 Logout This Device</button>
          <button class="secondary" onclick="fetchStoreSessions()">🔄 Refresh Store List</button>
        </div>
      </div>
    </div>

    <!-- Live Store Sessions List -->
    <div class="card" style="margin-bottom: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <h2><span>🗄️</span> Live Central Store Sessions (<span id="totalSessionsCount">0</span> Active)</h2>
      </div>
      <div class="device-list" id="activeDevicesContainer">
        <!-- Devices rendered here -->
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Scaling Sessions in Production:</h3>
      <p><strong>Question:</strong> "Why shouldn't you use express-session's default MemoryStore in production, and how do you scale sessions horizontally?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "MemoryStore stores session data in Node's RAM. In production, this causes memory leaks because sessions are never automatically garbage collected, and all sessions are destroyed on server restart. Furthermore, when scaling horizontally across multiple cluster instances or containers behind a load balancer, each process has its own isolated memory, causing users to get logged out when their request is routed to a different instance. The solution is to use a centralized external store like <strong>Redis</strong> using <code>connect-redis</code>. Redis handles fast sub-millisecond lookups, automatic TTL expiration, and is shared across all backend instances."
      </p>
    </div>
  </div>

  <script>
    async function simulateDeviceLogin(deviceName) {
      await fetch('/api/auth/login-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'shiva_dev', deviceName })
      });
      fetchStoreSessions();
    }

    async function fetchStoreSessions() {
      const res = await fetch('/api/store/sessions');
      const data = await res.json();
      document.getElementById('totalSessionsCount').innerText = data.totalActiveSessionsInStore;
      
      const container = document.getElementById('activeDevicesContainer');
      container.innerHTML = '';

      if (data.sessions.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); padding: 10px;">No active sessions in central store. Click a device button above to log in!</div>';
        return;
      }

      data.sessions.forEach(sess => {
        const isCurrent = (sess.sid === data.currentClientSessionId);
        const item = document.createElement('div');
        item.className = 'device-item';
        item.innerHTML = 
          '<div class="device-info">' +
            '<strong>' + sess.device + ' ' + (isCurrent ? '<span style="color: #34d399; font-size: 0.75rem; border: 1px solid #34d399; padding: 2px 6px; border-radius: 4px;">THIS DEVICE</span>' : '') + '</strong>' +
            '<div class="device-meta">User: ' + (sess.user ? sess.user.username : 'Guest') + ' | IP: ' + sess.ip + ' | Time: ' + sess.createdAt + '</div>' +
            '<div class="device-meta" style="color: #64748b;">SID: ' + sess.sid + '</div>' +
          '</div>' +
          '<div>' +
            '<button class="danger" style="padding: 6px 12px; font-size: 0.8rem;" onclick="revokeSession(\\'' + sess.sid + '\\')">Revoke</button>' +
          '</div>';
        container.appendChild(item);
      });
    }

    async function revokeSession(sid) {
      await fetch('/api/store/revoke/' + sid, { method: 'POST' });
      fetchStoreSessions();
    }

    async function revokeAllOthers() {
      const res = await fetch('/api/store/revoke-others', { method: 'POST' });
      const data = await res.json();
      alert(data.message);
      fetchStoreSessions();
    }

    async function logoutCurrent() {
      await fetch('/api/auth/logout', { method: 'POST' });
      fetchStoreSessions();
    }

    // Initialize with sample session
    simulateDeviceLogin('MacBook Pro Chrome');
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 5. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🔴 STEP 5: Production Stores & Multi-Device Management Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test central store inspection & revocation`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
