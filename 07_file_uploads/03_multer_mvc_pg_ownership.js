// =============================================================================
// 🏗️ SECTION 2B: Production Multer + MVC Layers + PostgreSQL + User Ownership
// =============================================================================
//
// 🧠 1. HOW FILE UPLOADS FIT INTO LAYERED BACKEND ARCHITECTURE:
// -----------------------------------------------------------------------------
// In `03_backend_architecture_project`, we separated HTTP, business logic, and
// SQL. Here is how Multer plugs cleanly into that exact 6-layer architecture:
//
//   HTTP multipart/form-data Request
//      │
//      ▼
//   [ 1. Router Layer ]      ──► `router.post('/', authenticate, upload.single('file'), fileController.uploadFile)`
//      │                           1) Verify JWT FIRST (reject unauthenticated users BEFORE saving files!)
//      │                           2) Run Multer middleware (populates `req.file` & `req.body`)
//      ▼
//   [ 2. Controller Layer ]  ──► Extracts `req.file`, `req.body`, `req.userId`. Calls `fileService`.
//      │
//      ▼
//   [ 3. Service Layer ]     ──► Validates business rules, cleans up orphan disk file on error,
//      │                         enforces ownership (`user_id`), orchestrates `fileModel`.
//      ▼
//   [ 4. Model / DAO ]       ──► Parameterized PostgreSQL (`$1, $2, ...`) storing ONLY metadata &
//      │                         unique `stored_filename` (NEVER raw binary blobs in SQL!).
//      ▼
//   [ 5. PostgreSQL + Disk ] ──► `uploaded_files` table + `07_file_uploads/uploads/`
//
// ⚠️ 2. WHY STORE ONLY THE FILENAME IN POSTGRESQL (NOT THE FILE BYTES)?
// -----------------------------------------------------------------------------
//   • Storing 10MB files inside PostgreSQL `BYTEA` columns bloats database size,
//     slows down backups/replicas, and saturates DB connection pools.
//   • Standard Practice: Store raw bytes on disk (or S3/R2/Cloudinary) under a
//     unique `stored_filename` (UUID), and store `{ user_id, original_name,
//     stored_filename, mime_type, size_bytes }` in PostgreSQL!
//
// 🔒 3. USER OWNERSHIP VALIDATION (IDOR PROTECTION):
// -----------------------------------------------------------------------------
// If Bob's file is ID `#2`, what stops Alice from calling `GET /api/files/2/download`
// or `DELETE /api/files/2`?
//   • Ownership Query: `WHERE id = $1 AND user_id = $2` (unless `role === 'admin'`).
//   • Return `404 Not Found` (not `403`) so attackers cannot enumerate whether
//     another user's file ID exists!
//   • On `DELETE`, delete BOTH the PostgreSQL metadata row AND the physical file
//     on disk (`fs.promises.unlink`) so no orphan files leak disk space!
// =============================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const explicitPort = process.env.PORT;
require('dotenv').config({ path: path.resolve(__dirname, '../03_backend_architecture_project/.env') });

const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = explicitPort || 9203;
const JWT_SECRET = process.env.JWT_SECRET || 'file-uploads-jwt-secret-2026';
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// Utils: AppError & asyncHandler (Consistent with Folder 03 & Folder 05)
// -----------------------------------------------------------------------------
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// -----------------------------------------------------------------------------
// 1. Database Layer (`uploaded_files` in PostgreSQL OR Portable Simulator)
// -----------------------------------------------------------------------------
const demoAccounts = {
  alice: { id: 101, username: 'alice', email: 'alice@company.com', role: 'user' },
  bob: { id: 202, username: 'bob', email: 'bob@company.com', role: 'user' },
  admin: { id: 303, username: 'charlie_admin', email: 'admin@company.com', role: 'admin' }
};

function ensureSeedFilesOnDisk() {
  const seedA = path.join(UPLOAD_DIR, 'seed-alice-spec.txt');
  const seedB = path.join(UPLOAD_DIR, 'seed-bob-payroll.txt');
  if (!fs.existsSync(seedA)) fs.writeFileSync(seedA, "Alice's private API architecture notes.");
  if (!fs.existsSync(seedB)) fs.writeFileSync(seedB, "Bob's private salary & tax worksheet (CONFIDENTIAL).");
}
ensureSeedFilesOnDisk();

