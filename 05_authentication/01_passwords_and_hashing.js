// =============================================================================
// 🔐 STEP 22: Passwords & Hashing Master Hub
// =============================================================================
//
// 💡 MODULAR STEP-BY-STEP LEARNING FOLDER CREATED:
// -----------------------------------------------------------------------------
// This topic has been divided into 5 focused lessons with dedicated frontends in:
// `05_authentication/01_passwords/`
//
//   🟢 Level 1: 05_authentication/01_passwords/01_hashing_vs_encryption.js (npm run pass:1)
//   🟡 Level 2: 05_authentication/01_passwords/02_salting_and_rainbow_tables.js (npm run pass:2)
//   🟠 Level 3: 05_authentication/01_passwords/03_bcrypt_cost_factors.js (npm run pass:3)
//   🟣 Level 4: 05_authentication/01_passwords/04_password_verification_timing_attacks.js (npm run pass:4)
//   🔴 Level 5: 05_authentication/01_passwords/05_scrypt_and_argon2_modern.js (npm run pass:5)
//   📖 README:  05_authentication/01_passwords/README.md
//
// ⚠️ THE CARDINAL RULE OF SECURITY:
// NEVER, EVER store passwords in plain text! A single database leak would expose
// all your users' passwords across the internet.
//
// 🧠 KEY CONCEPTS:
// -----------------------------------------------------------------------------
// 1. Hashing vs Encryption:
//    - ENCRYPTION (Two-Way): Data is scrambled with a key and CAN be decrypted
//      back to plaintext. Good for messages, bad for passwords.
//    - HASHING (One-Way): A mathematical "trapdoor". You turn input into a fixed-length
//      hash, but you CANNOT reverse the hash back into the password!
//
// 2. Why NOT use MD5 or SHA-256 for passwords?
//    - MD5 / SHA-256 are FAST cryptographic hashes designed for checksums.
//    - A modern GPU can compute OVER 10 BILLION SHA-256 hashes PER SECOND!
//    - Attackers use "Rainbow Tables" (precomputed tables of billions of hashes)
//      to crack SHA-256 in milliseconds.
//
// 3. What is a SALT?
//    - A cryptographically random string generated uniquely for each user.
//    - It is appended to the password before hashing: hash(password + salt).
//    - Result: Even if 1,000 users have the password "secret123", every single user
//      gets a completely DIFFERENT hash in the database!
//    - Destroys Rainbow Tables completely.
//
// 4. What is Bcrypt & "Cost Factor" (Salt Rounds)?
//    - Bcrypt is intentionally SLOW and CPU-intensive (Key Stretching).
//    - Salt Rounds = 10 means 2^10 = 1,024 hashing rounds.
//    - Salt Rounds = 12 means 2^12 = 4,096 hashing rounds (4x slower).
//    - As computers get faster over the years, you simply increase the cost factor!
//
// 5. Bcrypt Hash Format Anatomy:
//    $2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
//    ├───┼──┼──────────────────────┼─────────────────────────────┤
//    │   │  │                      └─ Checksum / Hash (31 chars)
//    │   │  └─ 128-bit Salt in Base64 (22 chars)
//    │   └─ Cost Factor / Rounds (10 = 2^10 iterations)
//    └─ Algorithm Identifier (2a = bcrypt)
//
// 6. Timing Attacks:
//    - Comparing strings with `===` stops at the first mismatch (leaks timing info).
//    - `bcrypt.compare()` uses constant-time comparison to prevent timing attacks!
// =============================================================================

const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-Memory Database for demonstration
// In production, this would be PostgreSQL, MySQL, or MongoDB!
const usersDatabase = [];

// -----------------------------------------------------------------------------
// 1. Password Hashing Utility Functions
// -----------------------------------------------------------------------------

/**
 * Hash a plain password using Bcrypt
 * @param {string} plainPassword 
 * @param {number} saltRounds (Recommended: 10 to 12)
 */
