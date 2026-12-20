// =============================================================================
// 🦉 SECTION 3: Mongoose & ODM (Object Data Modeling) + Full Document CRUD
// =============================================================================
//
// 🧠 1. WHAT IS AN ODM (AND WHY DO WE USE MONGOOSE)?
// -----------------------------------------------------------------------------
// Remember from Section 1: MongoDB itself has a **Flexible Schema**—it lets
// you insert ANY JSON object into a collection (`{ ttl: 123 }` instead of
// `{ title: "..." }`). While flexible, unvalidated data quickly causes bugs!
//
// **ODM = Object Data Modeling** (the NoSQL cousin of an SQL ORM like Prisma/Sequelize).
// **Mongoose** is the most popular ODM for Node.js + MongoDB. It sits between
// your Express Service/Controller layer and MongoDB to provide:
//   1. `mongoose.Schema`: Enforces structure, data types, `required`, `trim`,
//      `minlength`, `enum`, `default`, and `timestamps: true` (`createdAt`, `updatedAt`).
//   2. `mongoose.model()`: Compiles a Schema into a JavaScript Model class with
//      clean async methods (`find()`, `findById()`, `create()`, `findByIdAndUpdate()`,
//      `findByIdAndDelete()`).
//   3. Automatic Type Casting & Validation: Rejects bad data BEFORE it reaches
//      MongoDB, throwing structured `ValidationError` or `CastError`.
//   4. Hooks (`pre('save')`) & Nested Sub-Schemas (embedded subtasks/tags).
//
// 🔌 2. CONNECTING TO MONGODB IN PRODUCTION vs THIS LAB:
// -----------------------------------------------------------------------------
// In production:
//   `await mongoose.connect(process.env.MONGODB_URI);`
//
// In this lab:
//   • Set `USE_MONGODB=true` (and `MONGODB_URI=...`) to connect to a real
//     local/Atlas MongoDB server via `mongoose.connect()`.
//   • By default (when no local `mongod` service is running), this file uses
//     REAL `new TaskModel(payload)` + `await doc.validate()` from Mongoose v9!
//     That means every `ValidationError`, `default`, `trim`, `enum`, `ObjectId`,
//     and nested sub-document rule executes via genuine Mongoose—stored in an
//     in-memory collection fallback!
// =============================================================================

const path = require('path');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = explicitPort || 9303;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Mongoose Schema & Model Definition (`TaskSchema` -> `TaskModel`)
// -----------------------------------------------------------------------------
const subtaskSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, minlength: 2 },
    done: { type: Boolean, default: false }
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [100, 'Title cannot exceed 100 characters']
    },
    priority: {
      type: String,
      enum: {
        values: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
        message: 'Priority `{VALUE}` is invalid. Use LOW, MEDIUM, HIGH, or URGENT.'
      },
      default: 'MEDIUM',
      uppercase: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED'],
      default: 'PENDING',
      uppercase: true
    },
    tags: {
      type: [String],
      default: []
    },
    subtasks: {
      type: [subtaskSchema],
      default: []
    }
  },
  {
    timestamps: true // Automatically manages `createdAt` and `updatedAt`
  }
);

const TaskModel = mongoose.models.Task || mongoose.model('Task', taskSchema);

// -----------------------------------------------------------------------------
// 2. Hybrid Repository (Real MongoDB via Mongoose OR Mongoose-Validated Simulator)
// -----------------------------------------------------------------------------
let storageMode = 'mongoose-schema-validated-simulator';
let memoryStoreDocs = [];

async function seedInitialSimulatorDocs() {
  const seeds = [
    {
      title: 'Define Mongoose TaskSchema with enum & minlength',
      priority: 'HIGH',
      status: 'COMPLETED',
      tags: ['mongoose', 'odm'],
      subtasks: [{ text: 'Add timestamps: true', done: true }]
    },
    {
      title: 'Validate ObjectId params before findById()',
      priority: 'URGENT',
      status: 'IN_PROGRESS',
      tags: ['objectid', 'express'],
      subtasks: [{ text: 'Check mongoose.isValidObjectId(id)', done: false }]
    }
  ];

  memoryStoreDocs = [];
  for (const s of seeds) {
    const doc = new TaskModel(s);
    await doc.validate();
    const obj = doc.toObject();
    obj.createdAt = new Date().toISOString();
    obj.updatedAt = obj.createdAt;
    memoryStoreDocs.push(obj);
  }
}

