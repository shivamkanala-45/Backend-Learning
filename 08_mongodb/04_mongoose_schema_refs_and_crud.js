// =============================================================================
// 📘 SECTION 4: Mongoose Schema, Model Refs, CRUD & Update Validators
// =============================================================================
//
// 🧠 1. MONGOOSE SCHEMA vs MONGOOSE MODEL:
// -----------------------------------------------------------------------------
//   • **Mongoose Schema (`new mongoose.Schema({ ... }, { timestamps: true })`)**:
//     The BLUEPRINT. Defines field types, `required` rules, `default` values,
//     `enum` options, `minlength`/`maxlength`, `ObjectId` references (`ref`),
//     and automatic `createdAt` / `updatedAt` timestamps.
//   • **Mongoose Model (`mongoose.model('Task', taskSchema)`)**:
//     The CONSTRUCTOR / TOOLKIT built from the blueprint. Gives you methods to
//     query and mutate the `tasks` collection (`Task.create()`, `Task.find()`,
//     `Task.findById()`, `Task.findByIdAndUpdate()`, `Task.findByIdAndDelete()`).
//
// 🔗 2. `ObjectId` & MODEL REFERENCES (`ref`):
// -----------------------------------------------------------------------------
// In PostgreSQL, a task belongs to a user via a Foreign Key (`user_id INT REFERENCES users(id)`).
// In Mongoose, we reference another collection using:
//   userId: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'User',     // <-- Links to the 'User' Model for .populate()!
//     required: [true, 'Task must belong to a User']
//   }
//
// ⚠️ 3. THE FAMOUS `findByIdAndUpdate()` TRAP — UPDATE VALIDATORS!
// -----------------------------------------------------------------------------
// By default in Mongoose:
//   • `Task.create(...)` AUTOMATICALLY runs all Schema validators.
//   • `Task.findByIdAndUpdate(id, updates)` SKIPS Schema validators by default
//     AND returns the OLD document before the update!
//
// Always pass `{ new: true, runValidators: true }`:
//   await Task.findByIdAndUpdate(
//     id,
//     { title, priority, status },
//     { new: true, runValidators: true } // <-- Returns updated doc + enforces Schema!
//   );
//
// ⚔️ 4. POSTGRESQL vs MONGOOSE CRUD CHEATSHEET:
// -----------------------------------------------------------------------------
//   | Operation       | PostgreSQL (`pg`)                               | Mongoose ODM                                              |
//   |-----------------|-------------------------------------------------|-----------------------------------------------------------|
//   | Create          | `INSERT INTO tasks (...) VALUES ($1,$2) RETURNING *` | `Task.create({ ... })`                               |
//   | Read All        | `SELECT * FROM tasks WHERE status = $1`         | `Task.find({ status })`                                   |
//   | Read One        | `SELECT * FROM tasks WHERE id = $1`             | `Task.findById(id)`                                       |
//   | Update + Return | `UPDATE tasks SET ... WHERE id=$1 RETURNING *`  | `Task.findByIdAndUpdate(id, data, { new: true, runValidators: true })` |
//   | Delete + Return | `DELETE FROM tasks WHERE id = $1 RETURNING *`   | `Task.findByIdAndDelete(id)`                              |
// =============================================================================

const path = require('path');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = explicitPort || 9304;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Schemas & Models: `User` and `Task` (with `ObjectId` ref + `timestamps`)
// -----------------------------------------------------------------------------
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' }
  },
  { timestamps: true }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [80, 'Title cannot exceed 80 characters']
    },
    priority: {
      type: String,
      enum: {
        values: ['LOW', 'MEDIUM', 'HIGH'],
        message: "Priority '{VALUE}' is invalid. Allowed: LOW, MEDIUM, HIGH"
      },
      default: 'MEDIUM',
      uppercase: true
    },
    completed: {
      type: Boolean,
      default: false
    },
    // ObjectId Reference linking each Task to a User document
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RefUser',
      required: [true, 'userId (ObjectId ref to User) is required']
    }
  },
  {
    timestamps: true // Auto-creates & updates `createdAt` and `updatedAt`
  }
);

const RefUser = mongoose.models.RefUser || mongoose.model('RefUser', userSchema);
const RefTask = mongoose.models.RefTask || mongoose.model('RefTask', taskSchema);

