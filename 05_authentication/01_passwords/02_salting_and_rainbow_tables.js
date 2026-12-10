// =============================================================================
// 🟡 LEVEL 2: Salting & Rainbow Table Attack Prevention
// =============================================================================
//
// 🧠 WHAT IS A RAINBOW TABLE?
// -----------------------------------------------------------------------------
// A Rainbow Table is a massive precomputed lookup table created by hackers.
// It maps billions of common passwords to their corresponding hash outputs:
//   "password123"  ──►  "ef92b778bafe771e89245b89ecbc08a44a4e166c06659911..."
//   "admin123"     ──►  "0192023a7bbd73250516f069df18b500..."
//
// If you hash passwords WITHOUT a unique salt:
//   1. Every user who chooses "password123" has the EXACT SAME hash in your database!
//   2. An attacker doesn't need to crack each password individually. They just look up
//      the hash in their rainbow table and get the plaintext in 1 millisecond!
//
// 🛡️ WHAT IS A SALT?
// -----------------------------------------------------------------------------
// A Salt is a cryptographically random string generated uniquely for EACH user.
// Before hashing, the salt is prepended or appended to the password:
//   `hash(password + uniqueSalt)`
//
// 🌟 THE RESULT:
// Even if 1,000,000 users all choose "password123":
//   - User Alice: salt = "8f3a..." ──► Hash = "$2a$10$abc..."
//   - User Bob:   salt = "9c2d..." ──► Hash = "$2a$10$xyz..."
// Every single user gets a completely unique hash!
// Rainbow tables become 100% USELESS because attackers would have to precompute
// a separate table for every possible random salt!
// =============================================================================

const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5002;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Precomputed mock rainbow table for demonstration
const mockRainbowTable = {
  'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911f607d83079dbf582': 'password123',
  '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9': 'admin123',
  '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8': 'password'
};

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Demonstrate Same Password Hashed Twice (Unsalted SHA-256 vs Salted Bcrypt)
app.post('/api/salt/compare-users', async (req, res) => {
  const { password = 'password123' } = req.body;

  // Unsalted SHA-256 for Alice & Bob
  const shaAlice = crypto.createHash('sha256').update(password).digest('hex');
  const shaBob = crypto.createHash('sha256').update(password).digest('hex');

  // Salted Bcrypt for Alice & Bob (Bcrypt generates a unique salt each time automatically)
  const bcryptAlice = await bcrypt.hash(password, 10);
  const bcryptBob = await bcrypt.hash(password, 10);

  res.json({
    passwordUsed: password,
    unsaltedSha256: {
      aliceHash: shaAlice,
      bobHash: shaBob,
      areHashesIdentical: (shaAlice === shaBob),
      rainbowVulnerable: true,
      explanation: 'Without salting, identical passwords produce identical hashes! An attacker cracking Alice instantly compromises Bob.'
    },
    saltedBcrypt: {
      aliceHash: bcryptAlice,
      bobHash: bcryptBob,
      areHashesIdentical: (bcryptAlice === bcryptBob),
      rainbowVulnerable: false,
      explanation: 'With salting, identical passwords produce completely different hashes! Rainbow table lookups fail completely.'
    }
  });
});

// Test Rainbow Table Lookup
app.post('/api/salt/rainbow-lookup', (req, res) => {
  const { hash } = req.body;

  if (mockRainbowTable[hash]) {
    res.json({
      cracked: true,
      crackedPassword: mockRainbowTable[hash],
      message: '💥 HASH CRACKED! Found in Rainbow Table lookup in 0.05ms!'
    });
  } else {
    res.json({
      cracked: false,
      message: '🛡️ Hash NOT found in Rainbow Table. Salted hashes resist precomputed lookup tables.'
    });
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
  <title>Level 2: Salting & Rainbow Table Defense</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #f59e0b;
      --primary-hover: #d97706;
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
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #fbbf24, #f97316);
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

    .hash-display {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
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
    <span class="badge">Level 2: Salting & Rainbow Tables</span>
    <h1>Salting & Rainbow Table Attack Prevention</h1>
    <p class="lead">See what happens when two different users choose the exact same password with and without cryptographic salts.</p>

    <div style="margin-bottom: 20px;">
      <button onclick="compareUsers()">⚡ Simulate Alice & Bob Registering With Same Password ("password123")</button>
    </div>

    <div class="grid">
      <!-- Unsalted Card -->
      <div class="card" style="border-top: 3px solid #ef4444;">
        <h2 style="color: #f87171;"><span>❌</span> Without Salt (Raw SHA-256)</h2>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Alice's Hash:</div>
        <div class="hash-display" id="shaAliceHash">-</div>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Bob's Hash:</div>
        <div class="hash-display" id="shaBobHash">-</div>
        <div id="shaVerdict" style="color: #f87171; font-size: 0.82rem; font-weight: 600;"></div>
      </div>

      <!-- Salted Card -->
      <div class="card" style="border-top: 3px solid #10b981;">
        <h2 style="color: #34d399;"><span>🛡️</span> With Salt (Bcrypt)</h2>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Alice's Hash (Unique Salt A):</div>
        <div class="hash-display" id="bcryptAliceHash">-</div>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Bob's Hash (Unique Salt B):</div>
        <div class="hash-display" id="bcryptBobHash">-</div>
        <div id="bcryptVerdict" style="color: #34d399; font-size: 0.82rem; font-weight: 600;"></div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Explaining Salting:</h3>
      <p><strong>Question:</strong> "What is a salt, and what specific attack does it prevent?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "A salt is a cryptographically random string generated uniquely for each user and combined with their password before hashing. It solves two critical security vulnerabilities:
        1. <strong>Identical Password Mapping:</strong> Without a salt, two users with the password 'password123' have the exact same hash, revealing to attackers that they share passwords.
        2. <strong>Rainbow Table Attacks:</strong> A rainbow table is a precomputed dictionary of millions of plaintext passwords and their hashes. Because a random salt makes every hash unique, an attacker cannot use precomputed tables and must compute hashes individually for each user, making mass dictionary attacks impossible."
      </p>
    </div>
  </div>

  <script>
    async function compareUsers() {
      const res = await fetch('/api/salt/compare-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'password123' })
      });
      const data = await res.json();

      document.getElementById('shaAliceHash').innerText = data.unsaltedSha256.aliceHash;
      document.getElementById('shaBobHash').innerText = data.unsaltedSha256.bobHash;
      document.getElementById('shaVerdict').innerText = '⚠️ ARE HASHES IDENTICAL? YES! Cracking Alice immediately exposes Bob.';

      document.getElementById('bcryptAliceHash').innerText = data.saltedBcrypt.aliceHash;
      document.getElementById('bcryptBobHash').innerText = data.saltedBcrypt.bobHash;
      document.getElementById('bcryptVerdict').innerText = '🛡️ ARE HASHES IDENTICAL? NO! Each user has a unique random salt.';
    }

    compareUsers();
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
    console.log(`🟡 LEVEL 2: Salting & Rainbow Table Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to see how unique salts prevent rainbow tables`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
