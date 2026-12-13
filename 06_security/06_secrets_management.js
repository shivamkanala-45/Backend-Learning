// =============================================================================
// 🔑 SECURITY SECTION 6: Secrets Management & Environment Configuration
// =============================================================================
//
// 🧠 1. WHAT IS A SECRET vs NORMAL CONFIGURATION?
// -----------------------------------------------------------------------------
//   • NON-SECRET CONFIG: `PORT=3000`, `NODE_ENV=production`, `DB_HOST=localhost`.
//     Safe if someone sees it; just describes how/where the app runs.
//   • SECRETS: `DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
//     `COOKIE_SECRET`, `STRIPE_SECRET_KEY`, `SMTP_PASS`.
//     If leaked, attackers can read your database, forge Admin JWTs, or spend
//     your money!
//
// 🏢 REAL-WORLD ANALOGY: HOUSE KEYS vs HOUSE ADDRESS
// -----------------------------------------------------------------------------
// Your `PORT` and `DB_HOST` are like your house address—people know where the
// building sits. Your `JWT_SECRET` and `DB_PASSWORD` are the master keys!
// You NEVER tape your master keys onto the front door (GitHub repository)!
//
// 📄 2. ENVIRONMENT VARIABLES, `.env`, `dotenv` & `.gitignore`:
// -----------------------------------------------------------------------------
//   • Local Development:
//     Store secrets in a local `.env` file (`DB_PASSWORD=...`, `JWT_SECRET=...`)
//     and load them once at startup with `dotenv`:
//       `require('dotenv').config({ path: path.resolve(__dirname, '.env') });`
//     (Or in modern Node.js: `node --env-file=.env server.js`).
//   • `.gitignore` (MANDATORY!):
//     Always include `.env`, `**/.env`, `.env.local`, `*.pem`, `*.key` inside
//     `.gitignore` BEFORE your very first `git add .`!
//   • `.env.example` (SAFE TO COMMIT!):
//     Commit a template listing required keys with dummy placeholders:
//       `JWT_ACCESS_SECRET=replace-with-64-char-hex-secret`
//   • ⚠️ WHAT IF YOU ACCIDENTALLY PUSHED A SECRET TO GITHUB?
//     Simply deleting the line in a second commit does NOT remove it—the secret
//     still lives in Git history forever! You MUST **rotate/revoke** that secret
//     immediately (generate a brand-new key/password)!
//
// 🎲 3. STRONG RANDOM SECRETS (`crypto.randomBytes`):
// -----------------------------------------------------------------------------
// Why is `const JWT_SECRET = 'secret123'` catastrophic?
// Because tools like `hashcat` can crack weak HS256 JWT secrets offline at
// millions of guesses per second from a single captured JWT!
//
// Always generate at least **256 bits (32 bytes)** of cryptographic randomness:
//   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
//   → Produces 64 unpredictable hex chars (or 64 bytes = 128 hex chars for 512-bit).
//
// 🎟️ 4. JWT SECRETS & BLAST-RADIUS ISOLATION:
// -----------------------------------------------------------------------------
//   • NEVER reuse one secret for everything! Use SEPARATE keys:
//       - `JWT_ACCESS_SECRET`  (signs short-lived Access Tokens)
//       - `JWT_REFRESH_SECRET` (signs long-lived Refresh Tokens)
//       - `COOKIE_SECRET`      (HMAC signs cookies)
//   • Startup Fail-Fast Validation (Zod): Validate `process.env` at boot so the
//     server refuses to start if a required secret is missing or under 32 chars!
//   • Key Rotation Strategy: Accept tokens signed by `[CURRENT_KEY, PREVIOUS_KEY]`
//     during a rollout window, while signing all new tokens with `CURRENT_KEY`.
//
// ☁️ 5. PRODUCTION SECRET MANAGEMENT:
// -----------------------------------------------------------------------------
// In production, do NOT upload `.env` files to Git or copy them around manually:
//   • Cloud platforms (Render, Railway, Vercel, Fly.io) & CI/CD (GitHub Actions)
//     inject encrypted environment variables directly into `process.env` at runtime.
//   • Enterprise teams use dedicated vaults (**AWS Secrets Manager**, **Google
//     Cloud Secret Manager**, **HashiCorp Vault**, **Doppler**) with audit logs
//     and automatic rotation.
//   • Always keep completely separate secrets for `development`, `staging`, and `production`.
// =============================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const { z } = require('zod');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9106;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Fail-Fast Startup Environment Schema (Zod) & Masking Helper
// -----------------------------------------------------------------------------
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DB_USER: z.string().min(1).default('postgres'),
  DB_HOST: z.string().min(1).default('localhost'),
  DB_NAME: z.string().min(1).default('postgres'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be >= 32 chars (256-bit)'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be >= 32 chars (256-bit)')
});

