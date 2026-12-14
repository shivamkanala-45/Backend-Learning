// =============================================================================
// 📦 SECTION 1: Why JSON Bodies Aren't Enough for Files & Multipart/Form-Data
// =============================================================================
//
// 🧠 1. JSON REQUEST BODIES & TEXT DATA vs BINARY FILE DATA:
// -----------------------------------------------------------------------------
// Until now, every POST/PUT endpoint we built used:
//   `app.use(express.json())`
//   `Content-Type: application/json`
//   Body: `{ "title": "Learn Express", "priority": "HIGH" }`
//
// JSON is designed strictly for **UTF-8 text** (strings, numbers, booleans,
// arrays, objects). A real file (PNG image, PDF, MP4 video, ZIP archive) is
// **BINARY DATA**—a raw sequence of bytes (`0x00` to `0xFF`, e.g., `89 50 4E 47`
// for a PNG header) that are NOT valid UTF-8 text characters!
//
// 🏢 REAL-WORLD ANALOGY: THE PARCEL SHIPPING CONTAINER
// -----------------------------------------------------------------------------
// • `express.json()` is like a **letter-envelope sorter**: it expects neat
//   typed text on paper. If you shove a physical camera inside a paper letter
//   slot, the sorter cannot read it!
// • `multipart/form-data` is a **compartmentalized shipping crate** with metal
//   dividers (**boundaries**): compartment 1 holds your text label (`title`),
//   and compartment 2 holds your raw physical item (`photo.png`) with its own
//   packing slip (`filename`, `Content-Type`).
//
// ⚠️ 2. LIMITATIONS OF `express.json()` FOR FILE UPLOADS:
// -----------------------------------------------------------------------------
//   1. Content-Type Mismatch: `express.json()` ONLY parses requests whose
//      header is `Content-Type: application/json` (or `+json`). When a browser
//      submits a `<form enctype="multipart/form-data">` or `FormData`,
//      `express.json()` skips it completely—leaving `req.body` as `{}`!
//   2. Memory & Stream Limits: `express.json()` buffers the entire string into
//      memory and runs `JSON.parse()`. A 50MB file would freeze the event loop!
//   3. Why Not Just Base64-Encode Files Inside JSON?
//      While you *can* convert binary bytes to Base64 text (`data:image/png;base64,...`),
//      Base64 **inflates payload size by ~33%** (every 3 bytes become 4 ASCII
//      chars), wastes CPU encoding/decoding on both client and server, and
//      prevents streaming files straight to disk or cloud storage!
//
// 📬 3. `multipart/form-data`, BOUNDARY SEPARATORS & REQUEST PARTS:
// -----------------------------------------------------------------------------
// When the browser sends a `FormData` object containing text fields AND files,
// it generates a random **Boundary Separator** string and puts it in the HTTP
// `Content-Type` header:
//
//   POST /api/upload HTTP/1.1
//   Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxk
//
// Inside the HTTP body, EVERY part is separated by `--` + the boundary, and
// the final end of the request is marked by `--` + boundary + `--`:
//
//   ------WebKitFormBoundary7MA4YWxk\r\n
//   Content-Disposition: form-data; name="title"\r\n        <-- Part 1 Headers
//   \r\n                                                     <-- Blank line (\r\n\r\n)
//   Profile Picture\r\n                                      <-- Part 1 Text Value
//   ------WebKitFormBoundary7MA4YWxk\r\n
//   Content-Disposition: form-data; name="avatar"; filename="me.png"\r\n
//   Content-Type: image/png\r\n                              <-- Part 2 Headers
//   \r\n
//   <RAW BINARY BYTES OF me.png>\r\n                         <-- Part 2 Binary Bytes
//   ------WebKitFormBoundary7MA4YWxk--\r\n                   <-- Closing Boundary!
//
// Each **Multipart Part** has:
//   1. `Content-Disposition`: always has `name="..."` (field name); file parts
//      also include `filename="..."`.
//   2. Optional `Content-Type`: e.g., `image/png`, `application/pdf`.
//   3. Blank line (`\r\n\r\n`) separating headers from body bytes.
//   4. Payload bytes (text or raw binary) up to the next `\r\n--boundary`.
//
// 💡 WHY WE NEED MULTER (COMING IN FILE 02):
// Writing raw boundary-byte parsers by hand is error-prone for large streams.
// Express relies on **Multer** (built on `busboy`) to stream multipart parts
// cleanly into `req.body` (text) and `req.file` / `req.files` (files)!
// =============================================================================

