// =============================================================================
// 🔗 SECTION 5: Mongoose Populate, Populate vs SQL JOIN & Field Selection
// =============================================================================
//
// 🧠 1. WHAT IS MONGOOSE `.populate()`?
// -----------------------------------------------------------------------------
// In Section 4, our `Task` documents stored ONLY the author's `ObjectId`:
//   `{ _id: "...", title: "Deploy API", userId: ObjectId("6765...aa11") }`
//
// When a frontend displays the task board, it wants the author's `name` and
// `email`, not just a 24-char hex ID!
// **`.populate('userId')`** automatically looks up the referenced `User`
// documents and replaces the `userId` field with the actual User object!
//
// ⚔️ 2. POPULATE vs SQL `JOIN` (HOW EXECUTION DIFFERS UNDER THE HOOD!):
// -----------------------------------------------------------------------------
//   • **PostgreSQL `INNER JOIN` (1 Database Query)**:
//     `SELECT tasks.*, users.name, users.email FROM tasks INNER JOIN users ON tasks.user_id = users.id;`
//     PostgreSQL executes a **single relational join** inside the DB engine.
//
//   • **Mongoose `.populate()` (2 Separate Database Queries + App Merge!)**:
//     MongoDB does NOT perform an SQL-style join inside `find()`. Instead,
//     Mongoose runs **TWO** separate queries behind the scenes:
//       Query 1: `db.tasks.find({})`                   --> gets tasks + collects unique `userId`s
//       Query 2: `db.users.find({ _id: { $in: [...] } })` --> fetches all referenced users in ONE batch
//       Step 3:  Mongoose matches & merges user objects onto each task in Node.js RAM!
//     (Note: MongoDB also has `$lookup` in Aggregation Pipelines for server-side joins.)
//
// 🔒 3. FIELD SELECTION IN POPULATE (CRITICAL SECURITY PRACTICE!):
// -----------------------------------------------------------------------------
// Suppose your `User` document contains `passwordHash` and `internalNotes`.
//   ❌ BAD:  `await Task.find().populate('userId')`
//            Returns the ENTIRE `User` document—including `passwordHash`!!
//
//   ✅ GOOD: `await Task.find().populate('userId', 'name email role')`
//            (Or exclude explicitly: `'-passwordHash -__v'`)
//            Returns ONLY safe public profile fields (`_id`, `name`, `email`, `role`)!
//            You can even exclude `_id`: `'name email -_id'`.
// =============================================================================

const path = require('path');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = explicitPort || 9305;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Schemas & Models (`PopUser` with `passwordHash` + `PopTask` with `ref`)
// -----------------------------------------------------------------------------
const popUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

const popTaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'PopUser', required: true }
  },
  { timestamps: true }
);

const PopUser = mongoose.models.PopUser || mongoose.model('PopUser', popUserSchema);
const PopTask = mongoose.models.PopTask || mongoose.model('PopTask', popTaskSchema);

// -----------------------------------------------------------------------------
// 2. Hybrid Populate Engine (Live MongoDB OR Observable 2-Query Simulator)
// -----------------------------------------------------------------------------
let storageMode = 'mongoose-populate-simulator';
let simUsers = [];
let simTasks = [];

async function seedData() {
  if (storageMode === 'mongodb-live') return;
  const u1 = new PopUser({ name: 'Alice', email: 'alice@company.com', role: 'user', passwordHash: bcrypt.hashSync('Alice123!', 8) });
  const u2 = new PopUser({ name: 'Bob', email: 'bob@company.com', role: 'admin', passwordHash: bcrypt.hashSync('Bob123!', 8) });
  await u1.validate();
  await u2.validate();

  simUsers = [u1.toObject(), u2.toObject()];
  const t1 = new PopTask({ title: 'Build JWT Auth Middleware', priority: 'HIGH', userId: simUsers[0]._id });
  const t2 = new PopTask({ title: 'Configure MongoDB Indexes', priority: 'MEDIUM', userId: simUsers[1]._id });
  const t3 = new PopTask({ title: 'Write Populate Field Projection', priority: 'HIGH', userId: simUsers[0]._id });
  await t1.validate();
  await t2.validate();
  await t3.validate();

  simTasks = [t1.toObject(), t2.toObject(), t3.toObject()];
}

