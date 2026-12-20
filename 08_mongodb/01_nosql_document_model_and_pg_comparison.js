// =============================================================================
// 🍃 SECTION 1: MongoDB Document Database, NoSQL vs Relational & Flexible Schema
// =============================================================================
//
// 🧠 1. WHAT IS A MONGODB DOCUMENT DATABASE?
// -----------------------------------------------------------------------------
// MongoDB is a **NoSQL Document Database**. Instead of splitting data across
// rigid rows and columns in multiple tables (like PostgreSQL), MongoDB stores
// each record as a self-contained, **JSON-like Document** (stored internally
// as **BSON** — Binary JSON, which adds extra types like `ObjectId` and `Date`).
//
// 🏢 REAL-WORLD ANALOGY: SPREADSHEET vs FOLDER OF DOSSIERS
// -----------------------------------------------------------------------------
// • RELATIONAL DB (PostgreSQL): Like strict Excel spreadsheets.
//   Every row in a sheet MUST have the exact same columns. If a task has 3
//   subtasks and 2 tags, you store the task in `tasks`, subtasks in `subtasks`,
//   tags in `task_tags`, and glue them together at query time with `JOIN`s!
// • DOCUMENT DB (MongoDB): Like a filing cabinet of JSON folders.
//   One folder holds the entire task—including its nested `author` object,
//   `tags` array, and `subtasks` list—all in ONE document!
//
// 🗂️ 2. DATABASE → COLLECTION → DOCUMENT (TERMINOLOGY MAP):
// -----------------------------------------------------------------------------
//   | Concept             | PostgreSQL (Relational) | MongoDB (Document NoSQL) |
//   |---------------------|-------------------------|--------------------------|
//   | Top-level container | Database                | Database                 |
//   | Group of records    | Table (`tasks`)         | Collection (`tasks`)     |
//   | Single record       | Row                     | Document (`{ ... }`)     |
//   | Field / Property    | Column (Fixed schema)   | Key-Value field (Flexible)|
//   | Record ID           | Primary Key (`SERIAL`)  | `_id` (`ObjectId`)       |
//   | Related data        | Foreign Key + `JOIN`    | Embedded docs OR ref     |
//
// 📄 3. JSON-LIKE DOCUMENT STRUCTURE (BSON):
// -----------------------------------------------------------------------------
//   {
//     "_id": ObjectId("67652a9f4c1b8a0012a9e101"),
//     "title": "Build Auth API",
//     "priority": "HIGH",
//     "tags": ["express", "jwt"],               // <-- Embedded Array
//     "author": { "name": "Alice", "id": 101 }, // <-- Nested Sub-document
//     "subtasks": [
//       { "text": "Hash passwords", "done": true },
//       { "text": "Issue JWT", "done": false }
//     ],
//     "createdAt": ISODate("2026-12-20T05:00:00Z")
//   }
//
// 🌊 4. FLEXIBLE SCHEMA (SCHEMA-LESS BY DEFAULT):
// -----------------------------------------------------------------------------
// In PostgreSQL, adding a new column (`due_date`) requires `ALTER TABLE tasks
// ADD COLUMN ...` and affects every row (NULL if empty).
// In MongoDB, documents inside the **same** `tasks` collection do NOT need
// identical fields!
//   • Document 1 might have `{ title: "Fix bug", priority: "HIGH" }`.
//   • Document 2 might have `{ title: "Launch v2", deadline: "...", checklist: [...] }`.
// ⚠️ WARNING: Uncontrolled schema flexibility can turn into messy bugs (`prio`
// vs `priority`, missing fields). That is why in File 03 we use **Mongoose ODM**
// to enforce clean application-level schemas!
//
// ⚔️ 5. POSTGRESQL vs MONGODB — WHEN TO CHOOSE WHICH?
// -----------------------------------------------------------------------------
//   Choose POSTGRESQL when:
//     • You have heavily relational data with complex multi-table JOINs.
//     • You need strict ACID guarantees & data integrity (banking, orders,
//       inventory, billing, foreign-key constraints).
//   Choose MONGODB when:
//     • Data is naturally hierarchical/nested (CMS pages, product catalogs
//       with wildly varying attributes, activity feeds, IoT logs).
//     • Schema evolves rapidly and horizontal sharding across servers is key.
// =============================================================================