async function hashPasswordBcrypt(plainPassword, saltRounds = 10) {
  // Step A: Generate a unique cryptographically secure salt
  // Step B: Hash the password combined with the salt
  const hash = await bcrypt.hash(plainPassword, saltRounds);
  return hash;
}

/**
 * Verify a plain password against the stored Bcrypt hash
 * @param {string} plainPassword 
 * @param {string} storedHash 
 */
async function verifyPasswordBcrypt(plainPassword, storedHash) {
  // bcrypt extracts the salt & cost factor from storedHash automatically,
  // hashes plainPassword with those exact parameters, and compares in constant time!
  return await bcrypt.compare(plainPassword, storedHash);
}

/**
 * Alternative: Node.js Native Crypto scrypt (Zero-dependency modern standard)
 */
function hashPasswordScrypt(plainPassword) {
  return new Promise((resolve, reject) => {
    // Generate 16 bytes salt
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(plainPassword, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      // Format: salt:derivedKey
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

function verifyPasswordScrypt(plainPassword, storedComposite) {
  return new Promise((resolve, reject) => {
    const [salt, key] = storedComposite.split(':');
    crypto.scrypt(plainPassword, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      // Use timingSafeEqual to avoid timing side-channel attacks
      const keyBuffer = Buffer.from(key, 'hex');
      const match = crypto.timingSafeEqual(keyBuffer, derivedKey);
      resolve(match);
    });
  });
}

// -----------------------------------------------------------------------------
// 2. API Endpoints
// -----------------------------------------------------------------------------

// REGISTER Endpoint
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password, saltRounds = 10 } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'username, email, and password are required'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters long'
      });
    }

    // Check if user already exists
    const existing = usersDatabase.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'A user with this email already exists'
      });
    }

    // Measure time taken to hash
    const start = performance.now();
    const hashedPassword = await hashPasswordBcrypt(password, parseInt(saltRounds, 10));
    const hashingDurationMs = (performance.now() - start).toFixed(2);

    // Parse the bcrypt string to inspect its components
    const parts = hashedPassword.split('$');
    const costFactor = parts[2];
    const saltAndHash = parts[3];
    const salt = saltAndHash.substring(0, 22);
    const rawHash = saltAndHash.substring(22);

    const newUser = {
      id: usersDatabase.length + 1,
      username,
      email: email.toLowerCase(),
      passwordHash: hashedPassword, // Store ONLY the hash!
      createdAt: new Date().toISOString()
    };

    usersDatabase.push(newUser);

    res.status(201).json({
      success: true,
      message: 'User registered successfully!',
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        storedHash: newUser.passwordHash
      },
      hashAnatomy: {
        algorithm: 'bcrypt (2a)',
        costFactor: `2^${costFactor} (${Math.pow(2, parseInt(costFactor, 10))} rounds)`,
        extractedSalt: salt,
        extractedChecksum: rawHash,
        hashingTimeTaken: `${hashingDurationMs} ms`
      },
      securityRule: 'The original password was never stored or logged anywhere!'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// LOGIN Endpoint
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'email and password are required'
      });
    }

    const user = usersDatabase.find(u => u.email.toLowerCase() === email.toLowerCase());

    // Security best practice: If user not found, don't immediately leak "User does not exist"
    // (Prevents username enumeration attacks)
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    // Verify plain password against stored bcrypt hash
    const start = performance.now();
    const isMatch = await verifyPasswordBcrypt(password, user.passwordHash);
    const verifyDurationMs = (performance.now() - start).toFixed(2);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password',
        verificationTime: `${verifyDurationMs} ms`
      });
    }

    res.json({
      success: true,
      message: `Welcome back, ${user.username}! Login successful.`,
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      verificationTime: `${verifyDurationMs} ms`,
      note: 'Verification was performed with constant-time comparison to prevent timing attacks.'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// BENCHMARK Endpoint: Compare Plain, SHA-256, Bcrypt Rounds (8, 10, 12), Scrypt
app.get('/api/benchmark', async (req, res) => {
  const testPassword = req.query.password || 'superSecretP@ssw0rd123!';
  const results = [];

  // 1. Plaintext (No security)
  results.push({
    algorithm: 'Plain Text (NO SECURITY)',
    timeTaken: '0.00 ms',
    hashSample: testPassword,
    securityLevel: 'FATAL VULNERABILITY',
    notes: 'Never store plain text passwords.'
  });

  // 2. SHA-256 (Fast hash - easily cracked)
  const shaStart = performance.now();
  const shaHash = crypto.createHash('sha256').update(testPassword).digest('hex');
  const shaDuration = (performance.now() - shaStart).toFixed(4);
  results.push({
    algorithm: 'SHA-256 (Fast Cryptographic Hash)',
    timeTaken: `${shaDuration} ms`,
    hashSample: shaHash,
    securityLevel: 'UNSAFE FOR PASSWORDS',
    notes: 'A GPU can guess 10+ billion SHA-256 hashes per second. Vulnerable to rainbow tables.'
  });

  // 3. Bcrypt Round 8
  const b8Start = performance.now();
  const b8Hash = await bcrypt.hash(testPassword, 8);
  const b8Duration = (performance.now() - b8Start).toFixed(2);
  results.push({
    algorithm: 'Bcrypt (8 rounds = 256 iterations)',
    timeTaken: `${b8Duration} ms`,
    hashSample: b8Hash,
    securityLevel: 'Moderate',
    notes: 'Fast on low-end servers, but relatively weak against modern GPUs.'
  });

  // 4. Bcrypt Round 10 (Standard Industry Default)
  const b10Start = performance.now();
  const b10Hash = await bcrypt.hash(testPassword, 10);
  const b10Duration = (performance.now() - b10Start).toFixed(2);
  results.push({
    algorithm: 'Bcrypt (10 rounds = 1,024 iterations) [STANDARD]',
    timeTaken: `${b10Duration} ms`,
    hashSample: b10Hash,
    securityLevel: 'STRONG (Recommended for most apps)',
    notes: 'Great balance between user login latency (~80-150ms) and brute-force resistance.'
  });

  // 5. Bcrypt Round 12 (High Security)
  const b12Start = performance.now();
  const b12Hash = await bcrypt.hash(testPassword, 12);
  const b12Duration = (performance.now() - b12Start).toFixed(2);
  results.push({
    algorithm: 'Bcrypt (12 rounds = 4,096 iterations)',
    timeTaken: `${b12Duration} ms`,
    hashSample: b12Hash,
    securityLevel: 'VERY STRONG (Banking / Critical Auth)',
    notes: 'Takes ~300-600ms. Significantly harder to brute force on GPUs.'
  });

  // 6. Node native scrypt
  const scryptStart = performance.now();
  const scryptHash = await hashPasswordScrypt(testPassword);
  const scryptDuration = (performance.now() - scryptStart).toFixed(2);
  results.push({
    algorithm: 'Node.js Native crypto.scrypt',
    timeTaken: `${scryptDuration} ms`,
    hashSample: scryptHash,
    securityLevel: 'STRONG (Memory-hard)',
    notes: 'Built directly into Node.js runtime without external dependencies.'
  });

  res.json({
    testPassword,
    conclusion: 'Bcrypt & Scrypt are intentionally SLOW. This slight ~100ms server delay makes brute-force attacks mathematically infeasible for attackers!',
    results
  });
});

// DEMO: Prove that hashing the SAME password twice produces DIFFERENT hashes due to Salt
app.post('/api/salt-demo', async (req, res) => {
  const password = req.body.password || 'mySecurePassword';
  const hash1 = await bcrypt.hash(password, 10);
  const hash2 = await bcrypt.hash(password, 10);

  res.json({
    inputPassword: password,
    hash1,
    hash2,
    areHashesIdentical: hash1 === hash2,
    doesHash1MatchPassword: await bcrypt.compare(password, hash1),
    doesHash2MatchPassword: await bcrypt.compare(password, hash2),
    explanation: 'Both hashes are completely different because each call generated a fresh 128-bit random salt! Yet bcrypt.compare validates both.'
  });
});

// List all registered mock users
app.get('/api/users', (req, res) => {
  res.json({
    totalUsers: usersDatabase.length,
    users: usersDatabase.map(u => ({
      id: u.id,
      username: u.username,
      email: u.email,
      storedHash: u.passwordHash,
      createdAt: u.createdAt
    }))
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Web GUI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>🔐 Passwords & Hashing Interactive Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0f172a;
      --card: #1e293b;
      --card-border: #334155;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --emerald: #10b981;
      --rose: #f43f5e;
      --amber: #f59e0b;
      --text: #f8fafc;
      --text-muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 30px 20px;
    }
    .container { max-width: 1100px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 30px; }
    h1 { font-size: 2.2rem; font-weight: 700; background: linear-gradient(135deg, #818cf8, #c084fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); font-size: 1.05rem; margin-top: 8px; }
    
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px; margin-bottom: 30px; }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 24px;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);
      position: relative;
    }
    .card h2 { font-size: 1.25rem; font-weight: 600; margin-bottom: 16px; display: flex; align-items: center; gap: 8px; }
    
    .form-group { margin-bottom: 14px; }
    label { display: block; font-size: 0.85rem; font-weight: 500; color: var(--text-muted); margin-bottom: 6px; }
    input, select {
      width: 100%;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid var(--card-border);
      background: #090d16;
      color: var(--text);
      font-size: 0.95rem;
      outline: none;
      transition: border-color 0.2s;
    }
    input:focus, select:focus { border-color: var(--accent); }
    
    button {
      width: 100%;
      padding: 12px 18px;
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: white;
      font-weight: 600;
      font-size: 0.95rem;
      cursor: pointer;
      transition: all 0.2s ease;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
    }
    button:hover { background: var(--accent-hover); transform: translateY(-1px); }
    button.secondary { background: #334155; }
    button.secondary:hover { background: #475569; }

    .result-box {
      margin-top: 16px;
      padding: 14px;
      background: #090d16;
      border: 1px solid var(--card-border);
      border-radius: 8px;
      font-family: 'Fira Code', monospace;
      font-size: 0.82rem;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 260px;
      overflow-y: auto;
      color: #38bdf8;
    }
    
    .anatomy-tag {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 0.75rem;
      font-family: 'Fira Code', monospace;
      margin: 4px;
    }
    .tag-algo { background: #3b82f620; border: 1px solid #3b82f6; color: #60a5fa; }
    .tag-cost { background: #f59e0b20; border: 1px solid #f59e0b; color: #fbbf24; }
    .tag-salt { background: #10b98120; border: 1px solid #10b981; color: #34d399; }
    .tag-hash { background: #ec489920; border: 1px solid #ec4899; color: #f472b6; }

    .table-container { overflow-x: auto; margin-top: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { padding: 10px 12px; border-bottom: 1px solid var(--card-border); text-align: left; }
    th { color: var(--text-muted); font-weight: 500; font-size: 0.8rem; text-transform: uppercase; }
    
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .badge-safe { background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid #10b981; }
    .badge-danger { background: rgba(244, 63, 94, 0.2); color: #fb7185; border: 1px solid #f43f5e; }
    .badge-warning { background: rgba(245, 158, 11, 0.2); color: #fcd34d; border: 1px solid #f59e0b; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🔐 Passwords, Salting & Hashing Lab</h1>
      <p class="subtitle">Understand why plain text is fatal, how Bcrypt salt rounds work, and why slow hashing keeps users safe.</p>
    </header>

    <div class="grid">
      <!-- 1. Registration & Hashing -->
      <div class="card">
        <h2><span>👤</span> 1. Register & Hash Password</h2>
        <div class="form-group">
          <label>Username</label>
          <input type="text" id="regUsername" value="alice_wonder">
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="regEmail" value="alice@example.com">
        </div>
        <div class="form-group">
          <label>Plain Password</label>
          <input type="password" id="regPassword" value="MySuperSecretP@ss!">
        </div>
        <div class="form-group">
          <label>Bcrypt Salt Rounds (Cost Factor)</label>
          <select id="regRounds">
            <option value="8">8 rounds (Fast - 256 iterations)</option>
            <option value="10" selected>10 rounds (Standard - 1,024 iterations)</option>
            <option value="12">12 rounds (Strong - 4,096 iterations)</option>
          </select>
        </div>
        <button onclick="registerUser()">🚀 Hash & Register User</button>
        <div id="regResult" class="result-box">Waiting for registration...</div>
      </div>

      <!-- 2. Login & Constant-Time Verification -->
      <div class="card">
        <h2><span>🔑</span> 2. Verify Password on Login</h2>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="loginEmail" value="alice@example.com">
        </div>
        <div class="form-group">
          <label>Enter Password</label>
          <input type="password" id="loginPassword" value="MySuperSecretP@ss!">
        </div>
        <div style="display: flex; gap: 10px;">
          <button onclick="loginUser(false)">✅ Login (Correct)</button>
          <button class="secondary" onclick="loginUser(true)">❌ Test Wrong Pass</button>
        </div>
        <div id="loginResult" class="result-box">Waiting for login test...</div>
      </div>

      <!-- 3. Salt Demonstration -->
      <div class="card">
        <h2><span>🧂</span> 3. The Power of Salting</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">
          Hashing the identical password twice produces two completely distinct hashes because each hash uses a brand new random salt.
        </p>
        <div class="form-group">
          <label>Test Password</label>
          <input type="text" id="saltPassword" value="samePassword123">
        </div>
        <button class="secondary" onclick="testSalting()">🔄 Hash Same Password Twice</button>
        <div id="saltResult" class="result-box">Click button to generate two salted hashes...</div>
      </div>
    </div>

    <!-- Live Performance Benchmark -->
    <div class="card" style="margin-bottom: 30px;">
      <h2><span>⚡</span> 4. Algorithmic Speed Benchmark: Fast Hashes vs Slow Hashes</h2>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 15px;">
        Why are fast hashes (MD5, SHA-256) dangerous for passwords? Click below to run a real-time benchmark comparing SHA-256 vs Bcrypt rounds vs Node scrypt!
      </p>
      <button onclick="runBenchmark()" style="max-width: 250px;">⏱️ Run Real-Time Benchmark</button>
      
      <div class="table-container">
        <table id="benchmarkTable" style="display: none; margin-top: 20px;">
          <thead>
            <tr>
              <th>Algorithm</th>
              <th>Time Taken</th>
              <th>Security Rating</th>
              <th>Hash Sample</th>
              <th>Why it matters</th>
            </tr>
          </thead>
          <tbody id="benchmarkBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Bcrypt Anatomy Visualizer -->
    <div class="card">
      <h2><span>🔬</span> 5. Anatomy of a Bcrypt Hash String</h2>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 16px;">
        Every Bcrypt hash packs 4 vital pieces of information into a single standardized 60-character string:
      </p>
      <div style="background: #090d16; padding: 18px; border-radius: 8px; border: 1px solid var(--card-border); font-family: 'Fira Code', monospace; margin-bottom: 16px;">
        <span class="anatomy-tag tag-algo">$2a</span>
        <span class="anatomy-tag tag-cost">$10$</span>
        <span class="anatomy-tag tag-salt">N9qo8uLOickgx2ZMRZoMye</span>
        <span class="anatomy-tag tag-hash">IjZAgcfl7p92ldGxad68LJZdL17lhWy</span>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; font-size: 0.85rem;">
        <div><strong style="color: #60a5fa;">$2a</strong>: Algorithm identifier (Bcrypt).</div>
        <div><strong style="color: #fbbf24;">$10$</strong>: Cost factor (2^10 = 1,024 rounds).</div>
        <div><strong style="color: #34d399;">Salt</strong>: 22 base64 characters (128-bit random salt).</div>
        <div><strong style="color: #f472b6;">Checksum</strong>: 31 base64 characters of hashed output.</div>
      </div>
    </div>
  </div>

  <script>
    async function registerUser() {
      const username = document.getElementById('regUsername').value;
      const email = document.getElementById('regEmail').value;
      const password = document.getElementById('regPassword').value;
      const saltRounds = document.getElementById('regRounds').value;
      const resultBox = document.getElementById('regResult');

      resultBox.innerHTML = 'Computing Bcrypt hash with ' + Math.pow(2, saltRounds) + ' iterations...';

      try {
        const res = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, email, password, saltRounds })
        });
        const data = await res.json();
        resultBox.innerHTML = JSON.stringify(data, null, 2);
      } catch (err) {
        resultBox.innerHTML = 'Error: ' + err.message;
      }
    }

    async function loginUser(wrongPass) {
      const email = document.getElementById('loginEmail').value;
      const password = wrongPass ? 'IncorrectPassword999!' : document.getElementById('loginPassword').value;
      const resultBox = document.getElementById('loginResult');

      resultBox.innerHTML = 'Verifying password with constant-time comparison...';

      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        resultBox.innerHTML = JSON.stringify(data, null, 2);
      } catch (err) {
        resultBox.innerHTML = 'Error: ' + err.message;
      }
    }

    async function testSalting() {
      const password = document.getElementById('saltPassword').value;
      const resultBox = document.getElementById('saltResult');
      resultBox.innerHTML = 'Generating two independent salted hashes...';

      try {
        const res = await fetch('/api/salt-demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        const data = await res.json();
        resultBox.innerHTML = JSON.stringify(data, null, 2);
      } catch (err) {
        resultBox.innerHTML = 'Error: ' + err.message;
      }
    }

    async function runBenchmark() {
      const tbody = document.getElementById('benchmarkBody');
      const table = document.getElementById('benchmarkTable');
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Running benchmark calculations...</td></tr>';
      table.style.display = 'table';

      try {
        const res = await fetch('/api/benchmark');
        const data = await res.json();
        tbody.innerHTML = '';

        data.results.forEach(item => {
          const badgeClass = item.securityLevel.includes('FATAL') || item.securityLevel.includes('UNSAFE') ? 'badge-danger' :
                             item.securityLevel.includes('Moderate') ? 'badge-warning' : 'badge-safe';

          const tr = document.createElement('tr');
          tr.innerHTML = \`
            <td><strong>\${item.algorithm}</strong></td>
            <td style="color: #38bdf8; font-family: monospace;">\${item.timeTaken}</td>
            <td><span class="badge \${badgeClass}">\${item.securityLevel}</span></td>
            <td style="font-family: monospace; font-size: 0.75rem; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">\${item.hashSample}</td>
            <td style="color: var(--text-muted); font-size: 0.8rem;">\${item.notes}</td>
          \`;
          tbody.appendChild(tr);
        });
      } catch (err) {
        tbody.innerHTML = '<tr><td colspan="5" style="color: #f43f5e;">Benchmark failed: ' + err.message + '</td></tr>';
      }
    }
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
    console.log(`🔐 Step 22: Passwords & Hashing Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`📖 Open in browser to explore interactive live hashing & benchmarks`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app, hashPasswordBcrypt, verifyPasswordBcrypt, hashPasswordScrypt, verifyPasswordScrypt };