const express = require('express');

const app = express();
const PORT = process.env.PORT || 9201;

// -----------------------------------------------------------------------------
// 1. Route Demonstrating Why `express.json()` Fails on `multipart/form-data`
// -----------------------------------------------------------------------------
app.post('/api/json-only', express.json(), (req, res) => {
  res.json({
    contentTypeReceived: req.headers['content-type'] || '(none)',
    parsedReqBody: req.body,
    reqFile: req.file || null,
    whyItFailed:
      (req.headers['content-type'] || '').includes('multipart/form-data')
        ? 'express.json() ONLY parses application/json! It ignored the multipart/form-data stream completely, leaving req.body empty ({}) and no file!'
        : 'Valid JSON text received—but notice no binary file stream can be attached natively here.'
  });
});

// -----------------------------------------------------------------------------
// 2. Educational Raw Multipart Dissector (Parses Boundary & Parts Live!)
// -----------------------------------------------------------------------------
// Note: We use `express.raw()` with a small 2MB demo limit strictly to inspect
// the raw multipart wire format. In real apps, always use Multer (File 02)!
function parseMultipartPreview(rawBuffer, contentTypeHeader) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentTypeHeader || '');
  if (!boundaryMatch) {
    return { error: 'Missing boundary= parameter in Content-Type header.' };
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const rawLatin1 = rawBuffer.toString('latin1');
  const delimiter = `--${boundary}`;

  // Split by boundary; first slice before first boundary is empty, last slice is "--\r\n"
  const rawSections = rawLatin1.split(delimiter).slice(1);
  const parts = [];

  for (const section of rawSections) {
    if (section.startsWith('--') || section.trim() === '') continue;

    // Strip leading \r\n and trailing \r\n
    const trimmed = section.replace(/^\r\n/, '').replace(/\r\n$/, '');
    const headerEndIndex = trimmed.indexOf('\r\n\r\n');
    if (headerEndIndex === -1) continue;

    const rawHeaders = trimmed.slice(0, headerEndIndex);
    const bodyLatin1 = trimmed.slice(headerEndIndex + 4);
    const bodyBuffer = Buffer.from(bodyLatin1, 'latin1');

    const nameMatch = /name="([^"]+)"/i.exec(rawHeaders);
    const fileMatch = /filename="([^"]*)"/i.exec(rawHeaders);
    const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(rawHeaders);

    const isFile = Boolean(fileMatch);
    const hexPreview = [...bodyBuffer.subarray(0, 16)]
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');

    parts.push({
      partNumber: parts.length + 1,
      kind: isFile ? 'BINARY_FILE_PART' : 'TEXT_FIELD_PART',
      fieldName: nameMatch ? nameMatch[1] : '(unknown)',
      filename: fileMatch ? fileMatch[1] : null,
      partContentType: typeMatch ? typeMatch[1].trim() : 'text/plain (default)',
      rawHeaders: rawHeaders.split('\r\n'),
      sizeBytes: bodyBuffer.length,
      preview: isFile
        ? `First 16 bytes (HEX): ${hexPreview}${bodyBuffer.length > 16 ? ' ...' : ''}`
        : bodyBuffer.toString('utf8')
    });
  }

  return {
    contentTypeHeader,
    boundarySeparator: boundary,
    openingMarker: `--${boundary}`,
    closingMarker: `--${boundary}--`,
    totalPayloadBytes: rawBuffer.length,
    partCount: parts.length,
    parts,
    wireSnippet: rawLatin1.slice(0, 500) + (rawLatin1.length > 500 ? '\n... [binary bytes truncated for display]' : '')
  };
}

