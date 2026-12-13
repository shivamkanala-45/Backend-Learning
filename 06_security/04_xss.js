// =============================================================================
// 💉 SECURITY SECTION 4: XSS (Cross-Site Scripting) — Complete Consolidated Guide
// =============================================================================
//
// 🧠 1. WHAT IS XSS & HOW DOES INJECTED JAVASCRIPT EXECUTE?
// -----------------------------------------------------------------------------
// Cross-Site Scripting (XSS) happens when untrusted user input is rendered in a
// browser as executable HTML/JavaScript instead of plain text.
//
// Why does that happen? Because the browser parses HTML tags (`<img>`, `<svg>`,
// `<script>`) and event attributes (`onerror="..."`) if the frontend inserts
// untrusted text into an HTML-parsing sink!
//
// 🔄 2. STORED XSS ATTACK FLOW (TASK MANAGEMENT EXAMPLE):
// -----------------------------------------------------------------------------
//   Step 1 (Attacker): Submits a task title containing markup/JS, e.g.:
//           `Fix bug <img src="invalid" onerror="...">`
//           (Note: Our lab uses harmless UI banner updates—never steal cookies/tokens!)
//   Step 2 (Express):  `POST /api/tasks` validates & accepts the string.
//   Step 3 (Database): PostgreSQL stores the string literally via `$1, $2`:
//           `INSERT INTO tasks (title, author) VALUES ($1, $2)`
//           (Remember: Parameterized SQL prevents SQL Injection, NOT XSS!)
//   Step 4 (Victim):   Another user opens the team board (`GET /api/tasks`).
//   Step 5 (Frontend): Code renders `task.title` UNSAFELY via `innerHTML`.
//   Step 6 (Browser):  Browser parses the tag, fires `onerror`, and runs the
//           attacker's JavaScript inside the victim's browser session!
//
// ⚠️ Why user-generated content must NOT be blindly trusted:
// Anyone can bypass frontend forms using `curl` or Postman and send arbitrary
// strings to your Express API.
//
// ⚔️ 3. UNSAFE `innerHTML` vs SAFE `textContent` & REACT ESCAPING:
// -----------------------------------------------------------------------------
//   • `el.innerHTML = task.title`  --> ❌ UNSAFE! Runs HTML parser + JS events.
//   • `el.textContent = task.title`--> ✅ SAFE! Inserts literal characters only.
//   • React JSX `<h3>{task.title}</h3>` --> ✅ SAFE BY DEFAULT! React auto-escapes
//     text expressions into literal text nodes (`<` → `&lt;`).
//   • React `dangerouslySetInnerHTML={{ __html: html }}` --> ❌ DANGEROUS!
//     Intentionally bypasses React's escaping—behaves just like `innerHTML`.
//     Only use it after sanitizing with a trusted library like DOMPurify!
//
// 🛡️ 4. ZOD VALIDATION vs ESCAPING vs SANITIZATION:
// -----------------------------------------------------------------------------
//   1. VALIDATION (Zod on Backend):
//      Enforces shape, types, string lengths (`.min(3).max(120)`), enums, and
//      safe URL protocols (`http://` or `https://`—blocking `javascript:`).
//      ⚠️ WHY ZOD ALONE DOES NOT PREVENT XSS:
//      `"Check 5 < 10 & <img src=x>"` is a valid string of length 26, so Zod
//      ACCEPTS it! Rejecting `<` or `>` in Zod breaks legitimate text.
//   2. ESCAPING / OUTPUT ENCODING (At Render Time):
//      Converts `<`, `>`, `&`, `"`, `'` into `&lt;`, `&gt;`, etc. (or uses
//      `textContent` / React `{value}`). Keep raw text in PostgreSQL so you
//      don't cause double-escaping (`&amp;amp;`) across mobile apps/exports!
//   3. SANITIZATION (DOMPurify for Rich HTML):
//      When rich formatting IS required (e.g. blog editor, Markdown HTML), strip
//      dangerous tags/attributes while keeping safe ones (`<b>`, `<i>`, `<p>`):
//        // Browser: DOMPurify.sanitize(dirtyHtml)
//        // Node.js: createDOMPurify.sanitize(dirtyHtml) (`isomorphic-dompurify`)
//      NEVER write regex filters like `.replace(/<script>/gi, '')`—attackers
//      easily bypass regexes!
//
// 🧱 5. CONTENT SECURITY POLICY (CSP) AS DEFENSE-IN-DEPTH:
// -----------------------------------------------------------------------------
// Even if a rendering bug slips into production, sending a strict HTTP header:
//   `Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'`
// instructs the browser to BLOCK inline `<script>` tags and inline event handlers
// like `onerror="..."`!
//
// 🤝 6. BACKEND vs FRONTEND RESPONSIBILITIES:
// -----------------------------------------------------------------------------
//   • BACKEND: Zod validation, `http(s)://` URL checks, parameterized SQL,
//     CSP & `X-Content-Type-Options: nosniff` headers, `httpOnly` auth cookies,
//     and DOMPurify sanitization when storing/serving rich HTML.
//   • FRONTEND: Default to `textContent` / React `{value}`, avoid `innerHTML`
//     and `dangerouslySetInnerHTML`, sanitize rich HTML with DOMPurify before
//     rendering, and validate `<a href>` URLs.
//
// ❌ 7. COMMON MISTAKES:
// -----------------------------------------------------------------------------
//   • Storing JWT Access Tokens in `localStorage` (XSS can read it—prefer
//     memory + `httpOnly` Refresh Cookies!).
//   • Assuming `httpOnly` cookies solve XSS (XSS can still call APIs on the
//     user's behalf inside the same origin).
//   • Writing custom regex tag strippers or storing HTML-escaped strings in DB.
// =============================================================================

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const { z } = require('zod');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 9104;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. PostgreSQL Layer (Live Pool when USE_POSTGRES=true, else Portable Simulator)
// -----------------------------------------------------------------------------
const memoryTasks = [
  { id: 1, title: 'Review Express routes and Zod schemas', author: 'alice', docs_url: 'https://expressjs.com' }
];
let nextId = 2;

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    if (normalized.startsWith('CREATE TABLE IF NOT EXISTS')) return { rows: [] };
    if (normalized.startsWith('INSERT INTO xss_recap_tasks')) {
      const row = { id: nextId++, title: params[0], author: params[1], docs_url: params[2] };
      memoryTasks.push(row);
      return { rows: [row] };
    }
    if (normalized.startsWith('SELECT id, title, author, docs_url FROM xss_recap_tasks')) {
      return { rows: [...memoryTasks] };
    }
    if (normalized.startsWith('DELETE FROM xss_recap_tasks WHERE id > 1')) {
      memoryTasks.splice(1);
      nextId = 2;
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
      CREATE TABLE IF NOT EXISTS xss_recap_tasks (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        author VARCHAR(60) DEFAULT 'member',
        docs_url TEXT
      );
    `);
    const cnt = await pgPool.query('SELECT COUNT(*) FROM xss_recap_tasks;');
    if (parseInt(cnt.rows[0].count, 10) === 0) {
      await pgPool.query(
        'INSERT INTO xss_recap_tasks (title, author, docs_url) VALUES ($1, $2, $3);',
        ['Review Express routes and Zod schemas', 'alice', 'https://expressjs.com']
      );
    }
    db = { mode: 'postgresql-live', query: (t, p) => pgPool.query(t, p) };
  } catch (err) {
    console.warn('⚠️ Live PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Security Helpers: Zod Validation, Output Escaping & CSP Middleware
// -----------------------------------------------------------------------------
function isSafeHttpUrl(rawUrl) {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const taskSchema = z.object({
  title: z.string({ error: 'Title must be a string' }).trim().min(3).max(150),
  author: z.string().trim().min(1).max(60).default('member'),
  docsUrl: z
    .string()
    .trim()
    .optional()
    .refine((u) => isSafeHttpUrl(u), 'Only http:// and https:// URLs are allowed')
});

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function strictCspMiddleware(req, res, next) {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}

// -----------------------------------------------------------------------------
// 3. API Routes (Stored XSS Flow + Zod Validation + CSP Demo)
// -----------------------------------------------------------------------------
app.get('/api/tasks', strictCspMiddleware, async (req, res) => {
  const result = await db.query('SELECT id, title, author, docs_url FROM xss_recap_tasks ORDER BY id ASC;');
  res.json({
    success: true,
    dbMode: db.mode,
    tasks: result.rows.map((row) => ({
      ...row,
      reactEscapedPreview: escapeHtml(row.title)
    }))
  });
});

app.post('/api/tasks', strictCspMiddleware, async (req, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      errors: parsed.error.issues.map((i) => ({ field: i.path.join('.') || 'body', message: i.message }))
    });
  }

  const { title, author, docsUrl } = parsed.data;
  const result = await db.query(
    'INSERT INTO xss_recap_tasks (title, author, docs_url) VALUES ($1, $2, $3) RETURNING id, title, author, docs_url;',
    [title, author, docsUrl || null]
  );

  res.status(201).json({
    success: true,
    dbMode: db.mode,
    task: result.rows[0],
    note: 'Zod validated structure & URL protocol, and DB stored raw text. Safe frontend rendering (textContent / React JSX) prevents XSS!'
  });
});

app.post('/api/tasks/reset', async (req, res) => {
  await db.query('DELETE FROM xss_recap_tasks WHERE id > 1;');
  res.json({ success: true });
});

app.get('/csp-demo.js', strictCspMiddleware, (req, res) => {
  res.type('application/javascript').send(
    "document.getElementById('status').textContent = 'Same-origin script allowed by CSP; inline onerror blocked!';"
  );
});

app.get('/csp-protected-demo', strictCspMiddleware, (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Strict CSP Demo</title></head>
<body>
  <h2>Strict Content-Security-Policy (script-src 'self')</h2>
  <p id="status">Loading...</p>
  <img src="broken" onerror="document.getElementById('status').textContent='Inline JS ran (CSP failed)'">
  <script src="/csp-demo.js"></script>
</body>
</html>`);
});

