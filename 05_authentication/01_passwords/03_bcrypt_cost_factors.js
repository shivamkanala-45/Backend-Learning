// =============================================================================
// 🟠 LEVEL 3: Bcrypt Anatomy, Cost Factors & Key Stretching
// =============================================================================
//
// 🧠 ANATOMY OF A BCRYPT HASH:
// -----------------------------------------------------------------------------
// When bcrypt hashes a password, it packages EVERYTHING into a single 60-character string:
//
//   $2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
//   ├───┼──┼──────────────────────┼─────────────────────────────┤
//   │   │  │                      └─ 31-character Checksum / Hash
//   │   │  └─ 22-character 128-bit Salt (Radix-64 encoded)
//   │   └─ Cost Factor (10 = 2^10 = 1,024 iterations)
//   └─ Algorithm Identifier (2a = bcrypt specification)
//
// 💡 Notice: You do NOT need a separate "salt" column in your database!
// The salt and cost factor are embedded right inside the hash string itself!
//
// ⏱️ WHAT IS THE "COST FACTOR" (SALT ROUNDS)?
// -----------------------------------------------------------------------------
// Bcrypt uses "Key Stretching" to make password hashing intentionally slow.
// The cost factor is EXPONENTIAL ($2^{\text{cost}}$):
//   - Cost  8 = 2^8  = 256 iterations     (~15 ms)
//   - Cost 10 = 2^10 = 1,024 iterations   (~70 ms  - RECOMMENDED DEFAULT)
//   - Cost 12 = 2^12 = 4,096 iterations   (~280 ms - HIGH SECURITY)
//   - Cost 14 = 2^14 = 16,384 iterations  (~1.2 s  - CRITICAL SYSTEMS)
//
// 🛡️ WHY IS THIS FUTURE-PROOF?
// Moore's Law states computing power doubles every ~2 years. With Bcrypt, as computers
// get faster, you don't need a new algorithm—you simply increment the cost factor!
// =============================================================================

