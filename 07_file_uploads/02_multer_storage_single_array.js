// =============================================================================
// 📤 SECTION 2A: Multer Middleware, Storage Engines, Single & Array Uploads
// =============================================================================
//
// 🧠 1. WHAT IS MULTER?
// -----------------------------------------------------------------------------
// Multer is the official Express middleware for `multipart/form-data`.
// Built on top of `busboy`, it parses incoming multipart streams and splits them
// cleanly into:
//   • `req.body`  --> All text fields (e.g., `req.body.title`)
//   • `req.file`  --> Single uploaded file metadata (when using `upload.single()`)
//   • `req.files` --> Array of file metadata objects (when using `upload.array()`)
//
// 🏢 REAL-WORLD ANALOGY: THE RECEIVING DOCK CLERK
// -----------------------------------------------------------------------------
// When the multipart shipping crate arrives at Express:
//   1. Multer opens each compartment (`--boundary`).
//   2. Text labels go into `req.body`.
//   3. Binary files are either placed into a numbered warehouse shelf
//      (`diskStorage`) OR held briefly on a metal tray in RAM (`memoryStorage`)
//      so your controller can stream them to AWS S3 / Cloudinary!
//
// 🗄️ 2. `diskStorage` vs `memoryStorage`:
// -----------------------------------------------------------------------------
//   • `multer.diskStorage({ destination, filename })`:
//     - Saves uploaded files directly onto the server's local filesystem.
//     - Populates `destination`, `filename`, and `path` on `req.file`.
//     - Great for local storage, VPS servers, or temporary processing before
//       moving files elsewhere.
//     - ⚠️ NEVER trust `file.originalname` directly on disk! Why?
//         1. Two users uploading `resume.pdf` would overwrite each other!
//         2. An attacker naming a file `../../server.js` causes Path Traversal!
//       Always generate a **unique filename** (UUID / timestamp + random bytes)
//       and keep `originalname` ONLY as display metadata!
//
//   • `multer.memoryStorage()`:
//     - Keeps file bytes inside RAM as a Node.js `Buffer` (`req.file.buffer`).
//     - Does NOT touch disk (`destination`, `filename`, `path` are undefined).
//     - Ideal when uploading straight to cloud object storage (S3, R2, GCS) or
//       resizing images in memory with `sharp`—especially on serverless platforms
//       with read-only filesystems!
//     - ⚠️ Always pair `memoryStorage` with strict `limits.fileSize` so giant
//       uploads don't exhaust Node.js RAM!
//
// 📋 3. `upload.single()` vs `upload.array()` & `req.file` METADATA:
// -----------------------------------------------------------------------------
//   • `upload.single('avatar')` → Expects ONE file under form field `'avatar'`.
//     Sets `req.file`:
//       {
//         fieldname: 'avatar',
//         originalname: 'profile.png',
//         encoding: '7bit',
//         mimetype: 'image/png',
//         destination: '.../07_file_uploads/uploads',
//         filename: '1765634000000-a9f81c2b-....png',
//         path: '.../07_file_uploads/uploads/1765634000000-a9f81c2b-....png',
//         size: 24512
//       }
//   • `upload.array('attachments', 5)` → Expects UP TO 5 files under `'attachments'`.
//     Sets `req.files` as an array of those metadata objects.
// =============================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 9202;

// Ensure upload destination folder exists on boot
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Storage Engine A: `diskStorage` with Safe Unique Filenames
// -----------------------------------------------------------------------------
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain'
]);

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error(`Unsupported file type '${file.mimetype}'. Allowed: PNG, JPEG, WEBP, PDF, TXT.`);
    err.statusCode = 400;
    return cb(err, false);
  }
  cb(null, true);
}

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    // Extract only the safe extension (strip any directory tricks via path.basename)
    const ext = path.extname(path.basename(file.originalname)).toLowerCase();
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    cb(null, uniqueName);
  }
});

const diskUpload = multer({
  storage: diskStorage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB max per file
    files: 5
  }
});

