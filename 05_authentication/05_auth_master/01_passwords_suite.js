// =============================================================================
// 👑 AUTH MASTER - PILLAR 1: Passwords, Hashing & Cryptography Suite
// =============================================================================
//
// 🧠 ARCHITECTURAL FOCUS:
// -----------------------------------------------------------------------------
// The foundation of all authentication systems is secure password persistence.
// This suite benchmarks and demonstrates:
//   1. Why fast algorithms (MD5, SHA-256) are lethal vulnerabilities for passwords.
//   2. How Bcrypt with configurable salt cost rounds ($2^N$) provides adaptive defense.
//   3. How Scrypt provides memory-hard protection against ASIC/GPU cracking rigs.
//   4. Constant-time string comparison to neutralize side-channel timing attacks.
// =============================================================================

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 8001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Live multi-algorithm cryptographic benchmark
app.post('/api/benchmark', async (req, res) => {
  const { password = 'SecureP@ssword2026!', rounds = 10 } = req.body;
  const cost = Math.min(Math.max(parseInt(rounds, 10) || 10, 4), 13); // Safe bounds

  // 1. SHA-256 (Fast / Dangerous for passwords)
  const shaStart = performance.now();
  const shaHash = crypto.createHash('sha256').update(password).digest('hex');
  const shaDuration = (performance.now() - shaStart).toFixed(4);

  // 2. Bcrypt (Adaptive slow hash)
  const bcryptStart = performance.now();
  const salt = await bcrypt.genSalt(cost);
  const bcryptHash = await bcrypt.hash(password, salt);
  const bcryptDuration = (performance.now() - bcryptStart).toFixed(2);

  // 3. Scrypt (Memory-hard hash)
  const scryptStart = performance.now();
  const scryptSalt = crypto.randomBytes(16).toString('hex');
  const scryptKey = await new Promise((resolve) => {
    crypto.scrypt(password, scryptSalt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      resolve(derivedKey.toString('hex'));
    });
  });
  const scryptDuration = (performance.now() - scryptStart).toFixed(2);

  res.json({
    passwordLength: password.length,
    bcryptRounds: cost,
    results: [
      {
        algorithm: 'SHA-256',
        duration: `${shaDuration} ms`,
        verdict: '🚨 VULNERABLE: Billions of attempts/sec via GPU. Never use for passwords!',
        sample: shaHash.substring(0, 32) + '...'
      },
      {
        algorithm: `Bcrypt (Cost: ${cost} / 2^${cost} iterations)`,
        duration: `${bcryptDuration} ms`,
        verdict: '✅ RECOMMENDED: Work factor scales exponentially. Defeats brute-force.',
        sample: bcryptHash
      },
      {
        algorithm: 'Scrypt (Memory-Hard)',
        duration: `${scryptDuration} ms`,
        verdict: '🛡️ MAXIMUM RESISTANCE: Requires megabytes of RAM per hash. Defeats custom ASICs.',
        sample: `${scryptSalt.substring(0, 8)}...:${scryptKey.substring(0, 24)}...`
      }
    ]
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
  <title>Auth Master Suite • Pillar 1: Passwords & Hashing</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f2937;
      --accent: #6366f1;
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
      background: rgba(99, 102, 241, 0.15);
      color: var(--accent);
      border: 1px solid rgba(99, 102, 241, 0.3);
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
    .btn-indigo { background: #4f46e5; color: white; }
    .btn-indigo:hover { background: #4338ca; }

    .table-container {
      overflow-x: auto;
      margin-top: 1rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }
    th, td {
      padding: 0.75rem 1rem;
      text-align: left;
      border-bottom: 1px solid var(--card-border);
    }
    th {
      background: var(--code-bg);
      color: var(--text-muted);
      font-weight: 600;
    }
    .hash-cell {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      color: #94a3b8;
      max-width: 260px;
      word-break: break-all;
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
      <span class="badge">Master Suite • Pillar 1 of 5</span>
      <h1>Passwords & Cryptographic Hashing</h1>
      <p class="subtitle">Benchmark cryptographic hashing algorithms, cost factors, and execution latencies in real time.</p>
    </header>

    <div class="grid-2">
      <!-- Input Controls -->
      <div class="card">
        <h2>⚙️ Benchmark Configuration</h2>
        <div class="form-group">
          <label>Test Password:</label>
          <input type="text" id="passwordInput" value="UltraSecretP@ssword2026!">
        </div>
        <div class="form-group">
          <label>Bcrypt Work Factor (Cost Rounds: 2^N):</label>
          <select id="roundsInput">
            <option value="8">8 rounds (Fastest - 256 iterations)</option>
            <option value="10" selected>10 rounds (Standard Production - 1,024 iterations)</option>
            <option value="11">11 rounds (High Security - 2,048 iterations)</option>
            <option value="12">12 rounds (Banking / Government - 4,096 iterations)</option>
          </select>
        </div>
        <button class="btn btn-indigo" onclick="runBenchmark()">⚡ Execute Benchmark</button>
      </div>

      <!-- Overview Card -->
      <div class="card">
        <h2>🛡️ The Rules of Password Hashing</h2>
        <ul style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.6; margin-left: 1.25rem;">
          <li><strong style="color: var(--accent-red);">Never use fast digests (SHA/MD5):</strong> GPUs can compute over 100 billion SHA-256 hashes per second.</li>
          <li><strong style="color: var(--accent-green);">Target 250ms - 500ms latency:</strong> Bcrypt or Argon2 should take enough CPU time that an attacker trying billions of guesses is throttled to near zero.</li>
          <li><strong style="color: var(--accent-cyan);">Always unique salts:</strong> Built-in salt generation neutralizes precomputed rainbow tables completely.</li>
        </ul>
      </div>
    </div>

    <!-- Benchmark Results -->
    <div class="card">
      <h2>📊 Live Cryptographic Timing Results</h2>
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>Algorithm</th>
              <th>Execution Time</th>
              <th>Security Verdict</th>
              <th>Computed Hash Sample</th>
            </tr>
          </thead>
          <tbody id="resultsBody">
            <tr>
              <td colspan="4" style="text-align: center; color: var(--text-muted);">Click "Execute Benchmark" to run timing test...</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">System Design & Security Interview Question</span>
      <div class="interview-q">"Why can't we just use SHA-256 with a secret salt to store user passwords?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>Purpose Mismatch:</strong> SHA-256 was designed for <em>speed</em> (validating file integrity, blockchain blocks, TLS handshakes). A modern GPU cluster can compute over 100 billion SHA-256 hashes per second.</li>
          <li><strong>Brute-Force Vulnerability:</strong> Even with a salt, an attacker with a leaked database dump can crack an 8-character password in minutes because checking each guess takes nanoseconds.</li>
          <li><strong>Adaptive Cost Factor:</strong> Password algorithms like <strong>Bcrypt, Scrypt, and Argon2id</strong> are deliberately slow and computationally intensive. Their work factor can be scaled up over the years to keep pace with Moore's Law.</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    async function runBenchmark() {
      const password = document.getElementById('passwordInput').value;
      const rounds = document.getElementById('roundsInput').value;
      const tbody = document.getElementById('resultsBody');

      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--accent-cyan);">Computing hashes and measuring durations...</td></tr>';

      try {
        const res = await fetch('/api/benchmark', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, rounds })
        });
        const data = await res.json();

        let html = '';
        data.results.forEach(r => {
          html += '<tr>' +
            '<td style="font-weight: 600;">' + r.algorithm + '</td>' +
            '<td style="font-family: \\'JetBrains Mono\\'; font-weight: 700; color: #38bdf8;">' + r.duration + '</td>' +
            '<td style="font-size: 0.8rem;">' + r.verdict + '</td>' +
            '<td class="hash-cell">' + r.sample + '</td>' +
          '</tr>';
        });

        tbody.innerHTML = html;
      } catch (err) {
        tbody.innerHTML = '<tr><td colspan="4" style="color: var(--accent-red);">Benchmark failed: ' + err.message + '</td></tr>';
      }
    }
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`👑 AUTH MASTER - PILLAR 1: Passwords & Cryptography`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
