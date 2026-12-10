// =============================================================================
// 🟣 LEVEL 4: Password Verification, bcrypt.compare() & Timing Attacks
// =============================================================================
//
// 🧠 HOW DOES bcrypt.compare() WORK?
// -----------------------------------------------------------------------------
// When a user logs in, they send their plaintext password.
// The server retrieves the stored hash from the database:
//   `const isMatch = await bcrypt.compare(inputPassword, storedHash);`
//
// 🔍 How does bcrypt compare them if hashing is one-way and irreversible?
//   1. Bcrypt parses `storedHash` and extracts the original Salt and Cost Factor.
//   2. It hashes the candidate `inputPassword` using that EXACT SAME salt and cost!
//   3. It checks if the newly computed hash matches the stored hash.
//   4. If yes ──► Password is correct!
//
// ⏱️ WHAT IS A TIMING ATTACK?
// -----------------------------------------------------------------------------
// In standard JavaScript string comparison:
//   `"secretPassword" === "seXretPassword"`
// JavaScript compares character by character:
//   - 's' === 's'  (Match! Check next)
//   - 'e' === 'e'  (Match! Check next)
//   - 'c' === 'X'  (MISMATCH! Stop immediately and return false!)
//
// ⚠️ THE VULNERABILITY:
// Because execution aborts on the first mismatch, wrong guesses fail FASTER than
// guesses that get the first few letters right! An attacker sending thousands of
// requests can measure microsecond differences to crack passwords letter-by-letter!
//
// 🛡️ THE FIX: CONSTANT-TIME COMPARISON
// `bcrypt.compare()` compares strings in constant time (using algorithms like
// `crypto.timingSafeEqual`), ensuring the verification takes the exact same time
// regardless of where the mismatch occurs!
// =============================================================================

const express = require('express');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5004;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-Memory User Database
const usersDB = [];

// Seed an initial user for testing
(async () => {
  const hash = await bcrypt.hash('secretPass123', 10);
  usersDB.push({
    id: 1,
    username: 'alex_dev',
    email: 'alex@example.com',
    passwordHash: hash
  });
})();

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// REGISTER
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ success: false, error: 'All fields required' });
    }

    const exists = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      return res.status(409).json({ success: false, error: 'User already exists' });
    }

    const hash = await bcrypt.hash(password, 10);
    const newUser = {
      id: usersDB.length + 1,
      username,
      email: email.toLowerCase(),
      passwordHash: hash
    };
    usersDB.push(newUser);

    res.status(201).json({
      success: true,
      message: `User ${username} created! Password safely stored as Bcrypt hash.`,
      storedHash: newUser.passwordHash
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// LOGIN WITH CONSTANT-TIME VERIFICATION
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password required' });
    }

    const user = usersDB.find(u => u.email.toLowerCase() === email.toLowerCase());

    // 🛡️ Security Practice: Generic error message prevents username enumeration!
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    // Measure verification time
    const start = performance.now();
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    const timeTaken = (performance.now() - start).toFixed(2);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password',
        verificationTimeMs: Number(timeTaken)
      });
    }

    res.json({
      success: true,
      message: `Login successful! Welcome back ${user.username}.`,
      verificationTimeMs: Number(timeTaken),
      user: { id: user.id, username: user.username, email: user.email },
      securityNote: 'Verification performed with constant-time comparison to prevent timing attacks.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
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
  <title>Level 4: Password Verification & Timing Attacks</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #a855f7;
      --primary-hover: #9333ea;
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
      background: rgba(168, 85, 247, 0.15);
      color: #c084fc;
      border: 1px solid rgba(168, 85, 247, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #c084fc, #a855f7);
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
      width: 100%;
      padding: 11px 16px;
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

    .terminal-box {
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
    <span class="badge">Level 4: Verification & Attacks</span>
    <h1>Password Verification & Timing Attacks</h1>
    <p class="lead">Experience how <code>bcrypt.compare()</code> verifies candidate passwords against stored hashes using constant-time evaluation.</p>

    <div class="grid">
      <!-- Login Form Card -->
      <div class="card">
        <h2><span>🔑</span> Login Authentication Test</h2>
        <div style="margin-bottom: 12px;">
          <button style="background: #1f2937; color: var(--text); border: 1px solid var(--border); font-size: 0.8rem; padding: 6px;" onclick="fillPreseededAccount()">Fill Pre-seeded Account (alex@example.com / secretPass123)</button>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="loginEmail" value="alex@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="loginPassword" value="secretPass123">
        </div>
        <button onclick="doLogin()">🚀 Verify Password with bcrypt.compare()</button>
      </div>

      <!-- Verification Inspector Card -->
      <div class="card">
        <h2><span>🔍</span> Constant-Time Verification Inspector</h2>
        <div class="terminal-box" id="inspectOutput">// Click "Verify Password" to inspect server verification...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Password Verification & Timing Attacks:</h3>
      <p><strong>Question:</strong> "How does bcrypt.compare() work under the hood and what is a timing attack?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Because hashing is one-way, you cannot decrypt a stored hash to compare it. Instead, <code>bcrypt.compare()</code> extracts the salt and cost factor from the stored hash string, hashes the incoming candidate password with those identical parameters, and compares the hashes. To prevent <strong>Timing Attacks</strong>—where an attacker measures microsecond execution times because standard string equality (<code>===</code>) stops at the first mismatched letter—bcrypt uses constant-time comparison. This ensures the comparison always takes the exact same amount of time regardless of whether the password matches or where it differs."
      </p>
    </div>
  </div>

  <script>
    function fillPreseededAccount() {
      document.getElementById('loginEmail').value = 'alex@example.com';
      document.getElementById('loginPassword').value = 'secretPass123';
    }

    async function doLogin() {
      const email = document.getElementById('loginEmail').value;
      const password = document.getElementById('loginPassword').value;

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK (Match)' : '❌ ' + res.status + ' (Invalid)';

      document.getElementById('inspectOutput').innerText = 
        'STATUS: ' + statusText + '\\n' +
        'DURATION: ' + (data.verificationTimeMs ? data.verificationTimeMs + ' ms' : 'N/A') + '\\n\\n' +
        JSON.stringify(data, null, 2);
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
    console.log(`🟣 LEVEL 4: Password Verification & Timing Attacks Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test constant-time bcrypt.compare()`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
