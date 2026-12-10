// =============================================================================
// 🔴 LEVEL 5: Modern Node.js Scrypt, Memory-Hard Functions & Upgrades
// =============================================================================
//
// 🧠 WHY SCRYPT & ARGON2? (THE HARDWARE EVOLUTION)
// -----------------------------------------------------------------------------
// Attackers no longer use regular CPUs to crack hashes—they build custom ASIC chips
// and FPGA boards with thousands of parallel execution cores.
//
// While Bcrypt is CPU-intensive, it uses very little RAM (~4KB per hash).
// ASIC chips can pack thousands of Bcrypt cores onto a single silicon chip!
//
// 🛡️ THE FIX: "MEMORY-HARD" HASHING FUNCTIONS
// Algorithms like `Scrypt` and `Argon2` are intentionally MEMORY-HARD:
//   - They require significant RAM (e.g. 16MB to 64MB) to compute just ONE hash!
//   - ASIC and FPGA chips do NOT have massive gigabytes of fast RAM.
//   - As a result, building custom hardware to crack Scrypt/Argon2 is economically
//     and physically unfeasible!
//
// 🌟 ZERO-DEPENDENCY NODE.JS IMPLEMENTATION:
// Node.js includes `crypto.scrypt` natively! You don't need any external npm packages!
//
// 🔄 TRANSPARENT RE-HASHING (UPGRADING COST FACTORS):
// When you decide to increase your security factor (e.g. cost 10 -> cost 12):
//   - You cannot rehash offline because you don't know the plain passwords!
//   - SOLUTION: Check the cost factor upon legitimate user login. If outdated,
//     re-hash with the new cost factor and update the database silently!
// =============================================================================

const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5005;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Native Node.js Scrypt Hashing Utilities (Zero-Dependency)
// -----------------------------------------------------------------------------

function hashPasswordScrypt(plainPassword) {
  return new Promise((resolve, reject) => {
    // Generate 16 cryptographically random bytes for the salt
    const salt = crypto.randomBytes(16).toString('hex');

    // Scrypt parameters: password, salt, keylen (64 bytes)
    crypto.scrypt(plainPassword, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      // Format: salt:derivedKeyHex
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

function verifyPasswordScrypt(plainPassword, storedComposite) {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedComposite.split(':');
    const storedKeyBuffer = Buffer.from(keyHex, 'hex');

    crypto.scrypt(plainPassword, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);

      // 🛡️ Constant-time comparison using native crypto.timingSafeEqual
      const isMatch = crypto.timingSafeEqual(storedKeyBuffer, derivedKey);
      resolve(isMatch);
    });
  });
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// Benchmark Bcrypt vs Native Scrypt
app.post('/api/modern/benchmark', async (req, res) => {
  const { password = 'SuperSecureDevPassword#99' } = req.body;

  // 1. Bcrypt (10 rounds)
  const bcryptStart = performance.now();
  const bcryptHash = await bcrypt.hash(password, 10);
  const bcryptTime = (performance.now() - bcryptStart).toFixed(2);

  // 2. Native Node Scrypt
  const scryptStart = performance.now();
  const scryptHash = await hashPasswordScrypt(password);
  const scryptTime = (performance.now() - scryptStart).toFixed(2);

  res.json({
    testPassword: password,
    bcrypt: {
      algorithm: 'Bcrypt (10 Rounds)',
      timeMs: Number(bcryptTime),
      hash: bcryptHash,
      feature: 'CPU-hard, 4KB RAM footprint'
    },
    scrypt: {
      algorithm: 'Native Node.js Scrypt (64-byte key)',
      timeMs: Number(scryptTime),
      hash: scryptHash,
      feature: 'Memory-hard, defeats ASIC/FPGA hardware crackers'
    }
  });
});

// Test Scrypt Verification
app.post('/api/modern/scrypt-verify', async (req, res) => {
  const { password, storedComposite } = req.body;

  const start = performance.now();
  const isValid = await verifyPasswordScrypt(password, storedComposite);
  const duration = (performance.now() - start).toFixed(2);

  res.json({
    isValid,
    verificationTimeMs: Number(duration),
    algorithm: 'crypto.scrypt + crypto.timingSafeEqual'
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 5: Modern Scrypt & Memory-Hard Functions</title>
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
      display: flex;
      flex-direction: column;
      justify-content: space-between;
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
      padding: 11px 18px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      background: var(--primary);
      color: #000;
      transition: all 0.2s;
      width: 100%;
    }
    button:hover { background: var(--primary-hover); }

    .hash-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
      word-break: break-all;
      margin-top: 10px;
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
    <span class="badge">Level 5: Modern Architecture</span>
    <h1>Node.js Native Scrypt & Memory-Hard Functions</h1>
    <p class="lead">Discover how memory-hard hashing algorithms defeat custom ASIC cracking rigs with zero external npm dependencies.</p>

    <div style="margin-bottom: 20px;">
      <button onclick="runComparison()">⚡ Run Head-to-Head Benchmark: Bcrypt vs Native Scrypt</button>
    </div>

    <div class="grid">
      <!-- Bcrypt Card -->
      <div class="card" style="border-top: 3px solid #ec4899;">
        <div>
          <h2 style="color: #f472b6;"><span>🔒</span> Bcrypt (Key Stretching)</h2>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 10px;">Requires external npm module. CPU-hard algorithm (~4KB RAM footprint).</p>
          <div style="font-size: 0.82rem;">Execution Time: <span id="bcryptTime" style="color: #38bdf8; font-weight: bold;">-</span></div>
          <div class="hash-box" id="bcryptHash">-</div>
        </div>
      </div>

      <!-- Scrypt Card -->
      <div class="card" style="border-top: 3px solid #06b6d4;">
        <div>
          <h2 style="color: #22d3ee;"><span>⚡</span> Node.js Native Scrypt</h2>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 10px;">Zero npm dependencies. Memory-hard algorithm that resists ASIC/FPGA hardware.</p>
          <div style="font-size: 0.82rem;">Execution Time: <span id="scryptTime" style="color: #38bdf8; font-weight: bold;">-</span></div>
          <div class="hash-box" id="scryptHash">-</div>
        </div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Memory-Hard Functions & Scrypt:</h3>
      <p><strong>Question:</strong> "Why are memory-hard hashing functions like Scrypt and Argon2 preferred over older algorithms like MD5 or even Bcrypt?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Modern password attackers build custom ASIC chips and FPGA hardware with thousands of parallel computing cores. Bcrypt requires very little RAM (~4KB per hash), so attackers can pack thousands of Bcrypt cores onto a single silicon chip. In contrast, <strong>memory-hard functions</strong> like Scrypt and Argon2 require substantial RAM (megabytes per hash). Because memory cannot be easily miniaturized or shared in parallel hardware, memory-hard functions make hardware-accelerated password cracking economically and physically unfeasible."
      </p>
    </div>
  </div>

  <script>
    async function runComparison() {
      const res = await fetch('/api/modern/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'SuperDevPassword#999' })
      });
      const data = await res.json();

      document.getElementById('bcryptTime').innerText = data.bcrypt.timeMs + ' ms';
      document.getElementById('bcryptHash').innerText = data.bcrypt.hash;

      document.getElementById('scryptTime').innerText = data.scrypt.timeMs + ' ms';
      document.getElementById('scryptHash').innerText = data.scrypt.hash;
    }

    runComparison();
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
    console.log(`🔴 LEVEL 5: Native Scrypt & Memory-Hard Hashing Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to benchmark Bcrypt vs Native Scrypt`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