// -----------------------------------------------------------------------------
// 4. Interactive XSS Learning Lab UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Section 4: XSS Complete Lab</title>
  <style>
    body { font-family: system-ui, sans-serif; background:#090d16; color:#f3f4f6; padding:28px; max-width:980px; margin:0 auto; line-height:1.6; }
    .card { background:#111827; border:1px solid #1f2937; border-radius:12px; padding:18px; margin-bottom:16px; }
    .grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
    input { width:100%; padding:9px; margin:6px 0 10px; background:#050811; color:#f3f4f6; border:1px solid #374151; border-radius:6px; font-family:monospace; }
    button, a.btn { display:inline-block; padding:9px 14px; border:none; border-radius:6px; background:#7c3aed; color:#fff; font-weight:600; cursor:pointer; text-decoration:none; margin:4px 6px 8px 0; font-size:0.85rem; }
    .muted { background:#374151; }
    .warn { background:#b45309; }
    .banner { padding:10px 12px; border-radius:8px; background:#050811; border:1px solid #1f2937; color:#34d399; font-family:monospace; margin-bottom:14px; }
    .banner.hit { border-color:#f87171; color:#f87171; }
    .row { background:#050811; border:1px solid #1f2937; padding:8px 10px; border-radius:6px; margin-top:8px; }
  </style>
</head>
<body>
  <h1>Section 4: XSS (Cross-Site Scripting) Complete Lab</h1>
  <div id="monitor" class="banner">[Monitor] Safe state: no injected handler has executed.</div>

  <div class="card">
    <input id="title" value="Update task board UI" />
    <input id="docsUrl" value="https://expressjs.com" />
    <button onclick="saveTask()">Save Task (Zod + DB)</button>
    <button class="warn" onclick="loadHarmlessDemo()">Load Harmless Demo Input</button>
    <button class="muted" onclick="resetTasks()">Reset</button>
    <a class="btn muted" href="/csp-protected-demo" target="_blank">Open Strict CSP Demo ↗</a>
    <div id="apiMsg" style="font-family:monospace;font-size:0.82rem;color:#93c5fd;margin-top:8px;"></div>
  </div>

  <div class="grid">
    <div class="card">
      <h3 style="color:#f87171;">Unsafe Render (innerHTML)</h3>
      <div id="unsafeList"></div>
    </div>
    <div class="card">
      <h3 style="color:#34d399;">Safe Render (textContent)</h3>
      <div id="safeList"></div>
    </div>
  </div>

  <script>
    function loadHarmlessDemo() {
      document.getElementById('title').value =
        'Review <img src="x" onerror="var m=document.getElementById(\\'monitor\\');m.className=\\'banner hit\\';m.textContent=\\'[Demo] Stored XSS ran via innerHTML!\\'">';
    }
    async function loadTasks() {
      const m = document.getElementById('monitor');
      m.className = 'banner';
      m.textContent = '[Monitor] Safe state: no injected handler has executed.';
      const r = await fetch('/api/tasks');
      const data = await r.json();
      const unsafe = document.getElementById('unsafeList');
      const safe = document.getElementById('safeList');
      unsafe.innerHTML = '';
      safe.innerHTML = '';
      data.tasks.forEach(t => {
        const u = document.createElement('div');
        u.className = 'row';
        u.innerHTML = '#' + t.id + ': ' + t.title;
        unsafe.appendChild(u);

        const s = document.createElement('div');
        s.className = 'row';
        s.textContent = '#' + t.id + ': ' + t.title;
        safe.appendChild(s);
      });
    }
    async function saveTask() {
      const r = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('title').value,
          docsUrl: document.getElementById('docsUrl').value
        })
      });
      document.getElementById('apiMsg').textContent = JSON.stringify(await r.json());
      await loadTasks();
    }
    async function resetTasks() {
      await fetch('/api/tasks/reset', { method: 'POST' });
      await loadTasks();
    }
    loadTasks();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n💉 Section 4 (XSS) running at http://localhost:${PORT}\n`);
    });
  });
}

module.exports = { app, initDb, taskSchema, escapeHtml, isSafeHttpUrl, strictCspMiddleware };
