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
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9101;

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

const initialTasks = [
  { id: 1, title: 'Audit SQL queries for $1 placeholders', priority: 'HIGH', created_at: '2026-12-01T10:00:00Z' },
  { id: 2, title: 'Add sortBy allowlist to GET /api/tasks', priority: 'MEDIUM', created_at: '2026-12-02T11:00:00Z' },
  { id: 3, title: 'Verify bcrypt hashes on login', priority: 'HIGH', created_at: '2026-12-03T12:00:00Z' }
];
let seededTasks = initialTasks.map((t) => ({ ...t }));
let nextTaskId = 4;

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('SELECT id, email, password_hash, role FROM users WHERE email = $1')) {
      const email = String(params[0] || '').toLowerCase();
      return { rows: seededUsers.filter((u) => u.email.toLowerCase() === email) };
    }

    if (normalized.startsWith('INSERT INTO sqli_demo_tasks (title, priority) VALUES ($1, $2)')) {
      const row = {
        id: nextTaskId++,
        title: params[0],
        priority: params[1],
        created_at: new Date().toISOString()
      };
      seededTasks.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('SELECT id, title, priority, created_at FROM sqli_demo_tasks')) {
      let rows = [...seededTasks];
      if (normalized.includes('WHERE title ILIKE $1')) {
        const needle = String(params[0] || '').replace(/%/g, '').toLowerCase();
        rows = rows.filter((r) => r.title.toLowerCase().includes(needle));
      }
      const match = normalized.match(/ORDER BY (\w+) (ASC|DESC)/);
      const col = match ? match[1] : 'id';
      const dir = match && match[2] === 'DESC' ? -1 : 1;
      rows.sort((a, b) => (a[col] > b[col] ? dir : a[col] < b[col] ? -dir : 0));
      return { rows };
    }

    if (normalized.startsWith('DELETE FROM sqli_demo_tasks WHERE id > 3')) {
      seededTasks = initialTasks.map((t) => ({ ...t }));
      nextTaskId = 4;
      return { rows: [] };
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
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS sqli_demo_tasks (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        priority VARCHAR(20) DEFAULT 'MEDIUM',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const cnt = await pgPool.query('SELECT COUNT(*) FROM sqli_demo_tasks;');
    if (parseInt(cnt.rows[0].count, 10) === 0) {
      for (const t of initialTasks) {
        await pgPool.query('INSERT INTO sqli_demo_tasks (title, priority) VALUES ($1, $2);', [t.title, t.priority]);
      }
    }
    db = {
      mode: 'postgresql-live',
      query: (text, params) => pgPool.query(text, params)
    };
  } catch (err) {
    console.warn('⚠️ Live PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Vulnerable vs Parameterized SQL Visualizer (Educational Only)
// -----------------------------------------------------------------------------
app.post('/api/sqli/inspect-vulnerable', (req, res) => {
  const { email = "' OR '1'='1' -- ", password = 'wrong' } = req.body;

  // ❌ NEVER build SQL like this! Shown strictly so you can inspect the broken SQL.
  const unsafeSql = `SELECT * FROM users WHERE email = '${email}' AND password = '${password}'`;

  const hasQuoteBreak = String(email).includes("'") || String(password).includes("'");
  const hasComment = String(email).includes('--') || String(email).includes('/*');
  const hasTautology = /OR\s+['"]?\w+['"]?\s*=\s*['"]?\w+/i.test(String(email));
  const injectionDetected = hasQuoteBreak || hasComment || hasTautology;

  let simulatedBypassUser = null;
  if (hasTautology && hasQuoteBreak) {
    simulatedBypassUser = { id: seededUsers[0].id, email: seededUsers[0].email, role: seededUsers[0].role };
  }

  res.json({
    unsafeSqlBuilt: unsafeSql,
    analysis: {
      injectionDetected,
      hasQuoteBreak,
      hasComment,
      hasTautology,
      wouldBypassVulnerableLogin: Boolean(simulatedBypassUser),
      simulatedHijackedAccount: simulatedBypassUser
    },
    whatHappened: injectionDetected
      ? "Quotes broke out of the string literal, changing the SQL AST! `--` commented out the password check."
      : 'No SQL syntax characters detected—still fundamentally unsafe without parameterization.',
    safeAlternative: {
      sql: 'SELECT id, email, password_hash, role FROM users WHERE email = $1;',
      params: [email],
      explanation: 'PostgreSQL compiles the query plan first, then binds `$1` strictly as a literal string value.'
    }
  });
});

// -----------------------------------------------------------------------------
// 3. Safe Parameterized Login + Bcrypt Verification + Anti-Enumeration
// -----------------------------------------------------------------------------
app.post('/api/auth/safe-login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ success: false, error: 'Email and password strings are required.' });
  }

  const startedAt = performance.now();
  // Step 1: Parameterized lookup by email ONLY ($1)
  const sql = 'SELECT id, email, password_hash, role FROM users WHERE email = $1;';
  const result = await db.query(sql, [email.trim()]);
  const user = result.rows[0];

  // Step 2: Verify Bcrypt hash in JavaScript (constant-time comparison)
  const isPasswordValid = user ? await bcrypt.compare(password, user.password_hash) : false;
  const elapsedMs = Number((performance.now() - startedAt).toFixed(2));

  // Identical 401 message prevents User Enumeration
  if (!user || !isPasswordValid) {
    return res.status(401).json({
      success: false,
      error: 'Invalid email or password.',
      dbMode: db.mode,
      verificationTimeMs: elapsedMs,
      queryExecuted: { sql, params: [email.trim()] }
    });
  }

  res.json({
    success: true,
    message: 'Authenticated safely using parameterized SQL ($1) + bcrypt.compare()!',
    dbMode: db.mode,
    verificationTimeMs: elapsedMs,
    queryExecuted: { sql, params: [email.trim()] },
    user: { id: user.id, email: user.email, role: user.role }
  });
});

// -----------------------------------------------------------------------------
// 4. Multi-Param ($1, $2) Insert & Dynamic Identifier Allowlist (ORDER BY)
// -----------------------------------------------------------------------------
const SORT_COLUMN_ALLOWLIST = Object.freeze({
  id: 'id',
  title: 'title',
  priority: 'priority',
  created_at: 'created_at'
});

const ALLOWED_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH']);

app.post('/api/tasks', async (req, res) => {
  const { title, priority = 'MEDIUM' } = req.body;
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ success: false, error: 'Task title is required.' });
  }
  const safePriority = ALLOWED_PRIORITIES.has(String(priority).toUpperCase())
    ? String(priority).toUpperCase()
    : 'MEDIUM';

  const sql = 'INSERT INTO sqli_demo_tasks (title, priority) VALUES ($1, $2) RETURNING id, title, priority, created_at;';
  const result = await db.query(sql, [title.trim(), safePriority]);

  res.status(201).json({
    success: true,
    sqlExecuted: sql,
    paramsBound: [title.trim(), safePriority],
    task: result.rows[0],
    note: 'Notice: Even SQL syntax like DROP TABLE or quotes in title is stored harmlessly as literal text!'
  });
});

