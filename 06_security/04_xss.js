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
//   Step 3 (Database): PostgreSQL stores the string literally via `$1, $2, $3`:
//           `INSERT INTO xss_recap_tasks (title, author, docs_url) VALUES ($1, $2, $3)`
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
//      Enforces shape, types, string lengths (`.min(3).max(150)`), enums, and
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
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const { z } = require('zod');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9104;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. PostgreSQL Layer (Live Pool when USE_POSTGRES=true, else Portable Simulator)
// -----------------------------------------------------------------------------
const initialTasks = [
  { id: 1, title: 'Review Express routes and Zod schemas', author: 'alice', docs_url: 'https://expressjs.com' },
  { id: 2, title: 'Verify 5 < 10 rule in validation middleware', author: 'bob', docs_url: 'https://zod.dev' }
];
let memoryTasks = initialTasks.map((t) => ({ ...t }));
let nextId = 3;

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
    if (normalized.startsWith('DELETE FROM xss_recap_tasks WHERE id > 2')) {
      memoryTasks = initialTasks.map((t) => ({ ...t }));
      nextId = 3;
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
      for (const t of initialTasks) {
        await pgPool.query(
          'INSERT INTO xss_recap_tasks (title, author, docs_url) VALUES ($1, $2, $3);',
          [t.title, t.author, t.docs_url]
        );
      }
    }
    db = { mode: 'postgresql-live', query: (t, p) => pgPool.query(t, p) };
  } catch (err) {
    console.warn('⚠️ Live PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Security Helpers: Zod Validation, Output Encoding & CSP Middleware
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
// 3. API Routes (Stored XSS Flow, Rendering Analyzer, Context Encoder, CSP)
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
    note: 'Zod validated structure & URL protocol, and DB stored raw text. Safe frontend rendering (textContent / React JSX) stops XSS!'
  });
});

app.post('/api/tasks/reset', async (req, res) => {
  await db.query('DELETE FROM xss_recap_tasks WHERE id > 2;');
  res.json({ success: true, message: 'Tasks reset.' });
});

// Multi-context & Rendering analyzer endpoint
app.post('/api/xss/analyze', strictCspMiddleware, (req, res) => {
  const { input = '', url = '' } = req.body;
  const raw = String(input);
  const zodResult = taskSchema.safeParse({ title: raw, docsUrl: url || undefined });

  res.json({
    zodValidation: {
      passed: zodResult.success,
      reason: zodResult.success
        ? 'Passed type/length/URL rules—proving Zod alone does NOT block HTML tags like <img> or <b>!'
        : zodResult.error.issues.map((i) => i.message)
    },
    renderingModes: {
      innerHTML: { safe: false, behavior: 'Parses HTML tags and runs inline events like onerror.' },
      textContent: { safe: true, renderedText: raw },
      reactDefaultJsx: { safe: true, jsx: '<h3>{task.title}</h3>', htmlOutput: escapeHtml(raw) },
      reactDangerousHtml: {
        safe: false,
        jsx: '<div dangerouslySetInnerHTML={{ __html: cleanHtml }} />',
        note: 'Must ALWAYS sanitize with DOMPurify before passing HTML here!'
      }
    },
    contextEncoding: {
      htmlBodyEncoded: escapeHtml(raw),
      urlQueryEncoded: `/search?q=${encodeURIComponent(raw)}`,
      safeHrefUrl: isSafeHttpUrl(url) ? url || '(empty)' : 'BLOCKED (non-http/https protocol)'
    },
    domPurifyProductionSnippet: "const clean = DOMPurify.sanitize(dirtyHtml, { ALLOWED_TAGS: ['b','i','em','strong','p','a'] });"
  });
});

app.get('/api/security/headers-check', strictCspMiddleware, (req, res) => {
  res.json({
    success: true,
    headers: {
      'Content-Security-Policy': res.getHeader('Content-Security-Policy'),
      'X-Content-Type-Options': res.getHeader('X-Content-Type-Options')
    }
  });
});