const initialRows = [
  {
    id: 1,
    user_id: 101,
    original_name: 'alice-api-spec.txt',
    stored_filename: 'seed-alice-spec.txt',
    mime_type: 'text/plain',
    size_bytes: 37,
    created_at: new Date().toISOString()
  },
  {
    id: 2,
    user_id: 202,
    original_name: 'bob-confidential.txt',
    stored_filename: 'seed-bob-payroll.txt',
    mime_type: 'text/plain',
    size_bytes: 51,
    created_at: new Date().toISOString()
  }
];
let simFiles = initialRows.map((r) => ({ ...r }));
let nextFileId = 3;

const simulatorPool = {
  mode: 'in-memory-pg-simulator',
  async query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('CREATE TABLE IF NOT EXISTS')) return { rows: [] };

    if (normalized.startsWith('INSERT INTO uploaded_files')) {
      const row = {
        id: nextFileId++,
        user_id: params[0],
        original_name: params[1],
        stored_filename: params[2],
        mime_type: params[3],
        size_bytes: params[4],
        created_at: new Date().toISOString()
      };
      simFiles.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE user_id = $1')) {
      return { rows: simFiles.filter((f) => f.user_id === Number(params[0])) };
    }

    if (normalized.startsWith('SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files ORDER BY')) {
      return { rows: [...simFiles] };
    }

    if (normalized.startsWith('SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE id = $1 AND user_id = $2')) {
      return { rows: simFiles.filter((f) => f.id === Number(params[0]) && f.user_id === Number(params[1])) };
    }

    if (normalized.startsWith('SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE id = $1')) {
      return { rows: simFiles.filter((f) => f.id === Number(params[0])) };
    }

    if (normalized.startsWith('DELETE FROM uploaded_files WHERE id = $1 AND user_id = $2')) {
      const idx = simFiles.findIndex((f) => f.id === Number(params[0]) && f.user_id === Number(params[1]));
      if (idx === -1) return { rows: [] };
      const [removed] = simFiles.splice(idx, 1);
      return { rows: [removed] };
    }

    if (normalized.startsWith('DELETE FROM uploaded_files WHERE id = $1')) {
      const idx = simFiles.findIndex((f) => f.id === Number(params[0]));
      if (idx === -1) return { rows: [] };
      const [removed] = simFiles.splice(idx, 1);
      return { rows: [removed] };
    }

    if (normalized.startsWith('DELETE FROM uploaded_files WHERE id > 2')) {
      simFiles = initialRows.map((r) => ({ ...r }));
      nextFileId = 3;
      ensureSeedFilesOnDisk();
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
      CREATE TABLE IF NOT EXISTS uploaded_files (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        stored_filename VARCHAR(255) UNIQUE NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        size_bytes INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const cnt = await pgPool.query('SELECT COUNT(*) FROM uploaded_files;');
    if (parseInt(cnt.rows[0].count, 10) === 0) {
      for (const r of initialRows) {
        await pgPool.query(
          'INSERT INTO uploaded_files (user_id, original_name, stored_filename, mime_type, size_bytes) VALUES ($1, $2, $3, $4, $5);',
          [r.user_id, r.original_name, r.stored_filename, r.mime_type, r.size_bytes]
        );
      }
    }
    db = { mode: 'postgresql-live', query: (t, p) => pgPool.query(t, p) };
  } catch (err) {
    console.warn('⚠️ PostgreSQL unavailable, using simulator:', err.message);
  }
}

// -----------------------------------------------------------------------------
// 2. Data Access Layer (Model / DAO) — Parameterized SQL Only
// -----------------------------------------------------------------------------
const fileModel = {
  async create({ userId, originalName, storedFilename, mimeType, sizeBytes }) {
    const sql = `
      INSERT INTO uploaded_files (user_id, original_name, stored_filename, mime_type, size_bytes)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at;
    `;
    const res = await db.query(sql, [userId, originalName, storedFilename, mimeType, sizeBytes]);
    return res.rows[0];
  },

  async findAllForUser(userId, isAdmin) {
    if (isAdmin) {
      const res = await db.query(
        'SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files ORDER BY id ASC;'
      );
      return res.rows;
    }
    const res = await db.query(
      'SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE user_id = $1 ORDER BY id ASC;',
      [userId]
    );
    return res.rows;
  },

  async findOwnedById(fileId, userId, isAdmin) {
    if (isAdmin) {
      const res = await db.query(
        'SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE id = $1;',
        [fileId]
      );
      return res.rows[0] || null;
    }
    const res = await db.query(
      'SELECT id, user_id, original_name, stored_filename, mime_type, size_bytes, created_at FROM uploaded_files WHERE id = $1 AND user_id = $2;',
      [fileId, userId]
    );
    return res.rows[0] || null;
  },

  async deleteOwnedById(fileId, userId, isAdmin) {
    if (isAdmin) {
      const res = await db.query('DELETE FROM uploaded_files WHERE id = $1 RETURNING *;', [fileId]);
      return res.rows[0] || null;
    }
    const res = await db.query('DELETE FROM uploaded_files WHERE id = $1 AND user_id = $2 RETURNING *;', [fileId, userId]);
    return res.rows[0] || null;
  }
};