// -----------------------------------------------------------------------------
// 2. Hybrid Repository (Real MongoDB OR Genuine Mongoose-Validated Store)
// -----------------------------------------------------------------------------
let storageMode = 'mongoose-validated-simulator';
let simUsers = [];
let simTasks = [];

async function seedData() {
  if (storageMode === 'mongodb-live') return;

  const aliceDoc = new RefUser({ name: 'Alice', email: 'alice@company.com', role: 'user' });
  const bobDoc = new RefUser({ name: 'Bob', email: 'bob@company.com', role: 'admin' });
  await aliceDoc.validate();
  await bobDoc.validate();

  const now = new Date().toISOString();
  simUsers = [
    { ...aliceDoc.toObject(), createdAt: now, updatedAt: now },
    { ...bobDoc.toObject(), createdAt: now, updatedAt: now }
  ];

  const t1 = new RefTask({ title: 'Master Mongoose Schema & Refs', priority: 'HIGH', userId: simUsers[0]._id });
  const t2 = new RefTask({ title: 'Test runValidators: true on update', priority: 'MEDIUM', userId: simUsers[1]._id });
  await t1.validate();
  await t2.validate();

  simTasks = [
    { ...t1.toObject(), createdAt: now, updatedAt: now, __v: 0 },
    { ...t2.toObject(), createdAt: now, updatedAt: now, __v: 0 }
  ];
}

async function initDatabase() {
  if (process.env.USE_MONGODB === 'true' && process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 2500 });
      storageMode = 'mongodb-live';
      if ((await RefUser.countDocuments()) === 0) {
        const u1 = await RefUser.create({ name: 'Alice', email: 'alice@company.com', role: 'user' });
        const u2 = await RefUser.create({ name: 'Bob', email: 'bob@company.com', role: 'admin' });
        await RefTask.create({ title: 'Master Mongoose Schema & Refs', priority: 'HIGH', userId: u1._id });
        await RefTask.create({ title: 'Test runValidators: true on update', priority: 'MEDIUM', userId: u2._id });
      }
      return;
    } catch (err) {
      console.warn('⚠️ Live MongoDB unreachable; using Mongoose-validated simulator:', err.message);
    }
  }
  await seedData();
}

const repo = {
  async listUsers() {
    if (storageMode === 'mongodb-live') return await RefUser.find().lean();
    return simUsers;
  },

  async createTask(payload) {
    if (storageMode === 'mongodb-live') {
      const doc = await RefTask.create(payload);
      return doc.toObject();
    }
    const doc = new RefTask(payload);
    await doc.validate();
    const now = new Date().toISOString();
    const obj = { ...doc.toObject(), createdAt: now, updatedAt: now, __v: 0 };
    simTasks.unshift(obj);
    return obj;
  },

  async findTasks(filter = {}) {
    if (storageMode === 'mongodb-live') {
      const q = {};
      if (filter.priority) q.priority = filter.priority.toUpperCase();
      if (filter.userId) q.userId = filter.userId;
      return await RefTask.find(q).sort({ createdAt: -1 }).lean();
    }
    return simTasks.filter((t) => {
      if (filter.priority && t.priority !== filter.priority.toUpperCase()) return false;
      if (filter.userId && String(t.userId) !== String(filter.userId)) return false;
      return true;
    });
  },

  async findTaskById(id) {
    if (storageMode === 'mongodb-live') return await RefTask.findById(id).lean();
    return simTasks.find((t) => String(t._id) === String(id)) || null;
  },

  async updateTaskById(id, updates, { runValidators = true, returnNew = true } = {}) {
    if (storageMode === 'mongodb-live') {
      return await RefTask.findByIdAndUpdate(id, updates, { new: returnNew, runValidators }).lean();
    }
    const idx = simTasks.findIndex((t) => String(t._id) === String(id));
    if (idx === -1) return null;

    const beforeDoc = { ...simTasks[idx] };
    const candidateData = { ...beforeDoc, ...updates, _id: beforeDoc._id };

    if (runValidators) {
      const tempDoc = new RefTask(candidateData);
      await tempDoc.validate();
      const validated = tempDoc.toObject();
      simTasks[idx] = {
        ...validated,
        createdAt: beforeDoc.createdAt,
        updatedAt: new Date().toISOString(),
        __v: (beforeDoc.__v || 0) + 1
      };
    } else {
      // Simulates Mongoose's default `runValidators: false` pitfall!
      simTasks[idx] = {
        ...candidateData,
        updatedAt: new Date().toISOString(),
        __v: (beforeDoc.__v || 0) + 1
      };
    }

    return returnNew ? simTasks[idx] : beforeDoc;
  },

  async deleteTaskById(id) {
    if (storageMode === 'mongodb-live') return await RefTask.findByIdAndDelete(id).lean();
    const idx = simTasks.findIndex((t) => String(t._id) === String(id));
    if (idx === -1) return null;
    const [removed] = simTasks.splice(idx, 1);
    return removed;
  }
};