async function initDatabase() {
  if (process.env.USE_MONGODB === 'true' && process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 2500 });
      storageMode = 'mongodb-live';
      const count = await TaskModel.countDocuments();
      if (count === 0) {
        await TaskModel.create({
          title: 'Connected to live MongoDB via Mongoose!',
          priority: 'HIGH',
          tags: ['mongodb', 'live']
        });
      }
      return;
    } catch (err) {
      console.warn('⚠️ Live MongoDB unreachable; using Mongoose-validated simulator:', err.message);
    }
  }
  await seedInitialSimulatorDocs();
}

const taskRepository = {
  async findAll({ status, priority } = {}) {
    if (storageMode === 'mongodb-live') {
      const filter = {};
      if (status) filter.status = status.toUpperCase();
      if (priority) filter.priority = priority.toUpperCase();
      return await TaskModel.find(filter).sort({ createdAt: -1 }).lean();
    }
    return memoryStoreDocs.filter((d) => {
      if (status && d.status !== status.toUpperCase()) return false;
      if (priority && d.priority !== priority.toUpperCase()) return false;
      return true;
    });
  },

  async create(payload) {
    if (storageMode === 'mongodb-live') {
      const created = await TaskModel.create(payload);
      return created.toObject();
    }
    // Uses genuine Mongoose Schema casting + validation!
    const doc = new TaskModel(payload);
    await doc.validate();
    const obj = doc.toObject();
    const now = new Date().toISOString();
    obj.createdAt = now;
    obj.updatedAt = now;
    obj.__v = 0;
    memoryStoreDocs.unshift(obj);
    return obj;
  },

  async findById(id) {
    if (storageMode === 'mongodb-live') {
      return await TaskModel.findById(id).lean();
    }
    return memoryStoreDocs.find((d) => String(d._id) === String(id)) || null;
  },

  async updateById(id, updates) {
    if (storageMode === 'mongodb-live') {
      return await TaskModel.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).lean();
    }
    const idx = memoryStoreDocs.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;
    const merged = new TaskModel({ ...memoryStoreDocs[idx], ...updates, _id: memoryStoreDocs[idx]._id });
    await merged.validate();
    const obj = merged.toObject();
    obj.createdAt = memoryStoreDocs[idx].createdAt;
    obj.updatedAt = new Date().toISOString();
    obj.__v = (memoryStoreDocs[idx].__v || 0) + 1;
    memoryStoreDocs[idx] = obj;
    return obj;
  },

  async deleteById(id) {
    if (storageMode === 'mongodb-live') {
      return await TaskModel.findByIdAndDelete(id).lean();
    }
    const idx = memoryStoreDocs.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;
    const [removed] = memoryStoreDocs.splice(idx, 1);
    return removed;
  }
};

// -----------------------------------------------------------------------------
// 3. Express Routes (Mongoose ODM CRUD + ObjectId Validation)
// -----------------------------------------------------------------------------
app.get('/api/schema-info', (req, res) => {
  const schemaFields = {};
  Object.entries(TaskModel.schema.paths).forEach(([key, pathType]) => {
    schemaFields[key] = {
      instance: pathType.instance,
      required: Boolean(pathType.isRequired),
      enumValues: pathType.enumValues || undefined
    };
  });
  res.json({ storageMode, modelName: TaskModel.modelName, collectionName: TaskModel.collection.name, schemaFields });
});

app.get('/api/tasks', async (req, res) => {
  const tasks = await taskRepository.findAll(req.query);
  res.json({ success: true, storageMode, count: tasks.length, tasks });
});