app.get('/api/tasks', async (req, res) => {
  const requestedSort = String(req.query.sortBy || 'id');
  const requestedOrder = String(req.query.order || 'asc').toLowerCase();
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const safeColumn = SORT_COLUMN_ALLOWLIST[requestedSort];
  if (!safeColumn) {
    return res.status(400).json({
      success: false,
      blockedBy: 'SORT_COLUMN_ALLOWLIST',
      error: `Rejected unsafe sortBy identifier '${requestedSort}'. Allowed: ${Object.keys(SORT_COLUMN_ALLOWLIST).join(', ')}`
    });
  }

  if (requestedOrder !== 'asc' && requestedOrder !== 'desc') {
    return res.status(400).json({
      success: false,
      blockedBy: 'DIRECTION_ALLOWLIST',
      error: "Rejected invalid order parameter. Allowed: 'asc' or 'desc'."
    });
  }

  const safeDirection = requestedOrder === 'desc' ? 'DESC' : 'ASC';
  let sql;
  let params = [];

  if (search) {
    sql = `SELECT id, title, priority, created_at FROM sqli_demo_tasks WHERE title ILIKE $1 ORDER BY ${safeColumn} ${safeDirection};`;
    params = [`%${search}%`];
  } else {
    sql = `SELECT id, title, priority, created_at FROM sqli_demo_tasks ORDER BY ${safeColumn} ${safeDirection};`;
  }

  const result = await db.query(sql, params);

  res.json({
    success: true,
    dbMode: db.mode,
    sqlExecuted: sql,
    paramsBound: params,
    tasks: result.rows
  });
});