async function initDatabase() {
  if (process.env.USE_MONGODB === 'true' && process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 2500 });
      storageMode = 'mongodb-live';
      if ((await PopUser.countDocuments()) === 0) {
        const u1 = await PopUser.create({ name: 'Alice', email: 'alice@company.com', role: 'user', passwordHash: bcrypt.hashSync('Alice123!', 8) });
        const u2 = await PopUser.create({ name: 'Bob', email: 'bob@company.com', role: 'admin', passwordHash: bcrypt.hashSync('Bob123!', 8) });
        await PopTask.create([
          { title: 'Build JWT Auth Middleware', priority: 'HIGH', userId: u1._id },
          { title: 'Configure MongoDB Indexes', priority: 'MEDIUM', userId: u2._id },
          { title: 'Write Populate Field Projection', priority: 'HIGH', userId: u1._id }
        ]);
      }
      return;
    } catch (err) {
      console.warn('⚠️ Live MongoDB unreachable; using 2-query populate simulator:', err.message);
    }
  }
  await seedData();
}

// Helper applying Mongoose-style field selection string (e.g., 'name email role' or '-passwordHash')
function applyFieldProjection(doc, selectStr) {
  if (!selectStr || selectStr.trim() === '') return { ...doc };
  const tokens = selectStr.trim().split(/\s+/);
  const excludes = tokens.filter((t) => t.startsWith('-')).map((t) => t.slice(1));
  const includes = tokens.filter((t) => !t.startsWith('-'));

  if (includes.length > 0) {
    const out = {};
    if (!excludes.includes('_id') && doc._id !== undefined) out._id = doc._id;
    includes.forEach((f) => {
      if (doc[f] !== undefined) out[f] = doc[f];
    });
    return out;
  }

  const out = { ...doc };
  excludes.forEach((f) => {
    delete out[f];
  });
  return out;
}

async function queryTasksWithMode(mode, selectFields) {
  if (storageMode === 'mongodb-live') {
    let q = PopTask.find();
    if (mode === 'populate-all') q = q.populate('userId');
    if (mode === 'populate-safe') q = q.populate('userId', selectFields || 'name email role');
    const docs = await q.lean();
    return { docs, queryTrace: ['Executed via live Mongoose driver against MongoDB'] };
  }

  // Step 1: Query 1 — Fetch Tasks
  const rawTasks = simTasks.map((t) => ({ ...t }));
  const queryTrace = [
    {
      step: 1,
      query: 'db.poptasks.find({})',
      documentsReturned: rawTasks.length
    }
  ];

  if (mode === 'raw') {
    return { docs: rawTasks, queryTrace };
  }

  // Step 2: Collect unique userIds and execute ONE batched $in query!
  const uniqueUserIds = [...new Set(rawTasks.map((t) => String(t.userId)))];
  const matchedUsers = simUsers.filter((u) => uniqueUserIds.includes(String(u._id)));

  const projectionUsed = mode === 'populate-safe' ? (selectFields || 'name email role') : '(NONE - ALL FIELDS!)';
  queryTrace.push({
    step: 2,
    query: `db.popusers.find({ _id: { $in: [${uniqueUserIds.map((id) => `"${id}"`).join(', ')}] } })`,
    projection: projectionUsed,
    documentsReturned: matchedUsers.length
  });

  // Step 3: Merge in Node.js memory
  const userMap = new Map(
    matchedUsers.map((u) => [
      String(u._id),
      mode === 'populate-safe' ? applyFieldProjection(u, selectFields || 'name email role') : { ...u }
    ])
  );

  const populatedDocs = rawTasks.map((t) => ({
    ...t,
    userId: userMap.get(String(t.userId)) || t.userId
  }));

  queryTrace.push({
    step: 3,
    operation: 'Mongoose merges matched user documents onto each task.userId in Node.js RAM'
  });

  return { docs: populatedDocs, queryTrace };
}

// -----------------------------------------------------------------------------
// 3. API Routes Demonstrating Raw Refs, Unsafe Populate, Safe Projection & SQL JOIN
// -----------------------------------------------------------------------------
app.get('/api/tasks', async (req, res) => {
  const mode = req.query.mode || 'populate-safe'; // 'raw' | 'populate-all' | 'populate-safe'
  const select = typeof req.query.select === 'string' ? req.query.select : 'name email role';

  const { docs, queryTrace } = await queryTasksWithMode(mode, select);
  const leakedPasswordHash = docs.some((d) => d.userId && typeof d.userId === 'object' && 'passwordHash' in d.userId);

  res.json({
    success: true,
    storageMode,
    mode,
    securityWarning: leakedPasswordHash
      ? '⚠️ CRITICAL LEAK: passwordHash was exposed because .populate("userId") had NO field selection!'
      : null,
    queryTrace,
    sqlJoinEquivalent:
      mode === 'raw'
        ? 'SELECT id, title, priority, user_id FROM tasks;'
        : `SELECT t.id, t.title, t.priority, ${
            mode === 'populate-safe' ? 'u.name, u.email, u.role' : 'u.*'
          } FROM tasks t INNER JOIN users u ON t.user_id = u.id;`,
    tasks: docs
  });
});