// -----------------------------------------------------------------------------
// 3. Service Layer (Business Logic, Disk Cleanup & Ownership Enforcement)
// -----------------------------------------------------------------------------
const fileService = {
  async saveUploadedFileMetadata(file, userId) {
    if (!file) {
      throw new AppError("No file uploaded. Attach a file under form field 'file'.", 400);
    }

    try {
      return await fileModel.create({
        userId,
        originalName: path.basename(file.originalname),
        storedFilename: file.filename,
        mimeType: file.mimetype,
        sizeBytes: file.size
      });
    } catch (err) {
      // Cleanup orphan disk file if DB insert fails!
      await fs.promises.unlink(file.path).catch(() => {});
      throw err;
    }
  },

  async listUserFiles(userId, userRole) {
    return await fileModel.findAllForUser(userId, userRole === 'admin');
  },

  async getOwnedFile(rawId, userId, userRole) {
    const fileId = parseInt(rawId, 10);
    if (isNaN(fileId)) throw new AppError('File ID must be a valid integer.', 400);

    const record = await fileModel.findOwnedById(fileId, userId, userRole === 'admin');
    if (!record) {
      // Return 404 instead of 403 so attackers cannot enumerate private file IDs
      throw new AppError('File not found.', 404);
    }
    return record;
  },

  async deleteOwnedFile(rawId, userId, userRole) {
    const fileId = parseInt(rawId, 10);
    if (isNaN(fileId)) throw new AppError('File ID must be a valid integer.', 400);

    const deletedRecord = await fileModel.deleteOwnedById(fileId, userId, userRole === 'admin');
    if (!deletedRecord) {
      throw new AppError('File not found.', 404);
    }

    const diskPath = path.join(UPLOAD_DIR, deletedRecord.stored_filename);
    await fs.promises.unlink(diskPath).catch(() => {});
    return deletedRecord;
  }
};

// -----------------------------------------------------------------------------
// 4. Middleware Layer: JWT Auth + Multer Upload Config
// -----------------------------------------------------------------------------
function authenticate(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Send Authorization: Bearer <token>.', 401));
  }
  try {
    const decoded = jwt.verify(auth.slice(7), JWT_SECRET, { algorithms: ['HS256'] });
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    req.username = decoded.username;
    next();
  } catch {
    return next(new AppError('Invalid or expired JWT token.', 401));
  }
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(path.basename(file.originalname)).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = new Set(['text/plain', 'image/png', 'image/jpeg', 'application/pdf']);
    if (!allowed.has(file.mimetype)) {
      return cb(new AppError(`Unsupported file type '${file.mimetype}'.`, 400), false);
    }
    cb(null, true);
  }
});

// -----------------------------------------------------------------------------
// 5. Controller Layer
// -----------------------------------------------------------------------------
const fileController = {
  uploadFile: asyncHandler(async (req, res) => {
    const saved = await fileService.saveUploadedFileMetadata(req.file, req.userId);
    res.status(201).json({
      success: true,
      dbMode: db.mode,
      message: 'File stored on disk and metadata saved in PostgreSQL!',
      file: saved
    });
  }),

  listFiles: asyncHandler(async (req, res) => {
    const files = await fileService.listUserFiles(req.userId, req.userRole);
    res.json({
      success: true,
      dbMode: db.mode,
      viewingAs: { userId: req.userId, username: req.username, role: req.userRole },
      count: files.length,
      files
    });
  }),

  downloadFile: asyncHandler(async (req, res) => {
    const record = await fileService.getOwnedFile(req.params.id, req.userId, req.userRole);
    const fullPath = path.join(UPLOAD_DIR, record.stored_filename);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('File missing on storage disk.', 404);
    }
    // Security headers prevent inline HTML/XSS execution on download
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(fullPath, record.original_name);
  }),

  deleteFile: asyncHandler(async (req, res) => {
    const deleted = await fileService.deleteOwnedFile(req.params.id, req.userId, req.userRole);
    res.json({
      success: true,
      message: `Deleted metadata #${deleted.id} from PostgreSQL and removed '${deleted.stored_filename}' from disk.`,
      deleted
    });
  })
};