function maskSecret(secretValue) {
  const str = String(secretValue || '');
  if (!str) return '(not set)';
  if (str.length <= 6) return '******';
  return `${'*'.repeat(Math.min(16, str.length - 4))}${str.slice(-4)} (len=${str.length})`;
}

// Build PostgreSQL Pool config strictly from validated env (never hardcoded!)
function buildPgConfigFromEnv(envObj) {
  return {
    user: envObj.DB_USER,
    host: envObj.DB_HOST,
    database: envObj.DB_NAME,
    password: envObj.DB_PASSWORD,
    port: Number(envObj.DB_PORT),
    max: 10
  };
}

// Optional live PostgreSQL connectivity check using env config
async function checkPgConnectivity() {
  if (process.env.USE_POSTGRES !== 'true') {
    return { mode: 'env-demo-mode', connected: false, note: 'Set USE_POSTGRES=true to test live PG connection.' };
  }
  const pgPool = new Pool({ ...buildPgConfigFromEnv(process.env), connectionTimeoutMillis: 2000 });
  try {
    await pgPool.query('SELECT NOW();');
    await pgPool.end();
    return { mode: 'postgresql-live', connected: true };
  } catch (err) {
    return { mode: 'postgresql-unreachable', connected: false, error: err.message };
  }
}

// -----------------------------------------------------------------------------
// 2. API Endpoints: Secret Generator, Strength Checker, Env & Repo Auditor
// -----------------------------------------------------------------------------
app.get('/api/secrets/generate', (req, res) => {
  const bytes = Math.min(64, Math.max(16, Number(req.query.bytes) || 32));
  const raw = crypto.randomBytes(bytes);

  res.json({
    bytes,
    bits: bytes * 8,
    hex: raw.toString('hex'),
    base64url: raw.toString('base64url'),
    cliCommand: `node -e "console.log(require('crypto').randomBytes(${bytes}).toString('hex'))"`
  });
});

app.post('/api/secrets/check-strength', (req, res) => {
  const { secret = '' } = req.body;
  const s = String(secret);
  const weakPatterns = ['secret', 'password', '12345', 'admin', 'jwt', 'qwerty', 'changeme'];
  const matchesDictionary = weakPatterns.some((w) => s.toLowerCase().includes(w));
  const uniqueChars = new Set(s).size;

  let verdict = 'STRONG';
  const issues = [];
  if (s.length < 32) issues.push(`Length is ${s.length} chars; HS256 JWT secrets should be >= 32 chars (256 bits).`);
  if (matchesDictionary) issues.push('Contains predictable dictionary word/pattern—vulnerable to offline hashcat attacks!');
  if (uniqueChars < 10) issues.push(`Low character diversity (${uniqueChars} unique characters).`);

  if (issues.length > 0) verdict = s.length < 16 || matchesDictionary ? 'WEAK (UNSAFE)' : 'MODERATE';

  res.json({
    verdict,
    length: s.length,
    uniqueChars,
    matchesDictionary,
    issues,
    recommendation: verdict === 'STRONG' ? 'Safe length and randomness for JWT / cookie signing.' : 'Replace with crypto.randomBytes(32).toString("hex").'
  });
});