// -----------------------------------------------------------------------------
// 2. Storage Engine B: `memoryStorage` (Stores Buffer in RAM)
// -----------------------------------------------------------------------------
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 1 * 1024 * 1024 // Tight 1 MB limit for RAM safety
  }
});

// -----------------------------------------------------------------------------
// 3. Upload Routes (`upload.single`, `memoryStorage`, `upload.array`)
// -----------------------------------------------------------------------------

// Route 1: Single file to Disk (`upload.single('file')` -> populates `req.file`)
app.post('/api/upload/single-disk', diskUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "Please attach a file under field 'file'." });
  }

  res.status(201).json({
    success: true,
    storageEngine: 'diskStorage',
    textFields: req.body,
    reqFileMetadata: {
      fieldname: req.file.fieldname,
      originalname: req.file.originalname,
      encoding: req.file.encoding,
      mimetype: req.file.mimetype,
      sizeBytes: req.file.size,
      destination: req.file.destination,
      uniqueFilename: req.file.filename,
      savedPath: req.file.path
    }
  });
});

// Route 2: Single file to RAM Buffer (`memoryStorage` -> populates `req.file.buffer`)
app.post('/api/upload/single-memory', memoryUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "Please attach a file under field 'file'." });
  }

  const hexPreview = [...req.file.buffer.subarray(0, 20)]
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');

  res.status(201).json({
    success: true,
    storageEngine: 'memoryStorage',
    textFields: req.body,
    reqFileMetadata: {
      fieldname: req.file.fieldname,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      sizeBytes: req.file.size,
      hasDiskPath: Boolean(req.file.path),
      isBuffer: Buffer.isBuffer(req.file.buffer),
      bufferHexFirst20Bytes: hexPreview,
      note: 'Ideal for streaming straight to S3 / Cloudinary without saving temporary files on disk!'
    }
  });
});

// Route 3: Multiple files to Disk (`upload.array('files', 5)` -> populates `req.files`)
app.post('/api/upload/multi-array', diskUpload.array('files', 5), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ success: false, error: "Please select 1–5 files under field 'files'." });
  }

  res.status(201).json({
    success: true,
    storageEngine: 'diskStorage (upload.array max=5)',
    textFields: req.body,
    uploadedCount: req.files.length,
    reqFiles: req.files.map((f) => ({
      originalname: f.originalname,
      uniqueFilename: f.filename,
      mimetype: f.mimetype,
      sizeBytes: f.size
    }))
  });
});

// List & manage saved files in UPLOAD_DIR
app.get('/api/uploads/disk-list', (req, res) => {
  const names = fs.readdirSync(UPLOAD_DIR);
  const files = names.map((name) => {
    const stat = fs.statSync(path.join(UPLOAD_DIR, name));
    return { filename: name, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString() };
  });
  res.json({ uploadDirectory: UPLOAD_DIR, count: files.length, files });
});

app.delete('/api/uploads/disk-clear', (req, res) => {
  const names = fs.readdirSync(UPLOAD_DIR);
  names.forEach((n) => fs.unlinkSync(path.join(UPLOAD_DIR, n)));
  res.json({ success: true, deletedCount: names.length });
});

// -----------------------------------------------------------------------------
// 4. Centralized Multer & Validation Error Middleware
// -----------------------------------------------------------------------------
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const map = {
      LIMIT_FILE_SIZE: 'File exceeds the configured size limit (2MB disk / 1MB memory).',
      LIMIT_FILE_COUNT: 'Too many files! Maximum allowed in upload.array() is 5.',
      LIMIT_UNEXPECTED_FILE: `Unexpected form field '${err.field}'. Check field name in upload.single/array.`
    };
    return res.status(400).json({
      success: false,
      errorType: 'MulterError',
      code: err.code,
      message: map[err.code] || err.message
    });
  }

  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Upload failed'
  });
});