// -----------------------------------------------------------------------------
// 3. Express CRUD Routes + PG vs Mongoose Comparison Endpoint
// -----------------------------------------------------------------------------
app.get('/api/users', async (req, res) => {
  res.json({ users: await repo.listUsers() });
});

app.get('/api/pg-vs-mongoose', (req, res) => {
  res.json({
    comparisons: [
      {
        operation: 'Create',
        postgres: "INSERT INTO tasks (title, priority, user_id) VALUES ($1, $2, $3) RETURNING *;",
        mongoose: 'await Task.create({ title, priority, userId });'
      },
      {
        operation: 'Find All / Filter',
        postgres: 'SELECT * FROM tasks WHERE priority = $1 ORDER BY created_at DESC;',
        mongoose: 'await Task.find({ priority }).sort({ createdAt: -1 });'
      },
      {
        operation: 'Find One by ID',
        postgres: 'SELECT * FROM tasks WHERE id = $1;',
        mongoose: 'await Task.findById(id);'
      },
      {
        operation: 'Update by ID',
        postgres: 'UPDATE tasks SET title = $1, priority = $2, updated_at = NOW() WHERE id = $3 RETURNING *;',
        mongoose: 'await Task.findByIdAndUpdate(id, { title, priority }, { new: true, runValidators: true });'
      },
      {
        operation: 'Delete by ID',
        postgres: 'DELETE FROM tasks WHERE id = $1 RETURNING *;',
        mongoose: 'await Task.findByIdAndDelete(id);'
      }
    ]
  });
});

// Task.create()
app.post('/api/tasks', async (req, res, next) => {
  try {
    const task = await repo.createTask(req.body);
    res.status(201).json({
      success: true,
      mongooseMethod: 'Task.create(req.body)',
      postgresEquivalent: 'INSERT INTO tasks (...) VALUES ($1, $2, $3) RETURNING *;',
      task
    });
  } catch (err) {
    next(err);
  }
});

// Task.find()
app.get('/api/tasks', async (req, res) => {
  const tasks = await repo.findTasks(req.query);
  res.json({
    success: true,
    storageMode,
    mongooseMethod: 'Task.find(filter)',
    count: tasks.length,
    tasks
  });
});

// Task.findById()
app.get('/api/tasks/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, error: 'Invalid ObjectId format.' });
  }
  const task = await repo.findTaskById(req.params.id);
  if (!task) return res.status(404).json({ success: false, error: 'Task not found.' });
  res.json({ success: true, mongooseMethod: 'Task.findById(id)', task });
});

// Task.findByIdAndUpdate() — Demonstrates `runValidators` & `new` options!
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ObjectId format.' });
    }
    const runValidators = req.query.runValidators !== 'false';
    const returnNew = req.query.new !== 'false';

    const resultDoc = await repo.updateTaskById(req.params.id, req.body, { runValidators, returnNew });
    if (!resultDoc) return res.status(404).json({ success: false, error: 'Task not found.' });

    res.json({
      success: true,
      mongooseMethod: `Task.findByIdAndUpdate(id, updates, { new: ${returnNew}, runValidators: ${runValidators} })`,
      warning: !runValidators
        ? '⚠️ runValidators was FALSE! Invalid priority/short title bypassed schema validation!'
        : null,
      task: resultDoc
    });
  } catch (err) {
    next(err);
  }
});

// Task.findByIdAndDelete()
app.delete('/api/tasks/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, error: 'Invalid ObjectId format.' });
  }
  const deleted = await repo.deleteTaskById(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Task not found.' });
  res.json({ success: true, mongooseMethod: 'Task.findByIdAndDelete(id)', deleted });
});

app.post('/api/tasks/reset', async (req, res) => {
  await seedData();
  res.json({ success: true });
});