app.post('/api/secrets/validate-env', (req, res) => {
  // Simulates fail-fast startup validation on a provided env config map
  const sampleEnv = req.body && Object.keys(req.body).length > 0
    ? req.body
    : {
        NODE_ENV: process.env.NODE_ENV || 'development',
        DB_USER: process.env.DB_USER || 'postgres',
        DB_HOST: process.env.DB_HOST || 'localhost',
        DB_NAME: process.env.DB_NAME || 'postgres',
        DB_PORT: process.env.DB_PORT || '5432',
        DB_PASSWORD: process.env.DB_PASSWORD || '',
        JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || '',
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || ''
      };

  const parsed = envSchema.safeParse(sampleEnv);
  if (!parsed.success) {
    return res.status(400).json({
      bootAllowed: false,
      message: 'Server refused to start! Fix missing/weak environment variables:',
      errors: parsed.error.issues.map((i) => ({ key: i.path.join('.'), message: i.message }))
    });
  }

  // Always mask secrets when logging or returning diagnostic summaries!
  res.json({
    bootAllowed: true,
    message: 'All required environment variables passed startup validation!',
    maskedSummary: {
      NODE_ENV: parsed.data.NODE_ENV,
      DB_HOST: parsed.data.DB_HOST,
      DB_PORT: parsed.data.DB_PORT,
      DB_USER: parsed.data.DB_USER,
      DB_NAME: parsed.data.DB_NAME,
      DB_PASSWORD: maskSecret(parsed.data.DB_PASSWORD),
      JWT_ACCESS_SECRET: maskSecret(parsed.data.JWT_ACCESS_SECRET),
      JWT_REFRESH_SECRET: maskSecret(parsed.data.JWT_REFRESH_SECRET)
    }
  });
});

