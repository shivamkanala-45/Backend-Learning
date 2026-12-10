// =============================================================================
// 👑 AUTH MASTER - PILLAR 5: Sessions vs JWT The Ultimate Architectural Showdown
// =============================================================================
//
// 🧠 ARCHITECTURAL COMPARISON:
// -----------------------------------------------------------------------------
// | Dimension             | Stateful Sessions (Redis)       | Stateless JWT                 |
// |-----------------------|---------------------------------|-------------------------------|
// | Storage Location      | Server RAM / Redis Database     | Client (Cookie / Header)      |
// | Bandwidth Footprint   | ~50 bytes (Tiny Session ID)     | ~400 - 900 bytes (Base64)     |
// | Revocation Speed      | INSTANT (Delete from store)     | DELAYED (Until exp finishes)  |
// | Server RAM Overhead   | Grows with active users ($O(N)$)| Zero ($O(1)$) - Pure Math     |
// | Microservices         | Requires central Redis cluster  | Decentralized verification    |
// | Mobile App Support    | Tricky (Cookie jar differences) | Native & Simple (Bearer Header)
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 8005;

const JWT_SECRET = 'ultimate-showdown-secret-key-999';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// In-Memory Session Mock
app.use(session({
  name: 'showdown_session_id',
  secret: 'showdown-session-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 3600000, httpOnly: true }
}));

// Mock Database of active sessions in memory
const sessionStoreMock = new Map();

// -----------------------------------------------------------------------------
// 1. Live Benchmark & Comparison API
// -----------------------------------------------------------------------------