app.post('/api/tasks/reset', async (req, res) => {
  await db.query('DELETE FROM sqli_demo_tasks WHERE id > 3;');
  res.json({ success: true, message: 'Tasks reset to seeded rows.' });
});

// -----------------------------------------------------------------------------
// 5. Professional Interactive Learning Dashboard
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 1: SQL Injection & Safe PostgreSQL Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b;
      --text:#f8fafc; --muted:#94a3b8; --blue:#38bdf8; --indigo:#818cf8;
      --green:#34d399; --red:#f87171; --amber:#fbbf24;
    }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#111b33 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:24px; padding-bottom:18px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; background:rgba(56,189,248,0.14); color:var(--blue); border:1px solid rgba(56,189,248,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#38bdf8); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.96rem; margin-top:4px; }
    .mode-pill { padding:8px 14px; border-radius:10px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:var(--green); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:20px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; box-shadow:0 10px 30px rgba(0,0,0,0.28); margin-bottom:18px; }
    .card h2 { font-size:1.1rem; font-weight:700; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:14px; }
    label { display:block; font-size:0.78rem; font-weight:600; color:var(--muted); margin-bottom:5px; text-transform:uppercase; letter-spacing:0.04em; }
    input, select { width:100%; padding:10px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.84rem; margin-bottom:12px; outline:none; }
    input:focus, select:focus { border-color:var(--blue); }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }
    button { padding:9px 14px; border-radius:8px; border:none; font-weight:600; font-size:0.82rem; cursor:pointer; transition:transform 0.12s,opacity 0.15s; }
    button:hover { opacity:0.92; transform:translateY(-1px); }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-green { background:#059669; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .sql-compare { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px; }
    @media (max-width:720px) { .sql-compare { grid-template-columns:1fr; } }
    .sql-box { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; word-break:break-word; white-space:pre-wrap; }
    .sql-box.unsafe { border-color:rgba(248,113,113,0.45); color:#fecaca; }
    .sql-box.safe { border-color:rgba(52,211,153,0.45); color:#a7f3d0; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:13px; font-family:'JetBrains Mono',monospace; font-size:0.79rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:250px; overflow:auto; }
    table { width:100%; border-collapse:collapse; margin-top:10px; font-size:0.84rem; }
    th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.75rem; text-transform:uppercase; }
    .tag { display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.72rem; font-weight:700; background:rgba(56,189,248,0.14); color:var(--blue); }
    .interview { background:linear-gradient(135deg,#0f172a,#172036); border:1px solid #334155; border-radius:14px; padding:18px; }
    .interview h3 { color:var(--amber); font-size:1rem; margin-bottom:8px; }
    .interview p { color:#cbd5e1; font-size:0.88rem; margin-bottom:6px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 1 • SQL Injection Recap</span>
        <h1>SQL Injection &amp; Safe PostgreSQL Lab</h1>
        <p class="subtitle">Inspect unsafe string concatenation, test parameterized <code>$1, $2</code> queries, Bcrypt login verification, and dynamic <code>ORDER BY</code> allowlists.</p>
      </div>
      <div class="mode-pill" id="dbModePill">DB Mode: checking...</div>
    </header>

    <div class="grid-2">
      <!-- Panel 1: Login & Query Inspector -->
      <div class="card">
        <h2><span>🔍</span> 1. SQLi Query Inspector &amp; Safe Bcrypt Login</h2>
        <p class="hint">Try an SQLi payload or valid credentials. Compare what string concatenation builds vs what PostgreSQL actually executes with <code>$1</code>.</p>

        <div class="btn-row">
          <button class="btn-red" onclick="setLoginPreset(\"' OR '1'='1' -- \",'anything')">Preset: OR 1=1 Attack</button>
          <button class="btn-amber" onclick="setLoginPreset(\"admin@company.com' --\",'wrong')">Preset: Admin Comment Bypass</button>
          <button class="btn-ghost" onclick="setLoginPreset('alice@company.com','WrongPass')">Preset: Wrong Password (401)</button>
          <button class="btn-green" onclick="setLoginPreset('alice@company.com','AlicePass123!')">Preset: Valid Alice</button>
        </div>

        <label for="emailInput">Email Input</label>
        <input id="emailInput" value="' OR '1'='1' -- " />
        <label for="passwordInput">Password Input</label>
        <input id="passwordInput" value="anything" />

        <div class="btn-row">
          <button class="btn-amber" onclick="inspectVulnerable()">Inspect Unsafe vs $1 Diff</button>
          <button class="btn-blue" onclick="runSafeLogin()">Execute Safe Login ($1 + Bcrypt)</button>
        </div>

        <div class="sql-compare">
          <div class="sql-box unsafe" id="unsafeBox"><strong>❌ Unsafe Concatenated SQL:</strong>\nClick "Inspect Unsafe vs $1 Diff"</div>
          <div class="sql-box safe" id="safeBox"><strong>✅ Parameterized SQL ($1):</strong>\nSELECT id, email, password_hash, role FROM users WHERE email = $1;</div>
        </div>
        <div class="terminal" id="loginTerminal">// Login &amp; SQLi inspection output appears here...</div>
      </div>

      <!-- Panel 2: Multi-Param Insert ($1, $2) & Allowlist Sorting -->
      <div class="card">
        <h2><span>📋</span> 2. Multi-Param <code>$1, $2</code> Insert &amp; <code>ORDER BY</code> Allowlist</h2>
        <p class="hint">Parameterized queries treat <code>DROP TABLE</code> in task titles as literal strings, while <code>ORDER BY</code> requires a strict column allowlist.</p>

        <label for="newTaskTitle">New Task Title (<code>$1</code>)</label>
        <input id="newTaskTitle" value="Test'); DROP TABLE sqli_demo_tasks; --" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label for="newTaskPriority">Priority (<code>$2</code>)</label>
            <select id="newTaskPriority">
              <option value="LOW">LOW</option>
              <option value="MEDIUM" selected>MEDIUM</option>
              <option value="HIGH">HIGH</option>
            </select>
          </div>
          <div style="display:flex; align-items:flex-end; padding-bottom:12px; gap:8px;">
            <button class="btn-green" style="width:100%;" onclick="createTask()">INSERT ($1, $2)</button>
            <button class="btn-ghost" onclick="resetTasks()">Reset</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1.2fr 1fr 0.8fr; gap:8px;">
          <div>
            <label for="searchBox">Search (<code>ILIKE $1</code>)</label>
            <input id="searchBox" placeholder="Optional filter..." />
          </div>
          <div>
            <label for="sortByInput">sortBy (Allowlisted)</label>
            <input id="sortByInput" value="created_at" />
          </div>
          <div>
            <label for="orderInput">order</label>
            <select id="orderInput">
              <option value="asc">asc</option>
              <option value="desc" selected>desc</option>
            </select>
          </div>
        </div>

        <div class="btn-row">
          <button class="btn-blue" onclick="loadTasks()">Run Query</button>
          <button class="btn-red" onclick="testBadSort()">Attack: sortBy=id; DROP TABLE</button>
        </div>

        <div class="terminal" id="tasksSqlTerminal" style="max-height:110px; margin-bottom:10px;">// Executed SQL &amp; params appear here...</div>
        <table>
          <thead><tr><th>ID</th><th>Title</th><th>Priority</th></tr></thead>
          <tbody id="tasksBody"></tbody>
        </table>
      </div>
    </div>

    <div class="interview">
      <h3><span>🎤</span> Interview Gold &amp; Common Mistakes</h3>
      <p><strong>Why don't <code>$1</code> placeholders work for <code>ORDER BY</code> or table names?</strong> PostgreSQL only binds <em>data values</em> to placeholders—not SQL schema identifiers. Dynamic sorting must always map user input through a strict server-side allowlist (<code>SORT_COLUMN_ALLOWLIST</code>) before interpolating the column name.</p>
      <p><strong>Why never check passwords in SQL (<code>WHERE email=$1 AND password=$2</code>)?</strong> Passwords are stored as salted Bcrypt/Scrypt hashes, so matching happens in Node.js via constant-time <code>bcrypt.compare()</code> after fetching the user by email alone.</p>
    </div>
  </div>

  <script>
    function setLoginPreset(email, password) {
      document.getElementById('emailInput').value = email;
      document.getElementById('passwordInput').value = password;
    }

    async function inspectVulnerable() {
      const r = await fetch('/api/sqli/inspect-vulnerable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: document.getElementById('emailInput').value,
          password: document.getElementById('passwordInput').value
        })
      });
      const data = await r.json();
      document.getElementById('unsafeBox').textContent = '❌ Unsafe Concatenated SQL:\\n' + data.unsafeSqlBuilt;
      document.getElementById('safeBox').textContent =
        '✅ Parameterized SQL ($1):\\n' + data.safeAlternative.sql + '\\nParams: ' + JSON.stringify(data.safeAlternative.params);
      document.getElementById('loginTerminal').textContent = JSON.stringify(data, null, 2);
    }

    async function runSafeLogin() {
      const r = await fetch('/api/auth/safe-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: document.getElementById('emailInput').value,
          password: document.getElementById('passwordInput').value
        })
      });
      const data = await r.json();
      if (data.dbMode) document.getElementById('dbModePill').textContent = 'DB Mode: ' + data.dbMode;
      document.getElementById('loginTerminal').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(data, null, 2);
    }

    async function createTask() {
      const r = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('newTaskTitle').value,
          priority: document.getElementById('newTaskPriority').value
        })
      });
      const data = await r.json();
      document.getElementById('tasksSqlTerminal').textContent = JSON.stringify(data, null, 2);
      await loadTasks();
    }

    async function loadTasks() {
      const sortBy = document.getElementById('sortByInput').value;
      const order = document.getElementById('orderInput').value;
      const search = document.getElementById('searchBox').value;
      const qs = new URLSearchParams({ sortBy, order });
      if (search) qs.set('search', search);

      const r = await fetch('/api/tasks?' + qs.toString());
      const data = await r.json();
      if (data.dbMode) document.getElementById('dbModePill').textContent = 'DB Mode: ' + data.dbMode;
      document.getElementById('tasksSqlTerminal').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify({
        sqlExecuted: data.sqlExecuted,
        paramsBound: data.paramsBound,
        error: data.error
      }, null, 2);

      const tbody = document.getElementById('tasksBody');
      tbody.innerHTML = '';
      (data.tasks || []).forEach(function (t) {
        const tr = document.createElement('tr');
        const tdId = document.createElement('td'); tdId.textContent = '#' + t.id;
        const tdTitle = document.createElement('td'); tdTitle.textContent = t.title;
        const tdPri = document.createElement('td');
        const span = document.createElement('span'); span.className = 'tag'; span.textContent = t.priority;
        tdPri.appendChild(span);
        tr.appendChild(tdId); tr.appendChild(tdTitle); tr.appendChild(tdPri);
        tbody.appendChild(tr);
      });
    }

    function testBadSort() {
      document.getElementById('sortByInput').value = 'id; DROP TABLE sqli_demo_tasks;--';
      loadTasks();
    }

    async function resetTasks() {
      await fetch('/api/tasks/reset', { method: 'POST' });
      document.getElementById('sortByInput').value = 'id';
      await loadTasks();
    }

    inspectVulnerable();
    loadTasks();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🛡️ Section 1 (SQL Injection Recap) running at http://localhost:${PORT} [${db.mode}]\n`);
    });
  });
}

module.exports = { app, initDb, SORT_COLUMN_ALLOWLIST };