const express = require('express');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5003;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Live Cost Factor Benchmark Runner
app.post('/api/bcrypt/benchmark', async (req, res) => {
  const { password = 'Secur3Password!' } = req.body;
  const roundsToTest = [8, 10, 12];
  const benchmarkResults = [];

  for (const rounds of roundsToTest) {
    const start = performance.now();
    const hash = await bcrypt.hash(password, rounds);
    const timeMs = (performance.now() - start).toFixed(2);

    // Parse the anatomy of the hash
    const parts = hash.split('$');
    const cost = parts[2];
    const saltAndDigest = parts[3];
    const salt = saltAndDigest.substring(0, 22);
    const digest = saltAndDigest.substring(22);

    benchmarkResults.push({
      costFactor: Number(rounds),
      iterations: Math.pow(2, rounds),
      timeTakenMs: Number(timeMs),
      fullHash: hash,
      anatomy: {
        algorithm: parts[1],
        cost: cost,
        salt: salt,
        digest: digest
      }
    });
  }

  res.json({
    testPassword: password,
    results: benchmarkResults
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
  <title>Level 3: Bcrypt Anatomy & Cost Factors</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #ec4899;
      --primary-hover: #db2777;
      --accent: #38bdf8;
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

    /* Hash Anatomy Breakdown Card */
    .anatomy-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
      margin-bottom: 24px;
    }
    .hash-display {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.05rem;
      background: #050811;
      border: 1px solid var(--border);
      padding: 16px;
      border-radius: 10px;
      margin-bottom: 16px;
      word-break: break-all;
    }
    .seg-algo { color: #f43f5e; font-weight: bold; }
    .seg-cost { color: #f59e0b; font-weight: bold; }
    .seg-salt { color: #38bdf8; font-weight: bold; }
    .seg-hash { color: #10b981; font-weight: bold; }

    .legend-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      font-size: 0.85rem;
    }
    .legend-item {
      background: #1f2937;
      padding: 10px;
      border-radius: 8px;
    }

    button {
      padding: 11px 18px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      background: var(--primary);
      color: white;
      transition: all 0.2s;
    }
    button:hover { background: var(--primary-hover); }

    .benchmark-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      font-size: 0.88rem;
    }
    .benchmark-table th, .benchmark-table td {
      padding: 12px 14px;
      border: 1px solid var(--border);
      text-align: left;
    }
    .benchmark-table th { background: #1f2937; color: var(--text); }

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
    <span class="badge">Level 3: Bcrypt Anatomy</span>
    <h1>Bcrypt Hash Anatomy & Cost Factor Scaling</h1>
    <p class="lead">Inspect the 4 segments of a Bcrypt hash string and benchmark how exponential cost factors prevent brute-force attacks.</p>

    <!-- Hash Anatomy Visualizer -->
    <div class="anatomy-card">
      <h2 style="font-size: 1.15rem; margin-bottom: 12px;">Bcrypt Hash String Anatomy:</h2>
      <div class="hash-display">
        <span class="seg-algo">$2a$</span><span class="seg-cost">10$</span><span class="seg-salt">N9qo8uLOickgx2ZMRZoMye</span><span class="seg-hash">IjZAgcfl7p92ldGxad68LJZdL17lhWy</span>
      </div>
      <div class="legend-grid">
        <div class="legend-item" style="border-left: 3px solid #f43f5e;">
          <strong style="color: #f43f5e;">$2a$ (Algorithm)</strong>
          <p style="color: var(--text-muted); font-size: 0.78rem;">Identifies Bcrypt specification format.</p>
        </div>
        <div class="legend-item" style="border-left: 3px solid #f59e0b;">
          <strong style="color: #f59e0b;">10$ (Cost Factor)</strong>
          <p style="color: var(--text-muted); font-size: 0.78rem;">2^10 = 1,024 hashing iterations.</p>
        </div>
        <div class="legend-item" style="border-left: 3px solid #38bdf8;">
          <strong style="color: #38bdf8;">Salt (22 chars)</strong>
          <p style="color: var(--text-muted); font-size: 0.78rem;">128-bit random salt in Radix-64.</p>
        </div>
        <div class="legend-item" style="border-left: 3px solid #10b981;">
          <strong style="color: #10b981;">Digest (31 chars)</strong>
          <p style="color: var(--text-muted); font-size: 0.78rem;">The final resulting password hash.</p>
        </div>
      </div>
    </div>

    <!-- Live Cost Factor Benchmark -->
    <div class="anatomy-card">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
        <h2 style="font-size: 1.15rem;">Live Cost Factor (Salt Rounds) Benchmark:</h2>
        <button onclick="runBenchmark()">⚡ Run Benchmark on This Machine</button>
      </div>
      <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">
        Notice how increasing the salt rounds by 2 quadruples the time taken (exponential 2^N scale):
      </p>
      <table class="benchmark-table">
        <thead>
          <tr>
            <th>Cost Factor</th>
            <th>Hashing Iterations (2^N)</th>
            <th>Duration (ms)</th>
            <th>Sample Hash</th>
          </tr>
        </thead>
        <tbody id="benchmarkBody">
          <tr><td colspan="4" style="text-align: center; color: var(--text-muted);">Click "Run Benchmark" above to test your CPU speed...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Bcrypt Cost Factor:</h3>
      <p><strong>Question:</strong> "What is the cost factor in Bcrypt, why is it exponential, and what value should you use in production?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "The cost factor (salt rounds) determines how many iterations of the Blowfish key expansion algorithm are performed. It is exponential (2^cost), so cost 10 performs 1,024 iterations while cost 12 performs 4,096 iterations (4 times slower). The goal is to make hashing slow enough that brute-force guessing is impossible for attackers, but fast enough that legitimate users don't notice lag. In production, <strong>10 to 12 rounds (~100ms - 250ms)</strong> is the industry standard balance between user experience and security."
      </p>
    </div>
  </div>

  <script>
    async function runBenchmark() {
      const tbody = document.getElementById('benchmarkBody');
      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #38bdf8;">Running benchmark across cost factors... Please wait...</td></tr>';

      const res = await fetch('/api/bcrypt/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'BenchmarkSecret123!' })
      });
      const data = await res.json();
      tbody.innerHTML = '';

      data.results.forEach(r => {
        const row = document.createElement('tr');
        row.innerHTML = 
          '<td><strong>Rounds ' + r.costFactor + '</strong></td>' +
          '<td>' + r.iterations.toLocaleString() + ' iterations</td>' +
          '<td><span style="color: #38bdf8; font-weight: bold;">' + r.timeTakenMs + ' ms</span></td>' +
          '<td><code style="font-size: 0.75rem; color: #94a3b8;">' + r.fullHash.substring(0, 30) + '...</code></td>';
        tbody.appendChild(row);
      });
    }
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
    console.log(`🟠 LEVEL 3: Bcrypt Cost Factor & Anatomy Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to inspect hash anatomy & benchmark rounds`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