// -----------------------------------------------------------------------------
// 5. Colorful Professional Multer Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 2A: Multer Storage, Single & Array Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b;
      --text:#f8fafc; --muted:#94a3b8;
      --emerald:#34d399; --cyan:#22d3ee; --violet:#a78bfa; --pink:#f472b6; --amber:#fbbf24;
    }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 10% 10%, rgba(52,211,153,0.16), transparent 40%),
        radial-gradient(circle at 90% 15%, rgba(167,139,250,0.16), transparent 40%),
        var(--bg);
      color:var(--text);
      padding:28px 18px 60px;
      line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:24px; padding-bottom:18px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(52,211,153,0.16); color:var(--emerald); border:1px solid rgba(52,211,153,0.35); margin-bottom:10px; }
    h1 { font-size:2.1rem; font-weight:800; background:linear-gradient(135deg,#34d399,#22d3ee,#a78bfa); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.96rem; margin-top:4px; }
    .grid-3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:18px; margin-bottom:18px; }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.08rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.83rem; margin-bottom:12px; }
    label { display:block; font-size:0.74rem; font-weight:700; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.81rem; margin-bottom:10px; }
    button { width:100%; padding:10px 14px; border:none; border-radius:9px; font-weight:700; font-size:0.83rem; cursor:pointer; color:#fff; transition:transform 0.12s; }
    button:hover { transform:translateY(-1px); }
    .b-emerald { background:linear-gradient(135deg,#10b981,#059669); }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-pink { background:linear-gradient(135deg,#ec4899,#8b5cf6); }
    .b-ghost { width:auto; background:#1e293b; border:1px solid #334155; padding:7px 12px; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:13px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:260px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.82rem; margin-top:8px; }
    th, td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--border); font-family:'JetBrains Mono',monospace; }
    th { color:var(--muted); font-size:0.73rem; text-transform:uppercase; }
    .compare-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
    @media (max-width:720px) { .compare-grid { grid-template-columns:1fr; } }
    .c-box { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:14px; font-size:0.84rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">07_file_uploads • Section 2A • Multer Engines</span>
        <h1>Multer: <code>diskStorage</code>, <code>memoryStorage</code>, Single &amp; Array</h1>
        <p class="subtitle">Upload real files (or 1-click sample files), inspect <code>req.file</code> vs <code>req.files</code> metadata, and see unique UUID filenames on disk.</p>
      </div>
      <button class="b-ghost" onclick="clearDisk()">Clear Disk Uploads</button>
    </header>

    <div class="grid-3">
      <!-- 1. Single Disk -->
      <div class="card" style="border-color:rgba(52,211,153,0.4);">
        <h2 style="color:var(--emerald);"><span>💾</span> 1. diskStorage (<code>upload.single</code>)</h2>
        <p class="hint">Saves file to <code>07_file_uploads/uploads/</code> with a unique UUID filename.</p>
        <label>Caption (<code>req.body.caption</code>)</label>
        <input id="diskCaption" value="Profile avatar" />
        <label>Select File (or leave blank for sample .txt)</label>
        <input type="file" id="diskFile" />
        <button class="b-emerald" onclick="uploadSingleDisk()">Upload Single → Disk</button>
      </div>

      <!-- 2. Single Memory -->
      <div class="card" style="border-color:rgba(34,211,238,0.4);">
        <h2 style="color:var(--cyan);"><span>⚡</span> 2. memoryStorage (<code>req.file.buffer</code>)</h2>
        <p class="hint">Keeps binary bytes in RAM <code>Buffer</code> (nothing written to disk).</p>
        <label>Tag (<code>req.body.tag</code>)</label>
        <input id="memTag" value="cloud-stream" />
        <label>Select File (or leave blank for sample .png)</label>
        <input type="file" id="memFile" />
        <button class="b-cyan" onclick="uploadSingleMemory()">Upload Single → RAM Buffer</button>
      </div>

      <!-- 3. Multi Array -->
      <div class="card" style="border-color:rgba(244,114,182,0.4);">
        <h2 style="color:var(--pink);"><span>📚</span> 3. <code>upload.array('files', 5)</code></h2>
        <p class="hint">Uploads multiple files into <code>req.files[]</code> in a single HTTP request.</p>
        <label>Album Name (<code>req.body.album</code>)</label>
        <input id="arrAlbum" value="Sprint Screenshots" />
        <label>Select Multiple Files (or leave blank for 2 samples)</label>
        <input type="file" id="arrFiles" multiple />
        <button class="b-pink" onclick="uploadArray()">Upload Array → Disk</button>
      </div>
    </div>

    <div class="compare-grid">
      <div class="card">
        <h2><span>🔍</span> Live <code>req.file</code> / <code>req.files</code> Metadata Inspector</h2>
        <div class="terminal" id="metaOut">// Upload a file above to inspect Multer metadata...</div>
      </div>

      <div class="card">
        <h2><span>🗂️</span> Files Saved on Disk (<code>uploads/</code>)</h2>
        <table>
          <thead><tr><th>Unique Filename on Disk</th><th>Size</th></tr></thead>
          <tbody id="diskBody"></tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h2><span>⚖️</span> When to Choose <code>diskStorage</code> vs <code>memoryStorage</code></h2>
      <div class="compare-grid">
        <div class="c-box" style="border-color:rgba(52,211,153,0.4);">
          <strong style="color:var(--emerald);">diskStorage</strong><br>
          <span style="color:var(--muted);">Streams directly to local disk (low RAM usage). Always rename files with <code>crypto.randomUUID()</code> + safe extension to prevent collisions &amp; path traversal.</span>
        </div>
        <div class="c-box" style="border-color:rgba(34,211,238,0.4);">
          <strong style="color:var(--cyan);">memoryStorage</strong><br>
          <span style="color:var(--muted);">Holds file in <code>req.file.buffer</code> inside RAM. Best when forwarding directly to S3/Cloudinary or transforming with <code>sharp</code>; always set tight <code>limits.fileSize</code>.</span>
        </div>
      </div>
    </div>
  </div>

  <script>
    async function refreshDisk() {
      const r = await fetch('/api/uploads/disk-list');
      const data = await r.json();
      const tbody = document.getElementById('diskBody');
      tbody.innerHTML = '';
      data.files.forEach(function (f) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = f.filename;
        const td2 = document.createElement('td'); td2.textContent = f.sizeBytes + ' B';
        tr.appendChild(td1); tr.appendChild(td2);
        tbody.appendChild(tr);
      });
    }

    async function uploadSingleDisk() {
      const fd = new FormData();
      fd.append('caption', document.getElementById('diskCaption').value);
      const el = document.getElementById('diskFile');
      if (el.files && el.files[0]) {
        fd.append('file', el.files[0]);
      } else {
        fd.append('file', new Blob(['Hello Multer diskStorage!'], { type: 'text/plain' }), 'notes.txt');
      }
      const r = await fetch('/api/upload/single-disk', { method: 'POST', body: fd });
      document.getElementById('metaOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshDisk();
    }

    async function uploadSingleMemory() {
      const fd = new FormData();
      fd.append('tag', document.getElementById('memTag').value);
      const el = document.getElementById('memFile');
      if (el.files && el.files[0]) {
        fd.append('file', el.files[0]);
      } else {
        const png = new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x01,0x02,0x03,0x04]);
        fd.append('file', new Blob([png], { type: 'image/png' }), 'avatar.png');
      }
      const r = await fetch('/api/upload/single-memory', { method: 'POST', body: fd });
      document.getElementById('metaOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function uploadArray() {
      const fd = new FormData();
      fd.append('album', document.getElementById('arrAlbum').value);
      const el = document.getElementById('arrFiles');
      if (el.files && el.files.length > 0) {
        Array.from(el.files).forEach(function (f) { fd.append('files', f); });
      } else {
        fd.append('files', new Blob(['File One'], { type: 'text/plain' }), 'doc1.txt');
        fd.append('files', new Blob(['File Two'], { type: 'text/plain' }), 'doc2.txt');
      }
      const r = await fetch('/api/upload/multi-array', { method: 'POST', body: fd });
      document.getElementById('metaOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
      await refreshDisk();
    }

    async function clearDisk() {
      await fetch('/api/uploads/disk-clear', { method: 'DELETE' });
      await refreshDisk();
    }

    refreshDisk();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n📤 Section 2A (Multer Storage, Single & Array) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, diskUpload, memoryUpload, UPLOAD_DIR };