app.get('/api/secrets/audit-repo', async (req, res) => {
  const gitignorePath = path.resolve(__dirname, '../.gitignore');
  let gitignoreContent = '';
  let hasEnvIgnore = false;

  if (fs.existsSync(gitignorePath)) {
    gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');
    hasEnvIgnore = gitignoreContent.includes('.env');
  }

  const pgStatus = await checkPgConnectivity();

  res.json({
    gitignoreFound: fs.existsSync(gitignorePath),
    protectsDotEnv: hasEnvIgnore,
    dotenvLoadedFromRepo: {
      DB_HOST: process.env.DB_HOST || '(unset)',
      DB_NAME: process.env.DB_NAME || '(unset)',
      DB_PASSWORD: maskSecret(process.env.DB_PASSWORD)
    },
    pgStatus,
    recommendedEnvExample: [
      'PORT=3000',
      'NODE_ENV=development',
      'DB_USER=postgres',
      'DB_HOST=localhost',
      'DB_NAME=postgres',
      'DB_PASSWORD=replace_with_local_pg_password',
      'DB_PORT=5432',
      'JWT_ACCESS_SECRET=replace_with_64_char_hex_from_crypto_randomBytes_32',
      'JWT_REFRESH_SECRET=replace_with_different_64_char_hex_secret'
    ].join('\n')
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Secrets Management Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 6: Secrets Management Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --green:#34d399; --blue:#38bdf8; --red:#f87171; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#0e2923 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(52,211,153,0.14); color:var(--green); border:1px solid rgba(52,211,153,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#34d399); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.76rem; font-weight:600; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input { width:100%; padding:9px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; }
    .btn-green { background:#059669; color:#fff; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 6 • Secrets Management</span>
        <h1>Secrets, <code>.env</code>, Random Keys &amp; Production Vaults</h1>
        <p class="subtitle">Generate 256/512-bit cryptographic secrets, test weak vs strong JWT signing keys, run Zod fail-fast env validation, and audit <code>.gitignore</code>.</p>
      </div>
    </header>

    <div class="grid-2">
      <!-- Secret Generator & Strength Checker -->
      <div class="card">
        <h2><span>🎲</span> 1. Cryptographic Secret Generator &amp; Strength Tester</h2>
        <p class="hint">Generate real random secrets via Node's <code>crypto.randomBytes()</code> or test why human-written strings are unsafe.</p>
        <div class="btn-row">
          <button class="btn-green" onclick="genSecret(32)">Generate 256-bit (32 bytes)</button>
          <button class="btn-blue" onclick="genSecret(64)">Generate 512-bit (64 bytes)</button>
          <button class="btn-red" onclick="testWeak()">Test Weak Secret ("my_secret_123")</button>
        </div>
        <label>Secret to Analyze</label>
        <input id="secretInput" value="my_secret_123" />
        <button class="btn-ghost" onclick="checkStrength()">Analyze Strength</button>
        <div class="terminal" id="secretOut" style="margin-top:10px;">// Generator &amp; strength results appear here...</div>
      </div>

      <!-- Fail-Fast Zod Env Validator -->
      <div class="card">
        <h2><span>✅</span> 2. Startup Env Validator (Fail-Fast + Secret Masking)</h2>
        <p class="hint">Never start your Express server if secrets are missing or too short—and always mask secrets in logs!</p>
        <div class="btn-row">
          <button class="btn-red" onclick="validateEnv(false)">Simulate Missing/Weak Env (Fails Boot)</button>
          <button class="btn-green" onclick="validateEnv(true)">Simulate Strong Production Env (Masked)</button>
        </div>
        <div class="terminal" id="envOut">// Env validation result appears here...</div>
      </div>
    </div>

    <div class="card">
      <h2><span>📁</span> 3. Repository <code>.gitignore</code> Audit &amp; <code>.env.example</code> Template</h2>
      <div class="terminal" id="auditOut">// Auditing .gitignore and .env config...</div>
    </div>
  </div>

  <script>
    async function genSecret(bytes) {
      const r = await fetch('/api/secrets/generate?bytes=' + bytes);
      const data = await r.json();
      document.getElementById('secretInput').value = data.hex;
      document.getElementById('secretOut').textContent = JSON.stringify(data, null, 2);
      await checkStrength();
    }

    function testWeak() {
      document.getElementById('secretInput').value = 'my_secret_123';
      checkStrength();
    }

    async function checkStrength() {
      const r = await fetch('/api/secrets/check-strength', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: document.getElementById('secretInput').value })
      });
      document.getElementById('secretOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    async function validateEnv(valid) {
      const payload = valid
        ? {
            NODE_ENV: 'production',
            DB_USER: 'app_readonly_rw',
            DB_HOST: 'pg-prod.internal',
            DB_NAME: 'tasks_prod',
            DB_PORT: '5432',
            DB_PASSWORD: 'Pr0d_Strong_Pg_Password_9821!',
            JWT_ACCESS_SECRET: document.getElementById('secretInput').value.length >= 32
              ? document.getElementById('secretInput').value
              : 'a1b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbccddeeff',
            JWT_REFRESH_SECRET: 'ffeeddccbbaa0099887766554433221100998877665544332211ffeeddccbbaa'
          }
        : {
            NODE_ENV: 'production',
            DB_PASSWORD: '',
            JWT_ACCESS_SECRET: 'short',
            JWT_REFRESH_SECRET: '123'
          };

      const r = await fetch('/api/secrets/validate-env', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      document.getElementById('envOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function loadAudit() {
      const r = await fetch('/api/secrets/audit-repo');
      document.getElementById('auditOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    checkStrength();
    validateEnv(true);
    loadAudit();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🔑 Section 6 (Secrets Management Lab) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, envSchema, maskSecret, buildPgConfigFromEnv };