app.post('/api/tasks', async (req, res, next) => {
  try {
    const created = await taskRepository.create(req.body);
    res.status(201).json({ success: true, task: created });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ObjectId format.' });
    }
    const updated = await taskRepository.updateById(req.params.id, req.body);
    if (!updated) return res.status(404).json({ success: false, error: 'Task document not found.' });
    res.json({ success: true, task: updated });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tasks/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ObjectId format.' });
    }
    const deleted = await taskRepository.deleteById(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, error: 'Task document not found.' });
    res.json({ success: true, deleted });
  } catch (err) {
    next(err);
  }
});

app.post('/api/tasks/reset', async (req, res) => {
  if (storageMode !== 'mongodb-live') {
    await seedInitialSimulatorDocs();
  }
  res.json({ success: true, message: 'Demo Mongoose documents reset.' });
});

// Centralized Mongoose Error Formatter
app.use((err, req, res, next) => {
  if (err instanceof mongoose.Error.ValidationError) {
    const fieldErrors = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return res.status(400).json({
      success: false,
      errorType: 'MongooseValidationError',
      message: 'Document failed Mongoose Schema validation!',
      fieldErrors
    });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      success: false,
      errorType: 'MongooseCastError',
      message: `Invalid value for ${err.path}: '${err.value}'`
    });
  }
  res.status(500).json({ success: false, message: err.message || 'Server error' });
});