app.post('/api/showdown/benchmark', (req, res) => {
  const { iterations = 1000 } = req.body;
  const count = Math.min(Math.max(parseInt(iterations, 10) || 1000, 100), 50000);

  // Payload for test
  const testUser = { id: 42, username: 'neo', role: 'admin', orgId: 'meta-vault-99' };

  // 1. Benchmark JWT Signing & Verification
  const token = jwt.sign(testUser, JWT_SECRET, { expiresIn: '1h' });
  const jwtStart = performance.now();
  for (let i = 0; i < count; i++) {
    jwt.verify(token, JWT_SECRET);
  }
  const jwtDuration = (performance.now() - jwtStart).toFixed(2);

  // 2. Benchmark Session Lookup (Map/Redis In-Memory Key Lookup)
  const sessionId = 'mock_sess_' + Math.random().toString(36).substring(7);
  sessionStoreMock.set(sessionId, testUser);

  const sessionStart = performance.now();
  for (let i = 0; i < count; i++) {
    sessionStoreMock.get(sessionId);
  }
  const sessionDuration = (performance.now() - sessionStart).toFixed(2);

  // Header Size Comparison
  const sessionCookieHeader = `Cookie: showdown_session_id=${sessionId}`;
  const jwtAuthHeader = `Authorization: Bearer ${token}`;

  res.json({
    iterationsTested: count,
    speedComparison: {
      sessionLookupDuration: `${sessionDuration} ms`,
      jwtVerificationDuration: `${jwtDuration} ms`,
      fasterMethod: parseFloat(sessionDuration) < parseFloat(jwtDuration) ? 'Session (In-Memory Key Lookup)' : 'JWT'
    },
    bandwidthComparison: {
      sessionHeaderBytes: Buffer.byteLength(sessionCookieHeader, 'utf8'),
      jwtHeaderBytes: Buffer.byteLength(jwtAuthHeader, 'utf8'),
      bandwidthDifferenceRatio: (Buffer.byteLength(jwtAuthHeader, 'utf8') / Buffer.byteLength(sessionCookieHeader, 'utf8')).toFixed(1) + 'x larger for JWT'
    },
    sampleHeaders: {
      sessionCookieHeader,
      jwtAuthHeader
    }
  });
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
  <title>Auth Master Suite • Pillar 5: Sessions vs JWT Showdown</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #f43f5e;
      --accent-green: #34d399;
      --accent-blue: #38bdf8;
      --accent-yellow: #fbbf24;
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
    .container { max-width: 1150px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--card-border); padding-bottom: 1.5rem; }
    .badge {
      display: inline-block;
      padding: 0.35rem 0.85rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background: rgba(244, 63, 94, 0.15);
      color: var(--accent);
      border: 1px solid rgba(244, 63, 94, 0.3);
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
    .btn-rose { background: #e11d48; color: white; }
    .btn-rose:hover { background: #be123c; }

    .metric-badge {
      display: inline-block;
      font-size: 1.4rem;
      font-weight: 800;
      color: var(--accent-green);
      font-family: 'JetBrains Mono', monospace;
      margin-top: 0.5rem;
    }

    .matrix-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
      margin-top: 1rem;
    }
    .matrix-table th, .matrix-table td {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--card-border);
      text-align: left;
    }
    .matrix-table th { background: var(--code-bg); color: var(--text-muted); font-weight: 600; }
    .matrix-table td:first-child { font-weight: 600; color: #cbd5e1; }

    .decision-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.5rem;
      margin-top: 2rem;
    }
    @media (max-width: 768px) { .decision-grid { grid-template-columns: 1fr; } }

    .decision-box {
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 1.25rem;
    }
    .decision-box h3 { font-size: 1.05rem; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem; }
    .decision-box ul { margin-left: 1.25rem; font-size: 0.85rem; color: #94a3b8; line-height: 1.6; }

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
      <span class="badge">Master Suite • Pillar 5 of 5</span>
      <h1>Sessions vs JWT Architectural Showdown</h1>
      <p class="subtitle">Execute live performance benchmarks, inspect payload byte overheads, and master the trade-off matrix.</p>
    </header>

    <!-- Benchmark Action Card -->
    <div class="card" style="margin-bottom: 2rem;">
      <h2>⚡ Live Head-to-Head Performance Benchmark (10,000 Iterations)</h2>
      <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">
        Measures CPU cryptographic verification duration vs in-memory session key retrieval time.
      </p>
      <button class="btn btn-rose" onclick="runShowdownBenchmark()">🔥 Execute 10,000 Iteration Benchmark</button>

      <div class="grid-2" style="margin-top: 1.5rem;" id="benchmarkResults">
        <div style="background: var(--code-bg); padding: 1rem; border-radius: 10px; border: 1px solid var(--card-border);">
          <div style="font-size: 0.85rem; color: var(--text-muted);">Session Store Speed (10k Lookups):</div>
          <div class="metric-badge" id="sessionSpeed">-- ms</div>
          <div style="font-size: 0.75rem; color: #64748b; margin-top: 0.25rem;">Header size: ~45 bytes</div>
        </div>

        <div style="background: var(--code-bg); padding: 1rem; border-radius: 10px; border: 1px solid var(--card-border);">
          <div style="font-size: 0.85rem; color: var(--text-muted);">JWT Verification Speed (10k HMAC math):</div>
          <div class="metric-badge" id="jwtSpeed" style="color: var(--accent-blue);">-- ms</div>
          <div style="font-size: 0.75rem; color: #64748b; margin-top: 0.25rem;" id="jwtSize">Header size: ~450+ bytes</div>
        </div>
      </div>
    </div>

    <!-- Trade-Off Matrix -->
    <div class="card">
      <h2>⚖️ Full Architectural Trade-Off Matrix</h2>
      <table class="matrix-table">
        <thead>
          <tr>
            <th>Architecture Dimension</th>
            <th>Stateful Sessions (Redis)</th>
            <th>Stateless JWT</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Server State Storage</td>
            <td>RAM or Redis cluster (Stateful)</td>
            <td>Zero server RAM (Stateless)</td>
          </tr>
          <tr>
            <td>Revocation Capability</td>
            <td><strong style="color: var(--accent-green);">INSTANT:</strong> Delete session ID from Redis</td>
            <td><strong style="color: var(--accent-yellow);">DELAYED:</strong> Valid until exp timestamp</td>
          </tr>
          <tr>
            <td>Bandwidth Overhead</td>
            <td>Tiny (~50 bytes cookie)</td>
            <td>Heavy (400 - 1000 bytes per request)</td>
          </tr>
          <tr>
            <td>Microservices Topology</td>
            <td>Requires shared central Redis connection</td>
            <td><strong style="color: var(--accent-green);">IDEAL:</strong> Verified locally with public key</td>
          </tr>
          <tr>
            <td>Mobile / Native Apps</td>
            <td>Requires cookie engine management</td>
            <td><strong style="color: var(--accent-green);">IDEAL:</strong> Standard Bearer Authorization</td>
          </tr>
        </tbody>
      </table>

      <!-- Decision Guide -->
      <div class="decision-grid">
        <div class="decision-box">
          <h3 style="color: var(--accent-green);">✅ Choose Sessions When:</h3>
          <ul>
            <li>You are building a monolithic or modular web application.</li>
            <li>Instant session revocation (e.g., immediate ban, force logout) is mandatory.</li>
            <li>Sensitive user permissions change frequently in real time.</li>
            <li>You want minimal HTTP header bandwidth overhead.</li>
          </ul>
        </div>

        <div class="decision-box">
          <h3 style="color: var(--accent-blue);">✅ Choose JWT When:</h3>
          <ul>
            <li>You have a decentralized microservices architecture.</li>
            <li>You support native iOS / Android clients with REST or GraphQL APIs.</li>
            <li>Single Sign-On (SSO) across multiple subdomains or domains is needed.</li>
            <li>You want $O(1)$ server storage overhead without a shared cache dependency.</li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">FAANG Principal Architect Interview Question</span>
      <div class="interview-q">"How would you design the authentication architecture for a 10M DAU mobile + web application?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>The Hybrid Golden Standard:</strong> Combine the best of both worlds!
            1. <strong>Access Tokens:</strong> Issue short-lived stateless JWTs (10–15 minutes) signed with RS256 (asymmetric). Microservices verify the signature locally using the public key—zero database queries required!
            2. <strong>Refresh Tokens:</strong> Long-lived (7–30 days) stored in an <code>httpOnly: true, secure: true, sameSite: 'strict'</code> cookie for web clients, and OS secure storage (KeyChain/Keystore) for mobile clients.
            3. <strong>Centralized Revocation:</strong> Store only the refresh token metadata in a Redis cluster. When an access token expires every 15 minutes, the client hits <code>/refresh</code>, allowing the server to check Redis for account bans, permission updates, or forced sign-outs.</li>
          <li><strong>Outcome:</strong> 99% of API requests run statelessly and instantly without DB queries, while achieving guaranteed user revocation within 15 minutes!</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    async function runShowdownBenchmark() {
      document.getElementById('sessionSpeed').textContent = 'Testing...';
      document.getElementById('jwtSpeed').textContent = 'Testing...';

      const res = await fetch('/api/showdown/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iterations: 10000 })
      });
      const data = await res.json();

      document.getElementById('sessionSpeed').textContent = data.speedComparison.sessionLookupDuration;
      document.getElementById('jwtSpeed').textContent = data.speedComparison.jwtVerificationDuration;
      document.getElementById('jwtSize').textContent = 'Header size: ' + data.bandwidthComparison.jwtHeaderBytes + ' bytes (' + data.bandwidthComparison.bandwidthDifferenceRatio + ')';
    }
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`👑 AUTH MASTER - PILLAR 5: Sessions vs JWT Showdown`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