app.post(
  '/api/raw-multipart-inspect',
  express.raw({ type: 'multipart/form-data', limit: '2mb' }),
  (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        error: 'Send a real multipart/form-data request (FormData) to inspect its parts!'
      });
    }

    const parsed = parseMultipartPreview(req.body, req.headers['content-type']);
    if (parsed.error) {
      return res.status(400).json({ success: false, ...parsed });
    }

    res.json({ success: true, ...parsed });
  }
);

// -----------------------------------------------------------------------------
// 3. Base64-in-JSON Bloat vs Raw Binary Size Calculator
// -----------------------------------------------------------------------------
app.post('/api/base64-bloat-compare', express.json(), (req, res) => {
  const fileSizeBytes = Math.max(1, Number(req.body?.fileSizeBytes) || 1048576); // default 1 MB
  const base64Bytes = Math.ceil(fileSizeBytes / 3) * 4;
  const overheadBytes = base64Bytes - fileSizeBytes;
  const overheadPercent = ((overheadBytes / fileSizeBytes) * 100).toFixed(2);

  res.json({
    rawBinaryBytes: fileSizeBytes,
    base64JsonBytes: base64Bytes,
    extraWastedBytes: overheadBytes,
    bloatPercentage: `+${overheadPercent}%`,
    verdict: 'Use multipart/form-data instead of Base64-in-JSON for file uploads!'
  });
});

