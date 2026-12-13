// =============================================================================
// 🛡️ SECURITY SECTION 1: SQL Injection (SQLi) — Recap & Safe PostgreSQL Patterns
// =============================================================================
//
// 🧠 WHAT IS SQL INJECTION (SQLi)?
// -----------------------------------------------------------------------------
// SQL Injection is a backend vulnerability that occurs when untrusted user
// input is glued directly into a SQL query string using string concatenation or
// template literals.
//
// When you concatenate input into SQL, the database CANNOT tell the difference
// between YOUR SQL instructions and the USER'S text—so crafted input can rewrite
// the query's logic!
//
// 🏢 REAL-WORLD ANALOGY: THE BLANK ORDER SLIP
// -----------------------------------------------------------------------------
// Imagine a clerk who executes whatever is written on an order slip:
//   - Normal order:   "Find user named: alice"
//   - Injected order: "Find user named: anything' OR '1'='1' --"
// Because you let the customer write directly onto the instruction line instead
// of putting their input in a sealed "DATA" box, they changed the command itself.
//
// ❌ 1. HOW UNSAFE STRING CONCATENATION CREATES A VULNERABILITY:
// -----------------------------------------------------------------------------
// Look at this classic vulnerable login query:
//
//   const query = `SELECT * FROM users WHERE email = '${email}' AND password = '${password}'`;
//
// Suppose an attacker submits:
//   email    = "' OR '1'='1' -- "
//   password = "anything"
//
// After string interpolation, PostgreSQL receives:
//   SELECT * FROM users WHERE email = '' OR '1'='1' -- ' AND password = 'anything'
//
// What happened to the SQL logic?!
//   1. `''` closes the email string early.
//   2. `OR '1'='1'` is ALWAYS TRUE for every row in the `users` table!
//   3. `--` turns the entire `AND password = ...` check into a SQL COMMENT,
//      so PostgreSQL ignores the password condition completely and logs the
//      attacker in as the first user (often an admin)!
//
// ✅ 2. PARAMETERIZED QUERIES IN POSTGRESQL (`$1`, `$2`):
// -----------------------------------------------------------------------------
//   const sql = 'SELECT id, email, password_hash, role FROM users WHERE email = $1;';
//   const result = await pool.query(sql, [email]);
//
//   // Multi-parameter example (`$1`, `$2`):
//   const insertSql = 'INSERT INTO tasks (title, priority) VALUES ($1, $2) RETURNING *;';
//   await pool.query(insertSql, [title, priority]);
//
// WHY PARAMETERIZED QUERIES WORK (DATA vs INSTRUCTIONS):
//   1. PostgreSQL parses and compiles the SQL structure FIRST using placeholders
//      (`$1`, `$2`), locking the query's logic in place.
//   2. Only AFTER compilation are `[email]` values bound strictly as literal
//      DATA values—never as SQL keywords, quotes, or `--` comments.
//   3. If someone enters `' OR '1'='1' -- `, PostgreSQL literally searches for
//      a user whose email text equals those exact characters (and finds nothing).
//
// 🔐 3. WHY PASSWORDS MUST BE HASHED & VERIFIED SEPARATELY:
// -----------------------------------------------------------------------------
// Even with parameterized queries, NEVER do:
//   `WHERE email = $1 AND password = $2`
// Why?
//   1. Passwords must NEVER be stored in plaintext—they must be hashed with
//      Bcrypt (or Scrypt/Argon2) using a per-user random salt.
//   2. Because Bcrypt hashes include a random salt, you CANNOT compare hashes
//      directly in SQL `WHERE` clauses.
//   3. Correct 2-step login flow:
//        Step A: Query ONLY by email (`WHERE email = $1`).
//        Step B: Compare candidate password against `user.password_hash` in
//                Node.js using `bcrypt.compare(password, user.password_hash)`.
//      And ALWAYS return the exact same `401` message ("Invalid email or
//      password") whether the user was missing OR the password failed, to
//      prevent User Enumeration attacks!
//
// 📋 4. DYNAMIC SQL IDENTIFIERS & ALLOWLISTS:
// -----------------------------------------------------------------------------
// ⚠️ IMPORTANT LIMITATION OF `$1, $2`:
// Parameter placeholders ONLY work for **VALUES** (in `WHERE`, `INSERT`, `SET`),
// NEVER for SQL **identifiers** like table names, column names, or `ASC`/`DESC`!
//   `ORDER BY $1`  --> ❌ Does NOT sort by that column (treated as a string literal).
//
// If an endpoint supports `?sortBy=created_at&order=desc`, you MUST validate
// against a strict **Allowlist** before building the SQL string:
//   const ALLOWED_SORT_COLUMNS = { title: 'title', created_at: 'created_at', id: 'id' };
//   const safeCol = ALLOWED_SORT_COLUMNS[req.query.sortBy] || 'id';
//   const safeOrder = req.query.order === 'desc' ? 'DESC' : 'ASC';
//
// ❌ 5. COMMON MISTAKES & PRODUCTION BEST PRACTICES:
// -----------------------------------------------------------------------------
//   • Mistake 1: Interpolating `req.query.sortBy` or `LIMIT ${req.query.limit}` directly.
//   • Mistake 2: Returning raw `err.message` / SQL syntax errors to clients (leaks
//     table and column names to attackers!).
//   • Mistake 3: Connecting Express as PostgreSQL superuser (`postgres`) instead
//     of a least-privilege app role in production.
//   • Mistake 4: Thinking parameterized SQL stops XSS (it stops SQLi, NOT XSS!).
// =============================================================================

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 9101;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Database Setup (Live PostgreSQL Pool OR Portable PG Simulator)
// -----------------------------------------------------------------------------
const seededUsers = [
  {
    id: 1,
    email: 'admin@company.com',
    role: 'admin',
    password_hash: bcrypt.hashSync('AdminPass123!', 10)
  },
  {
    id: 2,
    email: 'alice@company.com',
    role: 'user',
    password_hash: bcrypt.hashSync('AlicePass123!', 10)
  }
];

