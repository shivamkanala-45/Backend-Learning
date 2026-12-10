// =============================================================================
// 🟢 LEVEL 1: Hashing vs Encryption & The Danger of Fast Hashes
// =============================================================================
//
// ⚠️ THE CARDINAL RULE: NEVER STORE PASSWORDS IN PLAINTEXT!
// -----------------------------------------------------------------------------
// If your database is ever leaked, breached, or dumped online:
//   - Storing plaintext = Every user's password is stolen immediately.
//   - Storing hashes    = Attackers only see scrambled mathematical signatures.
//
// 🧠 HASHING vs ENCRYPTION:
// -----------------------------------------------------------------------------
// | Feature        | Encryption (Two-Way)         | Hashing (One-Way)            |
// |----------------|------------------------------|------------------------------|
// | Direction      | Reversible (Decrypt with key)| IRREVERSIBLE ("One-way trapdoor")|
// | Purpose        | Confidentiality in transit   | Integrity & Password storage |
// | Recovery       | Decrypt using Secret Key     | Impossible to reverse        |
// | Use Cases      | Credit cards, private chat   | Passwords, file checksums    |
//
// ⚠️ WHY ARE MD5 & SHA-256 UNSAFE FOR PASSWORDS?
// -----------------------------------------------------------------------------
// MD5 and SHA-256 are FAST cryptographic hashes designed for checksums and speed.
// A modern $500 GPU can compute OVER 10 BILLION SHA-256 hashes EVERY SECOND!
//
// If an attacker steals your database containing SHA-256 hashes, they can brute-force
// 8-character alphanumeric passwords in minutes!
//
// For passwords, you need an INTENTIONALLY SLOW algorithm like Bcrypt, Scrypt, or Argon2!
// =============================================================================

const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Comparison Endpoints
// -----------------------------------------------------------------------------

// Compare Hashing Algorithms in real-time
app.post('/api/compare-hashes', async (req, res) => {
  const { password = 'mySecretPassword123' } = req.body;

  // 1. Plaintext
  const plain = {
    algorithm: 'Plaintext (No Security)',
    output: password,
    timeMs: '0.000 ms',
    isReversible: true,
    verdict: 'FATAL VULNERABILITY: Plaintext passwords expose all user accounts in any breach.'
  };

  // 2. Fast Hash: MD5 (Completely broken)
  const md5Start = performance.now();
  const md5Hash = crypto.createHash('md5').update(password).digest('hex');
  const md5Time = (performance.now() - md5Start).toFixed(4);
  const md5 = {
    algorithm: 'MD5 (Fast Hash - Obsolete)',
    output: md5Hash,
    timeMs: `${md5Time} ms`,
    isReversible: false,
    verdict: 'BROKEN: Crackable in seconds via precomputed rainbow tables.'
  };

  // 3. Fast Hash: SHA-256 (Fast Checksum)
  const shaStart = performance.now();
  const shaHash = crypto.createHash('sha256').update(password).digest('hex');
  const shaTime = (performance.now() - shaStart).toFixed(4);
  const sha = {
    algorithm: 'SHA-256 (Fast Checksum Hash)',
    output: shaHash,
    timeMs: `${shaTime} ms`,
    isReversible: false,
    verdict: 'UNSAFE FOR PASSWORDS: GPUs can guess 10+ billion SHA-256 hashes per second.'
  };

  // 4. Slow Key-Stretching Hash: Bcrypt (10 rounds)
  const bcryptStart = performance.now();
  const bcryptHash = await bcrypt.hash(password, 10);
  const bcryptTime = (performance.now() - bcryptStart).toFixed(2);
  const bcryptData = {
    algorithm: 'Bcrypt (Slow Password Hash - 10 Rounds)',
    output: bcryptHash,
    timeMs: `${bcryptTime} ms`,
    isReversible: false,
    verdict: 'INDUSTRY STANDARD: Intentionally CPU-intensive to thwart brute-force attacks.'
  };

  res.json({
    inputPassword: password,
    comparisons: [plain, md5, sha, bcryptData]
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
  <title>Level 1: Hashing vs Encryption</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #10b981;
      --primary-hover: #059669;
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
      background: linear-gradient(135deg, #34d399, #06b6d4);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .input-box {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 24px;
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
    }
    input {
      flex: 1;
      min-width: 260px;
      padding: 11px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #090d16;
      color: var(--text);
      font-size: 1rem;
      outline: none;
    }
    input:focus { border-color: var(--primary); }

    button {
      padding: 11px 20px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.92rem;
      cursor: pointer;
      background: var(--primary);
      color: #000;
      transition: all 0.2s;
    }
    button:hover { background: var(--primary-hover); }

    .results-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .res-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .res-card strong { font-size: 0.95rem; margin-bottom: 4px; display: block; }
    .res-card .time { font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; color: #38bdf8; margin-bottom: 8px; }
    .res-card .hash {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      background: #050811;
      padding: 8px;
      border-radius: 6px;
      word-break: break-all;
      margin-bottom: 8px;
      color: #e2e8f0;
    }
    .res-card .verdict { font-size: 0.78rem; color: var(--text-muted); }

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
    <span class="badge">Level 1: Fundamentals</span>
    <h1>Hashing vs Encryption & The Fast Hash Flaw</h1>
    <p class="lead">Understand why passwords must be hashed rather than encrypted, and why fast checksum algorithms like SHA-256 are dangerous.</p>

    <!-- Interactive Input Bar -->
    <div class="input-box">
      <input type="text" id="pwdInput" value="superSecretPassword123" placeholder="Type a password to hash...">
      <button onclick="runHashComparison()">⚡ Compare Algorithms</button>
    </div>

    <!-- Algorithm Comparison Grid -->
    <div class="results-grid" id="comparisonGrid">
      <!-- Populated dynamically -->
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Hashing vs Encryption:</h3>
      <p><strong>Question:</strong> "Why should passwords be hashed rather than encrypted, and why shouldn't we use SHA-256?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Encryption is a two-way function that can be reversed with a secret key. If the key is leaked, all passwords are compromised. Hashing is a one-way mathematical trapdoor where the original password can never be decrypted. However, fast hashes like SHA-256 or MD5 are dangerous for passwords because modern hardware can compute over 10 billion hashes per second, making brute-force and rainbow table attacks trivial. Password algorithms like Bcrypt and Scrypt are intentionally slow and memory-intensive (key stretching), making brute-force cracking mathematically infeasible."
      </p>
    </div>
  </div>

  <script>
    async function runHashComparison() {
      const password = document.getElementById('pwdInput').value;
      const res = await fetch('/api/compare-hashes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      const grid = document.getElementById('comparisonGrid');
      grid.innerHTML = '';

      data.comparisons.forEach(item => {
        const div = document.createElement('div');
        div.className = 'res-card';
        div.innerHTML = 
          '<div>' +
            '<strong>' + item.algorithm + '</strong>' +
            '<div class="time">⏱️ Compute Time: ' + item.timeMs + '</div>' +
            '<div class="hash">' + item.output + '</div>' +
          '</div>' +
          '<div class="verdict">' + item.verdict + '</div>';
        grid.appendChild(div);
      });
    }

    runHashComparison();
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
    console.log(`🟢 LEVEL 1: Hashing vs Encryption Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to compare Plaintext vs MD5 vs SHA256 vs Bcrypt`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
