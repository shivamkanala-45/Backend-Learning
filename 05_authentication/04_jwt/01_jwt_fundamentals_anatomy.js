// =============================================================================
// 🟢 LEVEL 1: JWT Fundamentals, Anatomy & Signature Verification
// =============================================================================
//
// 🧠 WHAT IS A JSON WEB TOKEN (JWT)?
// -----------------------------------------------------------------------------
// Think of a Session like a "Coat Check" (the server keeps your heavy data in RAM,
// and hands you a tiny ticket ID).
//
// In contrast, a JWT is like a "Cryptographically Signed Passport":
//   - Your passport contains your identity: `{ id: 101, username: "shiva", role: "admin" }`.
//   - The government (your server) signs it with a secret key.
//   - You carry your own passport! The server DOES NOT need to check a database or RAM
//     on every request—it simply verifies the cryptographic signature mathematically!
//
// 🔬 THE 3 PARTS OF A JWT: `header.payload.signature`
// -----------------------------------------------------------------------------
// A JWT string is made of 3 parts separated by dots (`.`):
//
// 1. HEADER (Base64Url):
//    `{ "alg": "HS256", "typ": "JWT" }`
//    Specifies the algorithm and token type.
//
// 2. PAYLOAD (Base64Url):
//    `{ "id": 101, "username": "shiva", "role": "admin", "iat": 1700000000, "exp": 1700003600 }`
//    Contains the claims (user ID, roles, expiration timestamp).
//    ⚠️ FATAL MISCONCEPTION: The payload is ENCODED, NOT ENCRYPTED!
//    Anyone who intercepts the token can read the payload at jwt.io!
//    NEVER store passwords, credit card numbers, or API secrets inside a JWT payload!
//
// 3. SIGNATURE:
//    HMACSHA256(
//      base64UrlEncode(header) + "." + base64UrlEncode(payload),
//      JWT_SECRET
//    )
//    Guarantees integrity. If an attacker edits `"role": "user"` to `"role": "admin"`,
//    the signature fails verification and Express rejects it instantly!
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 6001;

const JWT_SECRET = 'my-super-secret-jwt-signing-key-999';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Generate a sample JWT
app.post('/api/jwt/generate', (req, res) => {
  const { userId = 101, username = 'shiva_coder', role = 'user' } = req.body;

  const payload = {
    userId: Number(userId),
    username,
    role,
    iss: 'backend-learning-api'
  };

  // Sign token with 1 hour expiration
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });

  // Dissect into 3 components
  const [headerB64, payloadB64, signature] = token.split('.');
  const decodedHeader = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  const decodedPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

  res.json({
    token,
    dissection: {
      header: {
        rawBase64: headerB64,
        decoded: decodedHeader
      },
      payload: {
        rawBase64: payloadB64,
        decoded: decodedPayload
      },
      signature: signature
    }
  });
});

// Verify a Token & Detect Tampering
app.post('/api/jwt/verify', (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ success: false, error: 'Token string required' });
  }

  try {
    // Cryptographic signature check
    const verifiedPayload = jwt.verify(token, JWT_SECRET);

    res.json({
      valid: true,
      message: '✅ Signature verified successfully! Token was NOT tampered with.',
      payload: verifiedPayload
    });
  } catch (err) {
    res.status(401).json({
      valid: false,
      errorName: err.name,
      message: `❌ Verification Failed: ${err.message}`,
      explanation: err.name === 'JsonWebTokenError' 
        ? 'The signature does not match the payload. An attacker or client modified the token!' 
        : 'The token has passed its expiration time (exp claim).'
    });
  }
});