const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 9301;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Educational In-Memory MongoDB Collection Simulator (Flexible Documents)
// -----------------------------------------------------------------------------
const initialCollectionDocs = [
  {
    _id: new mongoose.Types.ObjectId().toHexString(),
    title: 'Design REST API Architecture',
    priority: 'HIGH',
    tags: ['express', 'layered-mvc'],
    author: { name: 'Alice', role: 'backend' },
    subtasks: [
      { step: 'Create routes', done: true },
      { step: 'Add Zod validation', done: false }
    ],
    createdAt: new Date().toISOString()
  },
  {
    _id: new mongoose.Types.ObjectId().toHexString(),
    title: 'Buy cloud domain',
    // Notice: Flexible schema! No subtasks or author object—completely different fields!
    budgetUSD: 15,
    vendor: 'Cloudflare',
    createdAt: new Date().toISOString()
  }
];

let tasksCollection = initialCollectionDocs.map((d) => ({ ...d }));

// -----------------------------------------------------------------------------
// 2. API Endpoints: Data Model Comparison, Flexible Collection & DB Advisor
// -----------------------------------------------------------------------------
app.get('/api/compare/data-model', (req, res) => {
  res.json({
    relationalPostgres: {
      tablesRequired: 3,
      tasksTable: [{ id: 1, title: 'Design REST API Architecture', priority: 'HIGH', author_id: 101 }],
      subtasksTable: [
        { id: 10, task_id: 1, step: 'Create routes', done: true },
        { id: 11, task_id: 1, step: 'Add Zod validation', done: false }
      ],
      taskTagsTable: [
        { task_id: 1, tag: 'express' },
        { task_id: 1, tag: 'layered-mvc' }
      ],
      queryNeeded: 'SELECT ... FROM tasks JOIN subtasks ... JOIN task_tags ... WHERE tasks.id = $1;'
    },
    mongoDocument: {
      collectionsRequired: 1,
      document: tasksCollection[0],
      queryNeeded: 'db.tasks.findOne({ _id: ObjectId("...") })  // Single read, zero JOINs!'
    }
  });
});

app.get('/api/docs', (req, res) => {
  // Inspect distinct field keys across all documents to prove flexible schema
  const allKeys = new Set();
  tasksCollection.forEach((doc) => Object.keys(doc).forEach((k) => allKeys.add(k)));

  res.json({
    database: 'backend_learning_db',
    collection: 'tasks',
    documentCount: tasksCollection.length,
    uniqueFieldsSeenAcrossCollection: [...allKeys],
    documents: tasksCollection
  });
});

app.post('/api/docs', (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).length === 0) {
    return res.status(400).json({ success: false, error: 'Send a non-empty JSON object representing a document.' });
  }

  // MongoDB automatically assigns an ObjectId `_id` if client doesn't provide one
  const newDoc = {
    _id: new mongoose.Types.ObjectId().toHexString(),
    ...payload,
    createdAt: new Date().toISOString()
  };

  tasksCollection.push(newDoc);

  res.status(201).json({
    success: true,
    message: 'Inserted document into flexible `tasks` collection (no ALTER TABLE required!).',
    document: newDoc
  });
});

app.post('/api/docs/reset', (req, res) => {
  tasksCollection = initialCollectionDocs.map((d) => ({ ...d }));
  res.json({ success: true, message: 'Collection reset to initial flexible documents.' });
});