app.get('/csp-demo.js', strictCspMiddleware, (req, res) => {
  res.type('application/javascript').send(
    "document.getElementById('status').textContent = 'Same-origin script allowed by CSP; inline onerror was blocked by browser!';"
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
// 4. Professional Interactive XSS Workbench UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 4: XSS Security Workbench</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --purple:#c084fc; --green:#34d399; --red:#f87171; --amber:#fbbf24; --blue:#38bdf8; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#201138 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:20px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(192,132,252,0.15); color:var(--purple); border:1px solid rgba(192,132,252,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#c084fc); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .mode-pill { padding:8px 14px; border-radius:10px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:var(--green); }
    .monitor { padding:12px 15px; border-radius:12px; background:var(--panel); border:1px solid rgba(52,211,153,0.4); color:var(--green); font-family:'JetBrains Mono',monospace; font-size:0.84rem; margin-bottom:18px; }
    .monitor.hit { border-color:rgba(248,113,113,0.65); color:var(--red); background:rgba(248,113,113,0.08); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.76rem; font-weight:600; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input { width:100%; padding:9px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button, a.btn { display:inline-block; padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; text-decoration:none; }
    .btn-purple { background:#7c3aed; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
    .row { background:var(--panel); border:1px solid var(--border); padding:9px 12px; border-radius:8px; margin-top:8px; font-size:0.86rem; }
    .matrix { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px; margin-top:8px; }
    .m-box { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:13px; font-size:0.83rem; }
    .check-item { display:flex; align-items:center; gap:9px; padding:6px 0; font-size:0.88rem; color:#cbd5e1; }
    .check-item input { width:auto; margin:0; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 4 • XSS &amp; Defense-in-Depth</span>
        <h1>XSS, Safe Rendering, Zod &amp; CSP Workbench</h1>
        <p class="subtitle">Trace Stored XSS end-to-end, compare <code>innerHTML</code> vs <code>textContent</code> &amp; React JSX, test Zod + context encoding, and inspect CSP headers.</p>
      </div>
      <div class="mode-pill" id="dbModePill">DB Mode: checking...</div>
    </header>

    <div id="monitor" class="monitor">[Harmless Educational Monitor] Safe state: no injected handler has executed.</div>

    <div class="grid-2">
      <!-- Stored XSS Task Creator -->
      <div class="card">
        <h2><span>💾</span> 1. Stored XSS Task Flow (Zod + PostgreSQL)</h2>
        <p class="hint">Submit a task to the DB and watch how the Unsafe vs Safe boards below render the exact same database row.</p>
        <div class="btn-row">
          <button class="btn-amber" onclick="presetHarmlessXss()">Preset: Harmless &lt;img onerror&gt;</button>
          <button class="btn-red" onclick="presetBadUrl()">Preset: javascript: URL (Zod Blocks)</button>
          <button class="btn-ghost" onclick="presetRichText()">Preset: &lt;b&gt;Formatted&lt;/b&gt; HTML</button>
        </div>
        <label>Task Title (3–150 chars)</label>
        <input id="title" value="Update task board UI" />
        <label>Docs URL (http:// or https:// only)</label>
        <input id="docsUrl" value="https://expressjs.com" />
        <div class="btn-row">
          <button class="btn-purple" onclick="saveTask()">Save Task (POST /api/tasks)</button>
          <button class="btn-blue" onclick="analyzeInput()">Analyze Rendering &amp; Contexts</button>
          <button class="btn-ghost" onclick="resetTasks()">Reset Board</button>
        </div>
        <div class="terminal" id="apiOut">// API response &amp; context analysis appear here...</div>
      </div>

      <!-- CSP & Validation vs Escaping vs Sanitization -->
      <div class="card">
        <h2><span>🛡️</span> 2. Validation vs Escaping vs Sanitization &amp; CSP</h2>
        <p class="hint">Understand what each defense layer actually stops.</p>
        <div class="matrix">
          <div class="m-box"><strong style="color:var(--blue);">Validation (Zod)</strong><br><span style="color:var(--muted);">Accepts/rejects shape, length, and <code>http(s)://</code> URLs. Does NOT stop <code>&lt;img&gt;</code> in valid strings.</span></div>
          <div class="m-box"><strong style="color:var(--green);">Escaping / textContent</strong><br><span style="color:var(--muted);">Render-time shield (<code>&lt;</code> → <code>&amp;lt;</code>, React <code>{title}</code>). Keeps DB raw!</span></div>
          <div class="m-box"><strong style="color:var(--purple);">Sanitization (DOMPurify)</strong><br><span style="color:var(--muted);">Cleans rich HTML via DOM allowlist when formatting is needed. Never use regex!</span></div>
          <div class="m-box"><strong style="color:var(--amber);">CSP Header</strong><br><span style="color:var(--muted);"><code>script-src 'self'</code> blocks inline scripts &amp; <code>onerror</code> as defense-in-depth.</span></div>
        </div>
        <div class="btn-row" style="margin-top:12px;">
          <button class="btn-blue" onclick="checkCspHeaders()">Inspect CSP Headers</button>
          <a class="btn btn-ghost" href="/csp-protected-demo" target="_blank">Open Strict CSP Demo Page ↗</a>
        </div>
        <div class="terminal" id="cspOut">// Click "Inspect CSP Headers" to view applied Express security headers...</div>
      </div>
    </div>

    <!-- Side-by-Side Unsafe vs Safe Rendering Boards -->
    <div class="grid-2">
      <div class="card" style="border-color:rgba(248,113,113,0.4);">
        <h2 style="color:var(--red);"><span>❌</span> Unsafe Board (innerHTML / dangerouslySetInnerHTML)</h2>
        <div id="unsafeList"></div>
      </div>
      <div class="card" style="border-color:rgba(52,211,153,0.4);">
        <h2 style="color:var(--green);"><span>✅</span> Safe Board (textContent / React {task.title})</h2>
        <div id="safeList"></div>
      </div>
    </div>

    <!-- Checklist -->
    <div class="card">
      <h2><span>✅</span> 3. Backend &amp; Frontend XSS Prevention Checklist</h2>
      <div class="check-item"><input type="checkbox" checked> Render user text with <code>textContent</code> or React JSX <code>{value}</code> (avoid <code>innerHTML</code> &amp; raw <code>dangerouslySetInnerHTML</code>).</div>
      <div class="check-item"><input type="checkbox" checked> Validate lengths, enums, and <code>http://</code>/<code>https://</code> URLs on the backend with Zod.</div>
      <div class="check-item"><input type="checkbox" checked> Store raw text in PostgreSQL; encode/escape at output to avoid double-escaping.</div>
      <div class="check-item"><input type="checkbox" checked> Use DOMPurify for rich HTML (never regex) and send <code>Content-Security-Policy</code> + <code>httpOnly</code> cookies.</div>
    </div>
  </div>

  <script>
    function presetHarmlessXss() {
      document.getElementById('title').value =
        'Review <img src="x" onerror="var m=document.getElementById(\\'monitor\\');m.className=\\'monitor hit\\';m.textContent=\\'[Harmless Demo] Stored XSS executed via innerHTML!\\'">';
      document.getElementById('docsUrl').value = 'https://expressjs.com';
    }
    function presetBadUrl() {
      document.getElementById('title').value = 'Click documentation link';
      document.getElementById('docsUrl').value = 'javascript:void(0)';
    }
    function presetRichText() {
      document.getElementById('title').value = '<b>Bold</b> & check 5 < 10';
      document.getElementById('docsUrl').value = 'https://zod.dev';
    }

    async function loadTasks() {
      const m = document.getElementById('monitor');
      m.className = 'monitor';
      m.textContent = '[Harmless Educational Monitor] Safe state: no injected handler has executed.';

      const r = await fetch('/api/tasks');
      const data = await r.json();
      if (data.dbMode) document.getElementById('dbModePill').textContent = 'DB Mode: ' + data.dbMode;

      const unsafe = document.getElementById('unsafeList');
      const safe = document.getElementById('safeList');
      unsafe.innerHTML = '';
      safe.innerHTML = '';

      data.tasks.forEach(function (t) {
        const u = document.createElement('div');
        u.className = 'row';
        u.innerHTML = '<strong>#' + t.id + ':</strong> ' + t.title;
        unsafe.appendChild(u);

        const s = document.createElement('div');
        s.className = 'row';
        s.textContent = '#' + t.id + ': ' + t.title + ' (React JSX escapes to: ' + t.reactEscapedPreview + ')';
        safe.appendChild(s);
      });
    }

    async function saveTask() {
      const r = await fetch('/api/tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('title').value,
          docsUrl: document.getElementById('docsUrl').value
        })
      });
      document.getElementById('apiOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function analyzeInput() {
      const r = await fetch('/api/xss/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: document.getElementById('title').value,
          url: document.getElementById('docsUrl').value
        })
      });
      document.getElementById('apiOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    async function checkCspHeaders() {
      const r = await fetch('/api/security/headers-check');
      document.getElementById('cspOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    async function resetTasks() {
      await fetch('/api/tasks/reset', { method: 'POST' });
      await loadTasks();
    }

    loadTasks();
    analyzeInput();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n💉 Section 4 (XSS Workbench) running at http://localhost:${PORT} [${db.mode}]\n`);
    });
  });
}

module.exports = { app, initDb, taskSchema, escapeHtml, isSafeHttpUrl, strictCspMiddleware };