const seededTasks = [
  { id: 1, title: 'Audit SQL queries for $1 placeholders', priority: 'HIGH', created_at: '2026-12-01T10:00:00Z' },
  { id: 2, title: 'Add sortBy allowlist to GET /api/tasks', priority: 'MEDIUM', created_at: '2026-12-02T11:00:00Z' },
  { id: 3, title: 'Verify bcrypt hashes on login', priority: 'HIGH', created_at: '2026-12-03T12:00:00Z' }
];

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('SELECT id, email, password_hash, role FROM users WHERE email = $1')) {
      const email = String(params[0] || '').toLowerCase();
      return { rows: seededUsers.filter((u) => u.email.toLowerCase() === email) };
    }

    if (normalized.startsWith('SELECT id, title, priority, created_at FROM tasks ORDER BY')) {
      const match = normalized.match(/ORDER BY (\w+) (ASC|DESC)/);
      const col = match ? match[1] : 'id';
      const dir = match && match[2] === 'DESC' ? -1 : 1;
      const sorted = [...seededTasks].sort((a, b) => (a[col] > b[col] ? dir : a[col] < b[col] ? -dir : 0));
      return { rows: sorted };
    }

    return { rows: [] };
  }
};

let db = simulatorPool;

async function initDb() {
  if (process.env.USE_POSTGRES !== 'true') return;

  const pgPool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'postgres',
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432,
    connectionTimeoutMillis: 2000
  });

  try {
    await pgPool.query('SELECT 1;');
    db = {
      mode: 'postgresql-live',
      query: (text, params) => pgPool.query(text, params)
    };
  } catch (err) {
    console.warn('⚠️ Live PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Vulnerable Query Inspector (Educational Simulation ONLY — Does Not Run Evil SQL)
// -----------------------------------------------------------------------------
app.post('/api/sqli/inspect-vulnerable', (req, res) => {
  const { email = "' OR '1'='1' -- ", password = 'wrong' } = req.body;

  // ❌ NEVER build SQL like this! Shown strictly so you can see the resulting query string.
  const unsafeSql = `SELECT * FROM users WHERE email = '${email}' AND password = '${password}'`;

  const injectionDetected = /('|--|;|OR\s+['"]?1['"]?\s*=\s*['"]?1)/i.test(email);

  res.json({
    unsafeSqlBuilt: unsafeSql,
    injectionDetected,
    whatHappened: injectionDetected
      ? "The single quote closed the email literal early, OR '1'='1' made WHERE always true, and -- commented out the password check!"
      : 'Normal string interpolation, still unsafe if any special SQL characters are provided.',
    safeAlternative: {
      sql: 'SELECT id, email, password_hash, role FROM users WHERE email = $1;',
      params: [email],
      explanation: 'PostgreSQL treats `$1` strictly as data, never as SQL syntax.'
    }
  });
});

// -----------------------------------------------------------------------------
// 3. Safe Parameterized Login + Bcrypt Verification
// -----------------------------------------------------------------------------
app.post('/api/auth/safe-login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ success: false, error: 'Email and password are required.' });
  }

  // Step 1: Parameterized lookup by email ONLY ($1)
  const sql = 'SELECT id, email, password_hash, role FROM users WHERE email = $1;';
  const result = await db.query(sql, [email.trim()]);
  const user = result.rows[0];

  // Step 2: Verify Bcrypt hash in JavaScript (constant-time comparison)
  // Notice: Even if `!user`, we return the exact same 401 message to block user enumeration.
  const isPasswordValid = user ? await bcrypt.compare(password, user.password_hash) : false;

  if (!user || !isPasswordValid) {
    return res.status(401).json({
      success: false,
      error: 'Invalid email or password.',
      dbMode: db.mode,
      queryExecuted: { sql, params: [email.trim()] }
    });
  }

  res.json({
    success: true,
    message: 'Authenticated safely using parameterized SQL ($1) + bcrypt.compare()!',
    dbMode: db.mode,
    user: { id: user.id, email: user.email, role: user.role }
  });
});

// -----------------------------------------------------------------------------
// 4. Safe Dynamic Sorting Using Strict Allowlist
// -----------------------------------------------------------------------------
const SORT_COLUMN_ALLOWLIST = Object.freeze({
  id: 'id',
  title: 'title',
  priority: 'priority',
  created_at: 'created_at'
});

app.get('/api/tasks', async (req, res) => {
  const requestedSort = String(req.query.sortBy || 'id');
  const requestedOrder = String(req.query.order || 'asc').toLowerCase();

  // Look up safe identifier from allowlist; fall back to 'id' if unrecognized
  const safeColumn = SORT_COLUMN_ALLOWLIST[requestedSort];
  if (!safeColumn) {
    return res.status(400).json({
      success: false,
      error: `Invalid sortBy column. Allowed: ${Object.keys(SORT_COLUMN_ALLOWLIST).join(', ')}`
    });
  }

  const safeDirection = requestedOrder === 'desc' ? 'DESC' : 'ASC';
  const sql = `SELECT id, title, priority, created_at FROM tasks ORDER BY ${safeColumn} ${safeDirection};`;

  const result = await db.query(sql);

  res.json({
    success: true,
    sqlExecuted: sql,
    tasks: result.rows
  });
});

// -----------------------------------------------------------------------------
// 5. Interactive Learning Lab UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Section 1: SQL Injection Recap</title>
  <style>
    body { font-family: system-ui, sans-serif; background:#090d16; color:#f3f4f6; padding:28px; max-width:960px; margin:0 auto; line-height:1.6; }
    .card { background:#111827; border:1px solid #1f2937; border-radius:12px; padding:18px; margin-bottom:18px; }
    input { width:100%; padding:9px; margin:6px 0 10px; background:#050811; color:#f3f4f6; border:1px solid #374151; border-radius:6px; font-family:monospace; }
    button { padding:9px 14px; border:none; border-radius:6px; background:#2563eb; color:#fff; font-weight:600; cursor:pointer; margin-right:6px; }
    pre { background:#050811; border:1px solid #1f2937; padding:12px; border-radius:8px; overflow:auto; color:#93c5fd; font-size:0.84rem; }
  </style>
</head>
<body>
  <h1>Section 1: SQL Injection (SQLi) Recap</h1>
  <div class="card">
    <h3>1. Inspect Unsafe Concatenation vs Safe $1 Login</h3>
    <input id="email" value="' OR '1'='1' -- " />
    <input id="password" type="text" value="AlicePass123!" />
    <button onclick="inspectUnsafe()">Inspect Unsafe SQL</button>
    <button onclick="testSafeLogin()">Test Safe Parameterized Login</button>
    <button onclick="fillValidUser()">Fill Valid User (alice@company.com)</button>
    <pre id="loginOut">// Output appears here...</pre>
  </div>
  <div class="card">
    <h3>2. Dynamic Identifier Allowlist (ORDER BY)</h3>
    <button onclick="testSort('created_at','desc')">Valid: sortBy=created_at&amp;order=desc</button>
    <button onclick="testSort('id; DROP TABLE tasks;--','asc')">Attack: sortBy=id; DROP TABLE...</button>
    <pre id="sortOut">// Output appears here...</pre>
  </div>
  <script>
    function fillValidUser() {
      document.getElementById('email').value = 'alice@company.com';
      document.getElementById('password').value = 'AlicePass123!';
    }
    async function inspectUnsafe() {
      const r = await fetch('/api/sqli/inspect-vulnerable', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: document.getElementById('email').value, password: document.getElementById('password').value })
      });
      document.getElementById('loginOut').textContent = JSON.stringify(await r.json(), null, 2);
    }
    async function testSafeLogin() {
      const r = await fetch('/api/auth/safe-login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: document.getElementById('email').value, password: document.getElementById('password').value })
      });
      document.getElementById('loginOut').textContent = JSON.stringify(await r.json(), null, 2);
    }
    async function testSort(sortBy, order) {
      const r = await fetch('/api/tasks?sortBy=' + encodeURIComponent(sortBy) + '&order=' + encodeURIComponent(order));
      document.getElementById('sortOut').textContent = JSON.stringify(await r.json(), null, 2);
    }
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🛡️ Section 1 (SQL Injection Recap) running at http://localhost:${PORT}\n`);
    });
  });
}

module.exports = { app, initDb, SORT_COLUMN_ALLOWLIST };