// -----------------------------------------------------------------------------
// 4. Colorful Interactive Populate vs SQL JOIN Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 5: Mongoose Populate vs SQL JOIN Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --pink:#f472b6; --emerald:#34d399; --cyan:#22d3ee; --violet:#a78bfa; --rose:#fb7185; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 12% 10%, rgba(244,114,182,0.16), transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(52,211,153,0.15), transparent 40%),
        var(--bg);
      color:var(--text); padding:28px 18px 60px; line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(244,114,182,0.16); color:var(--pink); border:1px solid rgba(244,114,182,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#f472b6,#a78bfa,#22d3ee); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    input { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }
    button { padding:8px 14px; border:none; border-radius:8px; font-weight:700; font-size:0.82rem; cursor:pointer; color:#fff; }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); }
    .b-emerald { background:linear-gradient(135deg,#10b981,#059669); }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:310px; overflow:auto; }
    .alert { padding:11px 14px; border-radius:10px; font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:14px; border:1px solid rgba(52,211,153,0.4); background:rgba(52,211,153,0.08); color:var(--emerald); }
    .alert.leak { border-color:rgba(251,113,133,0.65); background:rgba(251,113,133,0.1); color:var(--rose); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">08_mongodb • Section 5 • Populate &amp; SQL JOIN</span>
        <h1>Mongoose <code>.populate()</code>, Query Trace &amp; Field Selection</h1>
        <p class="subtitle">Compare raw ObjectIds, unsafe <code>.populate('userId')</code> (leaks <code>passwordHash</code>!), and safe projection vs PostgreSQL <code>JOIN</code>.</p>
      </div>
    </header>

    <div class="card">
      <h2><span>🧪</span> 1. Choose Populate Mode &amp; Field Selection</h2>
      <p class="hint">Customize field selection (e.g. <code>name email role</code> or <code>name -_id</code>) and inspect the exact 2-query <code>$in</code> trace.</p>
      <input id="selectFields" value="name email role" />
      <div class="btn-row">
        <button class="b-cyan" onclick="runMode('raw')">1. No Populate (Raw ObjectId)</button>
        <button class="b-rose" onclick="runMode('populate-all')">2. .populate('userId') (UNSAFE — Leaks passwordHash!)</button>
        <button class="b-emerald" onclick="runMode('populate-safe')">3. .populate('userId', select) (SAFE!)</button>
      </div>
      <div id="secBanner" class="alert">Select a mode above...</div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2><span>⚡</span> 2. Under the Hood: 2-Query Execution Trace vs SQL <code>JOIN</code></h2>
        <div class="terminal" id="traceOut">// Query trace appears here...</div>
      </div>

      <div class="card">
        <h2><span>📦</span> 3. Resulting JSON Tasks Payload</h2>
        <div class="terminal" id="docsOut">// Populated documents appear here...</div>
      </div>
    </div>
  </div>

  <script>
    async function runMode(mode) {
      const sel = document.getElementById('selectFields').value;
      const r = await fetch('/api/tasks?mode=' + encodeURIComponent(mode) + '&select=' + encodeURIComponent(sel));
      const data = await r.json();

      const banner = document.getElementById('secBanner');
      if (data.securityWarning) {
        banner.className = 'alert leak';
        banner.textContent = data.securityWarning;
      } else {
        banner.className = 'alert';
        banner.textContent = mode === 'raw'
          ? 'Raw ObjectId mode: only 1 DB query ran; userId is still an unpopulated ObjectId string.'
          : 'Safe Field Selection active: passwordHash was stripped by projection!';
      }

      document.getElementById('traceOut').textContent = JSON.stringify({
        mongoose2QueryTrace: data.queryTrace,
        postgresSingleJoinEquivalent: data.sqlJoinEquivalent
      }, null, 2);

      document.getElementById('docsOut').textContent = JSON.stringify(data.tasks, null, 2);
    }

    runMode('populate-safe');
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🔗 Section 5 (Mongoose Populate & SQL JOIN) running at http://localhost:${PORT} [${storageMode}]\n`);
    });
  });
}

module.exports = { app, initDatabase, PopUser, PopTask, applyFieldProjection };