// -----------------------------------------------------------------------------
// 4. Colorful Interactive Multipart & JSON Comparison Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 1: Why Not JSON & Multipart/Form-Data</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b;
      --text:#f8fafc; --muted:#94a3b8;
      --cyan:#22d3ee; --pink:#f472b6; --violet:#a78bfa; --emerald:#34d399; --amber:#fbbf24; --rose:#fb7185;
    }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 15% 10%, rgba(34,211,238,0.16), transparent 40%),
        radial-gradient(circle at 85% 15%, rgba(244,114,182,0.14), transparent 40%),
        var(--bg);
      color:var(--text);
      padding:28px 18px 60px;
      line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { margin-bottom:24px; padding-bottom:18px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; flex-wrap:wrap; gap:14px; align-items:flex-end; }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; background:linear-gradient(90deg,rgba(34,211,238,0.2),rgba(167,139,250,0.2)); color:var(--cyan); border:1px solid rgba(34,211,238,0.35); margin-bottom:10px; }
    h1 { font-size:2.1rem; font-weight:800; background:linear-gradient(135deg,#22d3ee,#a78bfa,#f472b6); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.96rem; margin-top:4px; }
    .pill-nav { display:flex; gap:8px; flex-wrap:wrap; }
    .pill { padding:6px 12px; border-radius:999px; background:var(--panel); border:1px solid var(--border); font-family:'JetBrains Mono',monospace; font-size:0.76rem; color:var(--emerald); }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); backdrop-filter:blur(10px); border:1px solid var(--border); border-radius:16px; padding:22px; margin-bottom:18px; box-shadow:0 14px 36px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.12rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:14px; }
    label { display:block; font-size:0.76rem; font-weight:700; color:var(--muted); margin-bottom:5px; text-transform:uppercase; letter-spacing:0.04em; }
    input[type="text"], input[type="number"], input[type="file"] {
      width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border);
      background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.83rem; margin-bottom:12px;
    }
    .btn-row { display:flex; gap:9px; flex-wrap:wrap; margin-bottom:12px; }
    button { padding:9px 15px; border-radius:9px; border:none; font-weight:700; font-size:0.82rem; cursor:pointer; transition:transform 0.12s,opacity 0.15s; }
    button:hover { transform:translateY(-1px); opacity:0.94; }
    .btn-cyan { background:linear-gradient(135deg,#06b6d4,#3b82f6); color:#fff; }
    .btn-pink { background:linear-gradient(135deg,#ec4899,#8b5cf6); color:#fff; }
    .btn-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); color:#fff; }
    .btn-amber { background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:13px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:280px; overflow:auto; }
    .parts-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px; margin-top:12px; }
    .part-card { background:var(--panel); border-radius:12px; padding:14px; border:1px solid var(--border); }
    .part-card.text { border-color:rgba(34,211,238,0.5); }
    .part-card.file { border-color:rgba(244,114,182,0.55); }
    .part-tag { display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.7rem; font-weight:800; margin-bottom:6px; }
    .part-card.text .part-tag { background:rgba(34,211,238,0.15); color:var(--cyan); }
    .part-card.file .part-tag { background:rgba(244,114,182,0.18); color:var(--pink); }
    .wire-box { background:#03050c; border:1px dashed #334155; border-radius:10px; padding:13px; font-family:'JetBrains Mono',monospace; font-size:0.77rem; color:#cbd5e1; white-space:pre-wrap; word-break:break-all; margin-top:12px; }
    .interview { background:linear-gradient(135deg,rgba(15,23,42,0.95),rgba(30,27,75,0.7)); border:1px solid rgba(167,139,250,0.35); border-radius:14px; padding:18px; }
    .interview h3 { color:var(--amber); margin-bottom:8px; font-size:1rem; }
    .interview p { color:#cbd5e1; font-size:0.88rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">07_file_uploads • Section 1 • Multipart Wire Protocol</span>
        <h1>Why JSON Isn't Enough &amp; <code>multipart/form-data</code> Dissector</h1>
        <p class="subtitle">Watch <code>express.json()</code> drop <code>FormData</code> uploads, dissect real boundary separators &amp; binary parts, and measure Base64 bloat.</p>
      </div>
      <div class="pill-nav">
        <span class="pill">Port: ${PORT}</span>
        <span class="pill" style="color:var(--pink);">Zero Multer Yet (Raw HTTP Lab)</span>
      </div>
    </header>

    <div class="grid-2">
      <!-- Upload Form: Compare express.json() vs Raw Multipart -->
      <div class="card">
        <h2><span>🧪</span> 1. Send Real <code>FormData</code> (Text + Binary File)</h2>
        <p class="hint">Pick any small file (or use the auto-generated sample PNG bytes) and test what <code>express.json()</code> sees vs what the raw HTTP stream actually carries.</p>

        <label>Text Field: <code>title</code></label>
        <input type="text" id="textTitle" value="Quarterly Architecture Diagram" />

        <label>Text Field: <code>category</code></label>
        <input type="text" id="textCategory" value="diagrams" />

        <label>File Field: <code>document</code> (Optional—auto-generates a sample binary PNG if blank)</label>
        <input type="file" id="fileInput" />

        <div class="btn-row">
          <button class="btn-rose" onclick="sendToExpressJson()">Send FormData → express.json() (Fails!)</button>
          <button class="btn-cyan" onclick="dissectMultipart()">Send FormData → Dissect Boundary &amp; Parts</button>
        </div>

        <div class="terminal" id="jsonResult">// Click either button above to inspect server behavior...</div>
      </div>

      <!-- Base64 Bloat & Text vs Binary Comparison -->
      <div class="card">
        <h2><span>📊</span> 2. Text vs Binary &amp; Base64-in-JSON Bloat Calculator</h2>
        <p class="hint">Why stuffing files as Base64 inside <code>express.json()</code> wastes ~33% bandwidth &amp; memory.</p>

        <label>Original Binary File Size (Bytes)</label>
        <input type="number" id="sizeBytes" value="1048576" />
        <div class="btn-row">
          <button class="btn-amber" onclick="setSize(102400)">100 KB Avatar</button>
          <button class="btn-amber" onclick="setSize(5242880)">5 MB PDF</button>
          <button class="btn-pink" onclick="calcBloat()">Calculate Base64 Bloat</button>
        </div>
        <div class="terminal" id="bloatResult">// Calculation appears here...</div>
      </div>
    </div>

    <!-- Dissected Multipart Parts Visualizer -->
    <div class="card">
      <h2><span>🔬</span> 3. Dissected Multipart Parts &amp; Boundary Separator</h2>
      <p class="hint" id="boundarySummary">Send a FormData request above to see the exact <code>--boundary</code> markers and part headers generated by your browser.</p>
      <div class="parts-grid" id="partsGrid"></div>
      <div class="wire-box" id="wireSnippet">// Raw HTTP multipart wire preview appears here...</div>
    </div>

    <div class="interview">
      <h3><span>🎤</span> Interview Gold: Why Can't We Use <code>express.json()</code> for File Uploads?</h3>
      <p><strong>Answer:</strong> <code>express.json()</code> only parses UTF-8 JSON strings when <code>Content-Type</code> is <code>application/json</code>. Browsers send files via <code>multipart/form-data</code>—splitting text fields and raw binary byte chunks using a random <code>boundary</code> separator in the header. Because <code>express.json()</code> doesn't understand multipart boundaries or binary streams, <code>req.body</code> stays empty <code>{}</code>, so we use streaming middleware like <strong>Multer</strong>.</p>
    </div>
  </div>

  <script>
    function buildDemoFormData() {
      const fd = new FormData();
      fd.append('title', document.getElementById('textTitle').value);
      fd.append('category', document.getElementById('textCategory').value);
      const fileEl = document.getElementById('fileInput');
      if (fileEl.files && fileEl.files[0]) {
        fd.append('document', fileEl.files[0]);
      } else {
        // Real PNG magic header bytes + dummy data so binary hex preview works with 1 click
        const pngHeader = new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x00,0x00,0x00,0x0D,0x49,0x48,0x44,0x52,0xDE,0xAD,0xBE,0xEF]);
        const blob = new Blob([pngHeader], { type: 'image/png' });
        fd.append('document', blob, 'sample-avatar.png');
      }
      return fd;
    }

    async function sendToExpressJson() {
      const fd = buildDemoFormData();
      const r = await fetch('/api/json-only', { method: 'POST', body: fd });
      document.getElementById('jsonResult').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    async function dissectMultipart() {
      const fd = buildDemoFormData();
      const r = await fetch('/api/raw-multipart-inspect', { method: 'POST', body: fd });
      const data = await r.json();
      document.getElementById('jsonResult').textContent = 'Dissected ' + data.partCount + ' multipart parts (' + data.totalPayloadBytes + ' bytes total).';

      document.getElementById('boundarySummary').innerHTML =
        'Header: <code>' + data.contentTypeHeader + '</code><br>' +
        'Opening Marker: <code>' + data.openingMarker + '</code> • Closing Marker: <code>' + data.closingMarker + '</code>';

      const grid = document.getElementById('partsGrid');
      grid.innerHTML = '';
      (data.parts || []).forEach(function (p) {
        const card = document.createElement('div');
        card.className = 'part-card ' + (p.kind === 'BINARY_FILE_PART' ? 'file' : 'text');

        const tag = document.createElement('span');
        tag.className = 'part-tag';
        tag.textContent = 'PART #' + p.partNumber + ' • ' + p.kind;

        const body = document.createElement('pre');
        body.style.cssText = 'font-family:JetBrains Mono,monospace;font-size:0.76rem;white-space:pre-wrap;word-break:break-word;color:#e2e8f0;';
        body.textContent =
          'fieldName: ' + p.fieldName + '\\n' +
          (p.filename ? 'filename: ' + p.filename + '\\n' : '') +
          'Content-Type: ' + p.partContentType + '\\n' +
          'sizeBytes: ' + p.sizeBytes + '\\n' +
          'payload: ' + p.preview;

        card.appendChild(tag);
        card.appendChild(body);
        grid.appendChild(card);
      });

      document.getElementById('wireSnippet').textContent = data.wireSnippet || '';
    }

    function setSize(n) {
      document.getElementById('sizeBytes').value = n;
      calcBloat();
    }

    async function calcBloat() {
      const r = await fetch('/api/base64-bloat-compare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileSizeBytes: Number(document.getElementById('sizeBytes').value) })
      });
      document.getElementById('bloatResult').textContent = JSON.stringify(await r.json(), null, 2);
    }

    calcBloat();
    dissectMultipart();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n📦 Section 1 (Why Not JSON & Multipart Lab) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, parseMultipartPreview };