// -----------------------------------------------------------------------------
// 6. Router Layer
// -----------------------------------------------------------------------------
const authRouter = express.Router();
authRouter.post('/token', (req, res) => {
  const key = String(req.body?.account || 'alice').toLowerCase();
  const user = demoAccounts[key];
  if (!user) return res.status(400).json({ success: false, error: 'Unknown demo account.' });
  const token = jwt.sign({ userId: user.id, username: user.username, role: user.role }, JWT_SECRET, {
    expiresIn: '2h',
    algorithm: 'HS256'
  });
  res.json({ success: true, user, token });
});

const fileRouter = express.Router();
// Protect ALL file routes with JWT first!
fileRouter.use(authenticate);
fileRouter.get('/', fileController.listFiles);
fileRouter.post('/', upload.single('file'), fileController.uploadFile);
fileRouter.get('/:id/download', fileController.downloadFile);
fileRouter.delete('/:id', fileController.deleteFile);

app.use('/api/auth', authRouter);
app.use('/api/files', fileRouter);

app.post('/api/lab/reset', asyncHandler(async (req, res) => {
  await db.query('DELETE FROM uploaded_files WHERE id > 2;');
  res.json({ success: true, message: 'Demo PostgreSQL records reset.' });
}));

// Centralized Error Middleware
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, code: err.code, message: err.message });
  }
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    statusCode,
    message: err.message || 'Internal Server Error'
  });
});