// -----------------------------------------------------------------------------
// 4. Colorful Mongoose ODM Workbench UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 3: Mongoose ODM & Document CRUD</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --emerald:#34d399; --cyan:#22d3ee; --pink:#f472b6; --violet:#a78bfa; --rose:#fb7185; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 12% 10%, rgba(167,139,250,0.18), transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(52,211,153,0.15), transparent 40%),
        var(--bg);
      color:var(--text);
      padding:28px 18px 60px;
      line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:24px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(167,139,250,0.18); color:var(--violet); border:1px solid rgba(167,139,250,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#a78bfa,#34d399,#22d3ee); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .pill { padding:7px 13px; border-radius:10px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:var(--emerald); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.75rem; font-weight:700; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input, select { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border:none; border-radius:8px; font-weight:700; font-size:0.81rem; cursor:pointer; color:#fff; }
    .b-emerald { background:linear-gradient(135deg,#10b981,#059669); }
    .b-violet { background:linear-gradient(135deg,#8b5cf6,#6366f1); }
    .b-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-ghost { background:#1e293b; border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:260px; overflow:auto; }
    .doc-card { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:10px; }
    .doc-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px; }
    .tag { display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.71rem; font-weight:700; background:rgba(34,211,238,0.14); color:var(--cyan); margin-right:4px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">08_mongodb • Section 3 • Mongoose ODM</span>
        <h1>Mongoose Schema, ValidationError &amp; Document CRUD</h1>
        <p class="subtitle">See how Mongoose ODM adds strict types, enums, defaults, and nested sub-schemas on top of MongoDB's flexible document model.</p>
      </div>
      <div class="pill" id="modePill">Mode: loading...</div>
    </header>

    <div class="grid-2">
      <!-- Create Task + Validation Tester -->
      <div class="card">
        <h2><span>✍️</span> 1. Create Document via <code>TaskModel</code></h2>
        <p class="hint">Try valid tasks OR trigger real Mongoose <code>ValidationError</code> (short title, invalid enum).</p>
        <div class="btn-row">
          <button class="b-emerald" onclick="presetValid()">Preset: Valid Task</button>
          <button class="b-rose" onclick="presetBadTitle()">Preset: Too Short (ValidationError)</button>
          <button class="b-rose" onclick="presetBadEnum()">Preset: Bad Priority Enum</button>
        </div>
        <label>Title (minlength 3)</label>
        <input id="title" value="Implement Mongoose Task Model" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label>Priority (LOW|MEDIUM|HIGH|URGENT)</label>
            <input id="priority" value="HIGH" />
          </div>
          <div>
            <label>Tags (comma separated)</label>
            <input id="tags" value="mongodb, mongoose, odm" />
          </div>
        </div>
        <div class="btn-row">
          <button class="b-violet" onclick="createTask()">Save Document (POST /api/tasks)</button>
          <button class="b-ghost" onclick="resetTasks()">Reset Docs</button>
        </div>
        <div class="terminal" id="apiOut">// Mongoose response / ValidationError appears here...</div>
      </div>

      <!-- Compiled Schema Inspector -->
      <div class="card">
        <h2><span>📐</span> 2. Active Mongoose Schema Inspector (<code>TaskModel.schema.paths</code>)</h2>
        <p class="hint">Inspected live from Mongoose's compiled schema object:</p>
        <div class="terminal" id="schemaOut">Loading schema...</div>
      </div>
    </div>

    <div class="card">
      <h2><span>📄</span> 3. Stored MongoDB Documents (with <code>_id</code>, <code>createdAt</code>, <code>subtasks</code>)</h2>
      <div id="docsContainer"></div>
    </div>
  </div>

  <script>
    function presetValid() {
      document.getElementById('title').value = 'Add Redis cache for sessions';
      document.getElementById('priority').value = 'URGENT';
      document.getElementById('tags').value = 'redis, sessions';
    }
    function presetBadTitle() {
      document.getElementById('title').value = 'Hi';
      document.getElementById('priority').value = 'HIGH';
    }
    function presetBadEnum() {
      document.getElementById('title').value = 'Valid task title';
      document.getElementById('priority').value = 'SUPER_CRITICAL';
    }

    async function loadSchema() {
      const r = await fetch('/api/schema-info');
      const data = await r.json();
      document.getElementById('modePill').textContent = 'Mode: ' + data.storageMode;
      document.getElementById('schemaOut').textContent = JSON.stringify(data, null, 2);
    }

    async function loadTasks() {
      const r = await fetch('/api/tasks');
      const data = await r.json();
      const box = document.getElementById('docsContainer');
      box.innerHTML = '';
      data.tasks.forEach(function (t) {
        const div = document.createElement('div');
        div.className = 'doc-card';

        const head = document.createElement('div');
        head.className = 'doc-head';
        const left = document.createElement('div');
        const titleEl = document.createElement('strong');
        titleEl.textContent = t.title;
        left.appendChild(titleEl);

        const right = document.createElement('div');
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'b-cyan';
        toggleBtn.style.cssText = 'padding:4px 9px;font-size:0.75rem;margin-right:6px;';
        toggleBtn.textContent = t.status === 'COMPLETED' ? 'Reopen' : 'Complete';
        toggleBtn.onclick = function () { toggleStatus(t._id, t.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED'); };

        const delBtn = document.createElement('button');
        delBtn.className = 'b-rose';
        delBtn.style.cssText = 'padding:4px 9px;font-size:0.75rem;';
        delBtn.textContent = 'Delete';
        delBtn.onclick = function () { deleteTask(t._id); };

        right.appendChild(toggleBtn);
        right.appendChild(delBtn);
        head.appendChild(left);
        head.appendChild(right);

        const meta = document.createElement('pre');
        meta.style.cssText = 'font-family:JetBrains Mono,monospace;font-size:0.76rem;color:#93c5fd;white-space:pre-wrap;word-break:break-word;';
        meta.textContent = JSON.stringify(t, null, 2);

        div.appendChild(head);
        div.appendChild(meta);
        box.appendChild(div);
      });
    }

    async function createTask() {
      const tags = document.getElementById('tags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      const r = await fetch('/api/tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.getElementById('title').value,
          priority: document.getElementById('priority').value,
          tags,
          subtasks: [{ text: 'Verify via Mongoose ODM', done: false }]
        })
      });
      document.getElementById('apiOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function toggleStatus(id, status) {
      const r = await fetch('/api/tasks/' + id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      document.getElementById('apiOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function deleteTask(id) {
      const r = await fetch('/api/tasks/' + id, { method: 'DELETE' });
      document.getElementById('apiOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadTasks();
    }

    async function resetTasks() {
      await fetch('/api/tasks/reset', { method: 'POST' });
      await loadTasks();
    }

    loadSchema();
    loadTasks();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🦉 Section 3 (Mongoose ODM & CRUD Lab) running at http://localhost:${PORT} [${storageMode}]\n`);
    });
  });
}

module.exports = { app, initDatabase, TaskModel, taskRepository };