app.post('/api/compare/choose-db', (req, res) => {
  const { useCase = 'ecommerce-catalog' } = req.body;
  const recommendations = {
    'banking-ledger': {
      winner: 'PostgreSQL (Relational)',
      why: 'Financial transfers require strict multi-row ACID transactions, foreign keys, and exact numeric schemas.'
    },
    'ecommerce-catalog': {
      winner: 'MongoDB (Document NoSQL)',
      why: 'Laptops have RAM/CPU specs while T-shirts have size/color—flexible schemas & nested attributes shine here.'
    },
    'task-manager-auth': {
      winner: 'PostgreSQL (or MongoDB + Mongoose)',
      why: 'Both work well! PostgreSQL excels at strict user-to-task ownership JOINs; MongoDB excels if tasks embed rich nested checklists.'
    },
    'analytics-iot-logs': {
      winner: 'MongoDB (or Time-Series DB)',
      why: 'High write throughput, self-contained event payloads, and horizontal sharding across nodes.'
    }
  };

  res.json({
    useCase,
    ...(recommendations[useCase] || recommendations['ecommerce-catalog'])
  });
});

// -----------------------------------------------------------------------------
// 3. Colorful Interactive MongoDB Document & Comparison Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 1: MongoDB Document DB vs PostgreSQL</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --green:#10b981; --emerald:#34d399; --cyan:#22d3ee; --violet:#a78bfa; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 12% 10%, rgba(16,185,129,0.18), transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(34,211,238,0.14), transparent 40%),
        var(--bg);
      color:var(--text);
      padding:28px 18px 60px;
      line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:24px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(16,185,129,0.18); color:var(--emerald); border:1px solid rgba(52,211,153,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#34d399,#22d3ee,#a78bfa); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    textarea, select { width:100%; padding:10px 12px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.8rem; margin-bottom:10px; }
    textarea { height:125px; resize:vertical; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border:none; border-radius:8px; font-weight:700; font-size:0.81rem; cursor:pointer; color:#fff; }
    .b-green { background:linear-gradient(135deg,#10b981,#059669); }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-violet { background:linear-gradient(135deg,#8b5cf6,#6366f1); }
    .b-ghost { background:#1e293b; border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:280px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.83rem; margin-top:8px; }
    th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.74rem; text-transform:uppercase; }
    .pill { display:inline-block; padding:3px 9px; border-radius:999px; font-size:0.73rem; font-family:'JetBrains Mono',monospace; background:#1e293b; color:var(--emerald); margin:2px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">08_mongodb • Section 1 • Document Model</span>
        <h1>MongoDB Document Database vs PostgreSQL</h1>
        <p class="subtitle">Explore Database → Collection → Document, JSON/BSON nesting, Flexible Schema playground, and SQL vs NoSQL trade-offs.</p>
      </div>
      <button class="b-ghost" onclick="resetDocs()">Reset Collection</button>
    </header>

    <!-- SQL vs Document Structural Comparison -->
    <div class="card">
      <h2><span>⚔️</span> 1. Same Data: 3 PostgreSQL Tables (<code>JOIN</code>) vs 1 MongoDB Document</h2>
      <div class="grid-2" style="margin-bottom:0;">
        <div>
          <p class="hint" style="color:var(--cyan);">PostgreSQL Normalized Tables (<code>tasks</code> + <code>subtasks</code> + <code>task_tags</code>)</p>
          <div class="terminal" id="pgModelBox">Loading...</div>
        </div>
        <div>
          <p class="hint" style="color:var(--emerald);">MongoDB Single Nested Document (<code>db.tasks.findOne()</code>)</p>
          <div class="terminal" id="mongoModelBox">Loading...</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <!-- Flexible Schema Playground -->
      <div class="card">
        <h2><span>🌊</span> 2. Flexible Schema Collection Playground</h2>
        <p class="hint">Insert documents with completely different shapes into the same <code>tasks</code> collection—no <code>ALTER TABLE</code> needed!</p>
        <div class="btn-row">
          <button class="b-cyan" onclick="presetProduct()">Preset: Nested E-Commerce Item</button>
          <button class="b-violet" onclick="presetEvent()">Preset: Activity Log Doc</button>
        </div>
        <textarea id="docInput"></textarea>
        <button class="b-green" onclick="insertDoc()">Insert Document into Collection</button>
        <div id="fieldsFound" style="margin-top:10px;"></div>
        <div class="terminal" id="collectionBox" style="margin-top:10px;">Loading collection...</div>
      </div>

      <!-- PostgreSQL vs MongoDB Advisor & Map -->
      <div class="card">
        <h2><span>🧭</span> 3. PostgreSQL vs MongoDB Decision Advisor</h2>
        <p class="hint">Pick a real backend scenario to see which database model fits best and why.</p>
        <select id="useCaseSelect" onchange="checkAdvisor()">
          <option value="banking-ledger">Banking &amp; Payments Ledger (ACID + Foreign Keys)</option>
          <option value="ecommerce-catalog" selected>E-Commerce Catalog (Varying Product Specs)</option>
          <option value="task-manager-auth">Task Manager with Users &amp; Auth</option>
          <option value="analytics-iot-logs">High-Volume IoT / Event Logs</option>
        </select>
        <div class="terminal" id="advisorBox" style="margin-bottom:14px;">Loading...</div>

        <h3 style="font-size:0.95rem; margin-bottom:6px;">Terminology Translation</h3>
        <table>
          <thead><tr><th>PostgreSQL</th><th>MongoDB</th></tr></thead>
          <tbody>
            <tr><td>Database</td><td>Database</td></tr>
            <tr><td>Table</td><td>Collection</td></tr>
            <tr><td>Row</td><td>Document (BSON/JSON)</td></tr>
            <tr><td>Primary Key (<code>SERIAL</code>)</td><td><code>_id</code> (<code>ObjectId</code>)</td></tr>
            <tr><td><code>JOIN</code> across tables</td><td>Embedded sub-docs or <code>$lookup</code></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    function presetProduct() {
      document.getElementById('docInput').value = JSON.stringify({
        title: 'Gaming Laptop SKU-99',
        specs: { cpu: 'Ryzen 9', ramGB: 32 },
        tags: ['electronics', 'in-stock']
      }, null, 2);
    }

    function presetEvent() {
      document.getElementById('docInput').value = JSON.stringify({
        event: 'USER_LOGIN',
        device: 'Chrome on Windows',
        geo: { country: 'IN', city: 'Surat' }
      }, null, 2);
    }

    async function loadModelComparison() {
      const r = await fetch('/api/compare/data-model');
      const data = await r.json();
      document.getElementById('pgModelBox').textContent = JSON.stringify(data.relationalPostgres, null, 2);
      document.getElementById('mongoModelBox').textContent = JSON.stringify(data.mongoDocument, null, 2);
    }

    async function loadDocs() {
      const r = await fetch('/api/docs');
      const data = await r.json();
      const box = document.getElementById('fieldsFound');
      box.innerHTML = '<span style="font-size:0.78rem;color:#94a3b8;">Keys across collection: </span>';
      data.uniqueFieldsSeenAcrossCollection.forEach(function (k) {
        const span = document.createElement('span'); span.className = 'pill'; span.textContent = k;
        box.appendChild(span);
      });
      document.getElementById('collectionBox').textContent = JSON.stringify(data.documents, null, 2);
    }

    async function insertDoc() {
      let body;
      try {
        body = JSON.parse(document.getElementById('docInput').value);
      } catch {
        alert('Invalid JSON syntax!');
        return;
      }
      await fetch('/api/docs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      await loadDocs();
    }

    async function resetDocs() {
      await fetch('/api/docs/reset', { method: 'POST' });
      await loadDocs();
    }

    async function checkAdvisor() {
      const r = await fetch('/api/compare/choose-db', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useCase: document.getElementById('useCaseSelect').value })
      });
      document.getElementById('advisorBox').textContent = JSON.stringify(await r.json(), null, 2);
    }

    presetProduct();
    loadModelComparison();
    loadDocs();
    checkAdvisor();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🍃 Section 1 (MongoDB Document Model Lab) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app };