// -----------------------------------------------------------------------------
// 7. Colorful Layered File Vault & IDOR Ownership Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 2B: Multer MVC, PostgreSQL & Ownership Vault</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --violet:#a78bfa; --cyan:#22d3ee; --emerald:#34d399; --rose:#fb7185; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at 12% 8%,rgba(167,139,250,0.18),transparent 42%),radial-gradient(circle at 88% 12%,rgba(34,211,238,0.14),transparent 42%),var(--bg); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(167,139,250,0.16); color:var(--violet); border:1px solid rgba(167,139,250,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#a78bfa,#22d3ee,#34d399); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .user-pill { padding:8px 14px; border-radius:10px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.8rem; color:var(--cyan); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }
    button { padding:8px 13px; border:none; border-radius:8px; font-weight:700; font-size:0.81rem; cursor:pointer; color:#fff; }
    .b-violet { background:linear-gradient(135deg,#8b5cf6,#6366f1); }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-emerald { background:linear-gradient(135deg,#10b981,#059669); }
    .b-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); }
    .b-amber { background:linear-gradient(135deg,#f59e0b,#d97706); }
    .b-ghost { background:#1e293b; border:1px solid #334155; }
    input[type="file"] { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.81rem; margin-bottom:10px; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:240px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.82rem; margin-top:8px; }
    th, td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--border); font-family:'JetBrains Mono',monospace; }
    th { color:var(--muted); font-size:0.73rem; text-transform:uppercase; }
    .act-btn { padding:4px 9px; font-size:0.74rem; margin-right:4px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">07_file_uploads • Section 2B • MVC + PostgreSQL + Ownership</span>
        <h1>Layered File Vault &amp; User Ownership (IDOR Defense)</h1>
        <p class="subtitle">Authenticate with JWT, upload files through Route → Multer → Controller → Service → PostgreSQL, and test row-level ownership.</p>
      </div>
      <div class="user-pill" id="activeUserPill">Logged in: switching...</div>
    </header>

    <div class="grid-2">
      <!-- Switch User & Upload -->
      <div class="card">
        <h2><span>👤</span> 1. Switch User &amp; Upload to Personal Vault</h2>
        <p class="hint"><code>authenticate</code> runs BEFORE <code>upload.single('file')</code> so anonymous requests never write to disk!</p>
        <div class="btn-row">
          <button class="b-cyan" onclick="loginAs('alice')">Login as Alice (ID 101)</button>
          <button class="b-amber" onclick="loginAs('bob')">Login as Bob (ID 202)</button>
          <button class="b-violet" onclick="loginAs('admin')">Login as Admin (Role: admin)</button>
        </div>
        <input type="file" id="vaultFile" />
        <div class="btn-row">
          <button class="b-emerald" onclick="uploadToVault()">Upload File → PostgreSQL + Disk</button>
          <button class="b-ghost" onclick="resetLab()">Reset Lab</button>
        </div>
        <div class="terminal" id="uploadOut">// Upload response appears here...</div>
      </div>

      <!-- IDOR Ownership Tester -->
      <div class="card" style="border-color:rgba(251,113,133,0.4);">
        <h2><span>🛡️</span> 2. User Ownership &amp; IDOR Validation Tester</h2>
        <p class="hint">Bob owns File <code>#2</code> (<code>bob-confidential.txt</code>). Switch to Alice and try accessing File <code>#2</code>—PostgreSQL enforces <code>WHERE id=$1 AND user_id=$2</code> and masks it as <code>404</code>!</p>
        <div class="btn-row">
          <button class="b-rose" onclick="testDownload(2)">Try Download File #2</button>
          <button class="b-rose" onclick="testDelete(2)">Try Delete File #2</button>
          <button class="b-emerald" onclick="testDownload(1)">Try Download File #1 (Alice)</button>
        </div>
        <div class="terminal" id="idorOut">// Ownership test output appears here...</div>
      </div>
    </div>

    <div class="card">
      <h2><span>🗄️</span> 3. PostgreSQL <code>uploaded_files</code> Table (Scoped by Ownership)</h2>
      <table>
        <thead><tr><th>ID</th><th>Owner User ID</th><th>Original Name</th><th>Unique Disk Filename</th><th>Size</th><th>Actions</th></tr></thead>
        <tbody id="filesBody"></tbody>
      </table>
    </div>
  </div>

  <script>
    let currentToken = '';

    async function loginAs(account) {
      const r = await fetch('/api/auth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account })
      });
      const data = await r.json();
      currentToken = data.token;
      document.getElementById('activeUserPill').textContent =
        'Active: ' + data.user.username + ' (id=' + data.user.id + ', role=' + data.user.role + ')';
      await loadFiles();
    }

    async function loadFiles() {
      const r = await fetch('/api/files', { headers: { Authorization: 'Bearer ' + currentToken } });
      const data = await r.json();
      const tbody = document.getElementById('filesBody');
      tbody.innerHTML = '';
      (data.files || []).forEach(function (f) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td>#' + f.id + '</td><td>' + f.user_id + '</td>';
        const tdOrig = document.createElement('td'); tdOrig.textContent = f.original_name;
        const tdStored = document.createElement('td'); tdStored.textContent = f.stored_filename;
        const tdSize = document.createElement('td'); tdSize.textContent = f.size_bytes + ' B';
        const tdAct = document.createElement('td');

        const dl = document.createElement('button');
        dl.className = 'b-cyan act-btn'; dl.textContent = 'Download';
        dl.onclick = function () { testDownload(f.id); };

        const del = document.createElement('button');
        del.className = 'b-rose act-btn'; del.textContent = 'Delete';
        del.onclick = function () { testDelete(f.id); };

        tdAct.appendChild(dl); tdAct.appendChild(del);
        tr.appendChild(tdOrig); tr.appendChild(tdStored); tr.appendChild(tdSize); tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
    }

    async function uploadToVault() {
      const fd = new FormData();
      const el = document.getElementById('vaultFile');
      if (el.files && el.files[0]) {
        fd.append('file', el.files[0]);
      } else {
        fd.append('file', new Blob(['User owned report content'], { type: 'text/plain' }), 'my-report.txt');
      }
      const r = await fetch('/api/files', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + currentToken },
        body: fd
      });
      document.getElementById('uploadOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadFiles();
    }

    async function testDownload(id) {
      const r = await fetch('/api/files/' + id + '/download', { headers: { Authorization: 'Bearer ' + currentToken } });
      const text = await r.text();
      document.getElementById('idorOut').textContent =
        'GET /api/files/' + id + '/download -> HTTP ' + r.status + '\\nContent: ' + text;
    }

    async function testDelete(id) {
      const r = await fetch('/api/files/' + id, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + currentToken }
      });
      document.getElementById('idorOut').textContent =
        'DELETE /api/files/' + id + ' -> HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await loadFiles();
    }

    async function resetLab() {
      await fetch('/api/lab/reset', { method: 'POST' });
      await loadFiles();
    }

    loginAs('alice');
  </script>
</body>
</html>`);
});

if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🏗️ Section 2B (Multer MVC, PostgreSQL & Ownership) running at http://localhost:${PORT} [${db.mode}]\n`);
    });
  });
}

module.exports = { app, initDb, fileModel, fileService, authenticate, UPLOAD_DIR };