// -----------------------------------------------------------------------------
// 2. Interactive Visual Frontend
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 1: JWT Anatomy & Tampering Detection</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #6366f1;
      --primary-hover: #4f46e5;
      --rose: #ef4444;
      --emerald: #10b981;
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
      background: rgba(99, 102, 241, 0.15);
      color: #818cf8;
      border: 1px solid rgba(99, 102, 241, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #818cf8, #c084fc);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .token-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.88rem;
      word-break: break-all;
      margin-bottom: 20px;
      line-height: 1.8;
    }
    .part-header { color: #f43f5e; font-weight: bold; }
    .part-payload { color: #c084fc; font-weight: bold; }
    .part-sig { color: #38bdf8; font-weight: bold; }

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
      padding: 11px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
      width: 100%;
    }
    button.primary { background: var(--primary); color: white; }
    button.primary:hover { background: var(--primary-hover); }
    button.danger { background: var(--rose); color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }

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

    textarea {
      width: 100%;
      height: 90px;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #050811;
      color: var(--text);
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem;
      outline: none;
      resize: vertical;
      margin-bottom: 12px;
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
    <span class="badge">Level 1: Fundamentals & Anatomy</span>
    <h1>JSON Web Token (JWT) Anatomy & Verification</h1>
    <p class="lead">Dissect the 3 parts of a JWT (Header, Payload, Signature) and simulate what happens when an attacker modifies claims.</p>

    <!-- Dissected Token Box -->
    <div class="card" style="margin-bottom: 24px;">
      <h2><span>🔬</span> Dissected JWT Token String:</h2>
      <div class="token-box" id="tokenDisplay">Loading token...</div>
      <div style="display: flex; gap: 14px; font-size: 0.82rem; flex-wrap: wrap;">
        <div><span style="color: #f43f5e; font-weight: bold;">■</span> Part 1: Header (Algorithm & Type)</div>
        <div><span style="color: #c084fc; font-weight: bold;">■</span> Part 2: Payload (Claims & User Data)</div>
        <div><span style="color: #38bdf8; font-weight: bold;">■</span> Part 3: HMAC Signature (Integrity Proof)</div>
      </div>
    </div>

    <div class="grid">
      <!-- Card 1: Decoded Data -->
      <div class="card">
        <h2><span>📋</span> Decoded JSON Claims</h2>
        <div class="terminal-box" id="decodedDisplay">// Loading decoded payload...</div>
        <div style="margin-top: 12px;">
          <button class="primary" onclick="generateNewToken('user')">🔄 Generate New User Token</button>
        </div>
      </div>

      <!-- Card 2: Tampering Simulation -->
      <div class="card">
        <h2><span>💥</span> Tampering & Verification Test</h2>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 8px;">Edit any character below to simulate a hacker tampering with the token:</p>
        <textarea id="tokenInput"></textarea>
        <div style="display: flex; gap: 8px;">
          <button class="secondary" style="background: #059669; color: white;" onclick="verifyCurrentToken()">✅ Verify Token</button>
          <button class="danger" onclick="tamperToken()">😈 Tamper (Alter Payload)</button>
        </div>
        <div class="terminal-box" id="verifyResult" style="margin-top: 12px;">Click "Verify Token" to check signature...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: JWT Anatomy & Security:</h3>
      <p><strong>Question:</strong> "Is a JWT encrypted, and can a client modify its payload?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "No, a standard JWT is <strong>Base64Url encoded, NOT encrypted</strong>. Anyone who intercepts the token can read every claim inside the payload at jwt.io, which is why sensitive data like passwords or credit cards must never be stored in a JWT. However, a client <strong>cannot modify</strong> the payload without detection because the digital signature is generated using a server-side secret key combined with both the header and payload. Any alteration to the payload breaks the mathematical signature, causing <code>jwt.verify()</code> to immediately reject the request."
      </p>
    </div>
  </div>

  <script>
    let currentRawToken = '';

    async function generateNewToken(role) {
      const res = await fetch('/api/jwt/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 101, username: 'shiva_coder', role })
      });
      const data = await res.json();
      currentRawToken = data.token;

      const [h, p, s] = data.token.split('.');
      document.getElementById('tokenDisplay').innerHTML = 
        '<span class="part-header">' + h + '</span>.<span class="part-payload">' + p + '</span>.<span class="part-sig">' + s + '</span>';
      
      document.getElementById('decodedDisplay').innerText = JSON.stringify(data.dissection, null, 2);
      document.getElementById('tokenInput').value = data.token;
      document.getElementById('verifyResult').innerText = '// Fresh token ready. Click "Verify Token" to test.';
    }

    async function verifyCurrentToken() {
      const token = document.getElementById('tokenInput').value.trim();
      const res = await fetch('/api/jwt/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await res.json();
      document.getElementById('verifyResult').innerText = JSON.stringify(data, null, 2);
    }

    function tamperToken() {
      // Modify characters in payload segment
      const parts = currentRawToken.split('.');
      if (parts.length === 3) {
        // Change a single letter in payload
        const tamperedPayload = parts[1].substring(0, parts[1].length - 2) + '99';
        const tamperedToken = parts[0] + '.' + tamperedPayload + '.' + parts[2];
        document.getElementById('tokenInput').value = tamperedToken;
        document.getElementById('verifyResult').innerText = '⚠️ Token tampered! Click "Verify Token" to see signature failure.';
      }
    }

    generateNewToken('user');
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
    console.log(`🟢 LEVEL 1: JWT Fundamentals & Anatomy Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to inspect JWT dissection and simulate tampering`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