// Centralized Error Middleware
app.use((err, req, res, next) => {
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      success: false,
      errorType: 'MongooseValidationError',
      fieldErrors: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }))
    });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      success: false,
      errorType: 'MongooseCastError',
      message: `Cast failed for '${err.path}': '${err.value}' is not a valid ${err.kind}`
    });
  }
  res.status(500).json({ success: false, message: err.message });
});

// -----------------------------------------------------------------------------
// 4. Colorful Interactive Schema, Refs, CRUD & Update Validator Lab UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 4: Mongoose Schema, Refs, CRUD & Update Validators</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --cyan:#22d3ee; --emerald:#34d399; --pink:#f472b6; --violet:#a78bfa; --amber:#fbbf24; --rose:#fb7185; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 12% 10%, rgba(34,211,238,0.16), transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(244,114,182,0.14), transparent 40%),
        var(--bg);
      color:var(--text); padding:28px 18px 60px; line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(34,211,238,0.16); color:var(--cyan); border:1px solid rgba(34,211,238,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#22d3ee,#a78bfa,#f472b6); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.75rem; font-weight:700; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input, select { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border:none; border-radius:8px; font-weight:700; font-size:0.81rem; cursor:pointer; color:#fff; }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-emerald { background:linear-gradient(135deg,#10b981,#059669); }
    .b-amber { background:linear-gradient(135deg,#f59e0b,#d97706); }
    .b-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); }
    .b-ghost { background:#1e293b; border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.8rem; margin-top:8px; }
    th, td { text-align:left; padding:8px; border-bottom:1px solid var(--border); font-family:'JetBrains Mono',monospace; }
    th { color:var(--muted); font-size:0.72rem; text-transform:uppercase; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">08_mongodb • Section 4 • Schema, Refs &amp; CRUD</span>
        <h1>Mongoose Schema, <code>ObjectId</code> Refs &amp; Update Validators</h1>
        <p class="subtitle">Practice all 5 Mongoose CRUD methods, link tasks to <code>User</code> via <code>ObjectId</code>, test <code>runValidators: true</code>, and compare with PostgreSQL.</p>
      </div>
      <button class="b-ghost" onclick="resetLab()">Reset Lab</button>
    </header>

    <div class="grid-2">
      <!-- Task.create() + Required/Default/Validation -->
      <div class="card">
        <h2><span>➕</span> 1. <code>Task.create()</code> (Required, Defaults &amp; Ref)</h2>
        <p class="hint">Leave priority/completed blank to watch Schema <code>default</code> values apply, or omit title/userId to trigger validation.</p>
        <label>Title (required, min 3)</label>
        <input id="createTitle" value="Configure Mongoose timestamps" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label>Priority (LOW|MEDIUM|HIGH)</label>
            <input id="createPriority" value="HIGH" />
          </div>
          <div>
            <label>Owner User (<code>userId</code> ref)</label>
            <select id="createUser"></select>
          </div>
        </div>
        <div class="btn-row">
          <button class="b-emerald" onclick="createTask()">Task.create()</button>
          <button class="b-rose" onclick="createMissingUser()">Test Missing userId (ValidationError)</button>
        </div>
        <div class="terminal" id="crudOut">// CRUD output appears here...</div>
      </div>

      <!-- findByIdAndUpdate() + runValidators Trap -->
      <div class="card" style="border-color:rgba(251,191,36,0.4);">
        <h2><span>⚠️</span> 2. <code>findByIdAndUpdate()</code> &amp; Update Validators Trap</h2>
        <p class="hint">Mongoose skips Schema validation on updates unless <code>{ runValidators: true }</code> is passed!</p>
        <label>Target Task ID</label>
        <select id="updateTaskId"></select>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label>New Title</label>
            <input id="updTitle" value="x" />
          </div>
          <div>
            <label>New Priority</label>
            <input id="updPriority" value="ULTRA_INVALID" />
          </div>
        </div>
        <div class="btn-row">
          <button class="b-amber" onclick="runUpdate(false)">Update WITHOUT runValidators (Danger!)</button>
          <button class="b-emerald" onclick="runUpdate(true)">Update WITH runValidators: true (Safe!)</button>
        </div>
        <div class="terminal" id="updOut">// Update validator test output appears here...</div>
      </div>
    </div>

    <div class="grid-2">
      <!-- Live Collection -->
      <div class="card">
        <h2><span>📋</span> 3. Live <code>tasks</code> Collection (<code>Task.find()</code> / <code>findById</code> / <code>Delete</code>)</h2>
        <table>
          <thead><tr><th>_id (ObjectId)</th><th>Title</th><th>Priority</th><th>userId (Ref)</th><th>Actions</th></tr></thead>
          <tbody id="tasksBody"></tbody>
        </table>
      </div>

      <!-- PG vs Mongoose Cheatsheet -->
      <div class="card">
        <h2><span>⚔️</span> 4. PostgreSQL vs Mongoose CRUD Equivalents</h2>
        <table>
          <thead><tr><th>Operation</th><th>PostgreSQL</th><th>Mongoose</th></tr></thead>
          <tbody id="cmpBody"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function init() {
      const ur = await fetch('/api/users');
      const uData = await ur.json();
      const sel = document.getElementById('createUser');
      sel.innerHTML = '';
      uData.users.forEach(function (u) {
        const opt = document.createElement('option');
        opt.value = u._id;
        opt.textContent = u.name + ' (' + String(u._id).slice(-6) + ')';
        sel.appendChild(opt);
      });

      const cr = await fetch('/api/pg-vs-mongoose');
      const cData = await cr.json();
      const cBody = document.getElementById('cmpBody');
      cBody.innerHTML = '';
      cData.comparisons.forEach(function (row) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = row.operation;
        const td2 = document.createElement('td'); td2.textContent = row.postgres;
        const td3 = document.createElement('td'); td3.textContent = row.mongoose;
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
        cBody.appendChild(tr);
      });

      await loadTasks();
    }

    async function loadTasks() {
      const r = await fetch('/api/tasks');
      const data = await r.json();
      const tbody = document.getElementById('tasksBody');
      const updSel = document.getElementById('updateTaskId');
      tbody.innerHTML = '';
      updSel.innerHTML = '';

      data.tasks.forEach(function (t) {
        const opt = document.createElement('option');
        opt.value = t._id;
        opt.textContent = t.title + ' (' + String(t._id).slice(-6) + ')';
        updSel.appendChild(opt);

        const tr = document.createElement('tr');
        const tdId = document.createElement('td'); tdId.textContent = '...' + String(t._id).slice(-8);
        const tdT = document.createElement('td'); tdT.textContent = t.title;
        const tdP = document.createElement('td'); tdP.textContent = t.priority;
        const tdU = document.createElement('td'); tdU.textContent = '...' + String(t.userId).slice(-8);
        const tdA = document.createElement('td');

        const bFind = document.createElement('button');
        bFind.className = 'b-cyan'; bFind.style.cssText = 'padding:3px 8px;font-size:0.72rem;margin-right:4px;';
        bFind.textContent = 'findById';
        bFind.onclick = function () { findOne(t._id); };

        const bDel = document.createElement('button');
        bDel.className = 'b-rose'; bDel.style.cssText = 'padding:3px 8px;font-size:0.72rem;';
        bDel.textContent = 'Delete';
        bDel.onclick = function () { deleteOne(t._id); };

        tdA.appendChild(bFind); tdA.appendChild(bDel);
        tr.appendChild(tdId); tr.appendChild(tdT); tr.appendChild(tdP); tr.appendChild(tdU); tr.appendChild(tdA);
        tbody.appendChild(tr);
      });
    }

    async function createTask() {
      const r = await fetch('/api/tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('createTitle').value,
          priority: document.getElementById('createPriority').value,
          userId: document.getElementById('createUser').value
        })
      });
      document.getElementById('crudOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function createMissingUser() {
      const r = await fetch('/api/tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Orphan task' })
      });
      document.getElementById('crudOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function findOne(id) {
      const r = await fetch('/api/tasks/' + id);
      document.getElementById('crudOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function deleteOne(id) {
      const r = await fetch('/api/tasks/' + id, { method: 'DELETE' });
      document.getElementById('crudOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function runUpdate(runValidators) {
      const id = document.getElementById('updateTaskId').value;
      const r = await fetch('/api/tasks/' + id + '?runValidators=' + runValidators + '&new=true', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('updTitle').value,
          priority: document.getElementById('updPriority').value
        })
      });
      document.getElementById('updOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function resetLab() {
      await fetch('/api/tasks/reset', { method: 'POST' });
      await loadTasks();
    }

    init();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`\n📘 Section 4 (Mongoose Schema, Refs & CRUD) running at http://localhost:${PORT} [${storageMode}]\n`);
    });
  });
}

module.exports = { app, initDatabase, RefUser, RefTask, repo };
