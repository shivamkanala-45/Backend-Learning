// =============================================================================
// 🆔 SECTION 2: MongoDB ObjectId Anatomy & Primary Key (SERIAL / UUID) vs ObjectId
// =============================================================================
//
// 🧠 1. WHAT IS A MONGODB `ObjectId`?
// -----------------------------------------------------------------------------
// In PostgreSQL, when you insert a row (`INSERT INTO tasks ...`), PostgreSQL's
// `SERIAL` sequence generates `id = 1, 2, 3...` INSIDE the database.
//
// In MongoDB, EVERY document has a mandatory `_id` field, and by default MongoDB
// uses an **`ObjectId`**: a **12-byte** (24 hexadecimal character) identifier
// generated automatically by your Node.js driver/Mongoose **BEFORE** the
// document even reaches the database!
//
// 🔬 2. THE 12-BYTE (24-HEX) ANATOMY OF AN `ObjectId`:
// -----------------------------------------------------------------------------
// Example: `67652a9f` `4c1b8a0012` `a9e101`
//          ├────────┤ ├──────────┤ ├──────┤
//           4 bytes    5 bytes      3 bytes   = 12 Bytes Total (24 Hex Chars)
//
//   • Bytes 0–3 (8 hex chars) — **Unix Timestamp (seconds)**:
//     Seconds since Jan 1, 1970 UTC. Gives every `ObjectId` its built-in
//     creation time (`objectId.getTimestamp()`) and rough chronological sort order!
//   • Bytes 4–8 (10 hex chars) — **Random Machine/Process Value**:
//     Unique per server/process so two servers never collide!
//   • Bytes 9–11 (6 hex chars) — **Incrementing Counter**:
//     Initialized to a random value, increments by 1 for multiple documents
//     created within the exact same second.
//
// ⚔️ 3. PRIMARY KEY (`SERIAL` / `UUID`) vs `ObjectId`:
// -----------------------------------------------------------------------------
//   | Feature              | PG `SERIAL` (Int)    | PG `UUID v4`       | Mongo `ObjectId`     |
//   |----------------------|----------------------|--------------------|----------------------|
//   | Size                 | 4 bytes (small)      | 16 bytes           | 12 bytes             |
//   | Format               | `1, 2, 3, 42`        | `550e8400-e29b...` | `67652a9f4c1b...`    |
//   | Who generates it?    | Database (`SERIAL`)  | App or DB          | App/Driver or DB     |
//   | Time-ordered?        | Yes (by insert)      | No (random)        | Yes (4-byte ts)      |
//   | Sharding-friendly?   | Hard (central lock)  | Easy               | Easy (built for it!) |
//   | Leaks total count?   | YES! (`id=42` = 42nd)| No                 | Partially (ts/seq)   |
//   | Easy ID guessing?    | YES (`1, 2, 3...`)   | No                 | Harder than int      |
//
// ⚠️ 4. EXPRESS ROUTE VALIDATION TRAP (`CastError`):
// -----------------------------------------------------------------------------
// In PostgreSQL, if someone requests `GET /api/tasks/abc`, `parseInt('abc', 10)`
// gives `NaN` so you return `400 Bad Request`.
// In Mongoose, passing `'abc'` to `Task.findById('abc')` throws a **`CastError`**
// because `'abc'` is not 24 valid hex characters!
// Always check `mongoose.isValidObjectId(req.params.id)` FIRST and return `400`!
// =============================================================================

const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 9302;

app.use(express.json());

let pgSerialCounter = 1;

function dissectObjectId(hexId) {
  if (!mongoose.isValidObjectId(hexId)) {
    return { valid: false, error: `'${hexId}' is NOT a valid 24-char hex ObjectId.` };
  }

  const normalized = new mongoose.Types.ObjectId(hexId).toHexString();
  const timestampHex = normalized.slice(0, 8);
  const randomHex = normalized.slice(8, 18);
  const counterHex = normalized.slice(18, 24);

  const unixSeconds = parseInt(timestampHex, 16);
  const createdAt = new Date(unixSeconds * 1000).toISOString();
  const counterValue = parseInt(counterHex, 16);

  return {
    valid: true,
    objectId: normalized,
    byteLength: 12,
    hexLength: 24,
    segments: {
      timestamp4Bytes: { hex: timestampHex, unixSeconds, decodedDateUTC: createdAt },
      randomProcess5Bytes: { hex: randomHex, purpose: 'Unique per machine + Node process' },
      counter3Bytes: { hex: counterHex, decimalCounter: counterValue }
    }
  };
}

// -----------------------------------------------------------------------------
// 1. API Endpoints: ObjectId Dissector, ID Comparison & Route Param Guard
// -----------------------------------------------------------------------------
app.post('/api/objectid/generate', (req, res) => {
  const count = Math.min(10, Math.max(1, Number(req.body?.count) || 1));
  const generated = [];
  for (let i = 0; i < count; i++) {
    const id = new mongoose.Types.ObjectId();
    generated.push(dissectObjectId(id.toHexString()));
  }
  res.status(201).json({ count: generated.length, generated });
});

app.post('/api/objectid/inspect', (req, res) => {
  const rawId = String(req.body?.id || '').trim();
  const info = dissectObjectId(rawId);
  if (!info.valid) {
    return res.status(400).json(info);
  }
  res.json(info);
});

app.get('/api/compare-ids', (req, res) => {
  const samples = [];
  for (let i = 0; i < 4; i++) {
    const oid = new mongoose.Types.ObjectId();
    samples.push({
      postgresSerial: pgSerialCounter++,
      postgresUuidV4: crypto.randomUUID(),
      mongoObjectId: oid.toHexString(),
      objectIdTimestamp: oid.getTimestamp().toISOString()
    });
  }
  res.json({
    note: 'Notice: pgSerial is sequential (leaks count & easy to guess); UUID is 16B random; ObjectId is 12B time-ordered + globally unique!',
    samples
  });
});

// Express Route Param Validator Guard (prevents Mongoose CastError 500s!)
app.get('/api/tasks/:id', (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_OBJECT_ID',
      message: `'${id}' failed mongoose.isValidObjectId()! Returning clean 400 instead of crashing with CastError.`
    });
  }

  res.json({
    success: true,
    message: 'Valid 24-hex ObjectId passed route guard!',
    dissection: dissectObjectId(id)
  });
});

// -----------------------------------------------------------------------------
// 2. Colorful Interactive ObjectId & Primary Key Lab UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 2: ObjectId vs Primary Key Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#060913; --card:#0f172a; --panel:#040711; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --amber:#fbbf24; --cyan:#22d3ee; --pink:#f472b6; --emerald:#34d399; --violet:#a78bfa; --rose:#fb7185; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body {
      font-family:'Plus Jakarta Sans',sans-serif;
      background:
        radial-gradient(circle at 12% 10%, rgba(251,191,36,0.15), transparent 40%),
        radial-gradient(circle at 88% 15%, rgba(167,139,250,0.16), transparent 40%),
        var(--bg);
      color:var(--text);
      padding:28px 18px 60px;
      line-height:1.6;
    }
    .container { max-width:1160px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:14px; margin-bottom:24px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:5px 13px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(251,191,36,0.16); color:var(--amber); border:1px solid rgba(251,191,36,0.35); margin-bottom:8px; }
    h1 { font-size:2.05rem; font-weight:800; background:linear-gradient(135deg,#fbbf24,#f472b6,#a78bfa); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .oid-banner { background:var(--panel); border:1px solid var(--border); border-radius:14px; padding:18px; text-align:center; font-family:'JetBrains Mono',monospace; font-size:1.45rem; font-weight:700; letter-spacing:0.06em; margin-bottom:18px; word-break:break-all; }
    .seg-ts { color:var(--cyan); }
    .seg-rand { color:var(--pink); }
    .seg-cnt { color:var(--emerald); }
    .legend { display:flex; justify-content:center; gap:18px; flex-wrap:wrap; font-size:0.8rem; margin-top:10px; font-family:'Plus Jakarta Sans',sans-serif; font-weight:600; letter-spacing:0; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:rgba(15,23,42,0.88); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; box-shadow:0 14px 34px rgba(0,0,0,0.35); }
    .card h2 { font-size:1.1rem; margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    input { width:100%; padding:10px 12px; border-radius:9px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.83rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border:none; border-radius:8px; font-weight:700; font-size:0.81rem; cursor:pointer; color:#fff; }
    .b-amber { background:linear-gradient(135deg,#f59e0b,#d97706); }
    .b-violet { background:linear-gradient(135deg,#8b5cf6,#6366f1); }
    .b-cyan { background:linear-gradient(135deg,#06b6d4,#2563eb); }
    .b-rose { background:linear-gradient(135deg,#f43f5e,#e11d48); }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:260px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:0.8rem; margin-top:8px; }
    th, td { text-align:left; padding:8px; border-bottom:1px solid var(--border); font-family:'JetBrains Mono',monospace; }
    th { color:var(--muted); font-size:0.72rem; text-transform:uppercase; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">08_mongodb • Section 2 • Identifiers</span>
        <h1>MongoDB <code>ObjectId</code> vs PostgreSQL Primary Key</h1>
        <p class="subtitle">Dissect the 12-byte (24-hex) <code>ObjectId</code>, compare <code>SERIAL</code> vs <code>UUID v4</code> vs <code>ObjectId</code>, and test <code>isValidObjectId()</code> guards.</p>
      </div>
      <button class="b-amber" onclick="mintNew()">Mint New ObjectId</button>
    </header>

    <!-- Color-Coded 12-Byte ObjectId Banner -->
    <div class="oid-banner">
      <div id="oidVisualizer">Loading...</div>
      <div class="legend">
        <span class="seg-ts">■ 4B Timestamp (8 hex)</span>
        <span class="seg-rand">■ 5B Random Machine/Process (10 hex)</span>
        <span class="seg-cnt">■ 3B Incrementing Counter (6 hex)</span>
      </div>
    </div>

    <div class="grid-2">
      <!-- Dissector & Route Param Guard -->
      <div class="card">
        <h2><span>🔬</span> 1. Dissect &amp; Validate <code>:id</code> (Prevent <code>CastError</code>)</h2>
        <p class="hint">Paste any ObjectId or invalid string to test <code>mongoose.isValidObjectId(id)</code>.</p>
        <input id="idInput" placeholder="24-char hex ObjectId..." />
        <div class="btn-row">
          <button class="b-cyan" onclick="inspectId()">Dissect ObjectId</button>
          <button class="b-violet" onclick="testRouteGuard()">Test GET /api/tasks/:id</button>
          <button class="b-rose" onclick="testInvalid()">Preset: Invalid ID ("not-an-id")</button>
        </div>
        <div class="terminal" id="inspectOut">// Dissection result appears here...</div>
      </div>

      <!-- SERIAL vs UUID vs ObjectId Generator -->
      <div class="card">
        <h2><span>⚔️</span> 2. Live Showdown: <code>SERIAL</code> vs <code>UUID v4</code> vs <code>ObjectId</code></h2>
        <p class="hint">Watch how sequential <code>SERIAL</code> integers differ from distributed <code>UUID</code> and time-ordered <code>ObjectId</code>.</p>
        <button class="b-amber" onclick="compareIds()">Generate 4 IDs Across Both DBs</button>
        <table>
          <thead><tr><th>PG SERIAL</th><th>PG UUID v4</th><th>Mongo ObjectId (12B)</th></tr></thead>
          <tbody id="compareBody"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    function renderColorOid(info) {
      if (!info || !info.valid) return;
      const s = info.segments;
      document.getElementById('oidVisualizer').innerHTML =
        '<span class="seg-ts">' + s.timestamp4Bytes.hex + '</span>' +
        '<span class="seg-rand">' + s.randomProcess5Bytes.hex + '</span>' +
        '<span class="seg-cnt">' + s.counter3Bytes.hex + '</span>';
      document.getElementById('idInput').value = info.objectId;
    }

    async function mintNew() {
      const r = await fetch('/api/objectid/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: 1 })
      });
      const data = await r.json();
      const first = data.generated[0];
      renderColorOid(first);
      document.getElementById('inspectOut').textContent = JSON.stringify(first, null, 2);
    }

    async function inspectId() {
      const r = await fetch('/api/objectid/inspect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: document.getElementById('idInput').value })
      });
      const data = await r.json();
      if (data.valid) renderColorOid(data);
      document.getElementById('inspectOut').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(data, null, 2);
    }

    async function testRouteGuard() {
      const id = document.getElementById('idInput').value.trim();
      const r = await fetch('/api/tasks/' + encodeURIComponent(id));
      document.getElementById('inspectOut').textContent = 'GET /api/tasks/' + id + ' -> HTTP ' + r.status + '\\n' + JSON.stringify(await r.json(), null, 2);
    }

    function testInvalid() {
      document.getElementById('idInput').value = 'not-an-object-id';
      testRouteGuard();
    }

    async function compareIds() {
      const r = await fetch('/api/compare-ids');
      const data = await r.json();
      const tbody = document.getElementById('compareBody');
      tbody.innerHTML = '';
      data.samples.forEach(function (row) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = row.postgresSerial;
        const td2 = document.createElement('td'); td2.textContent = row.postgresUuidV4.slice(0, 18) + '...';
        const td3 = document.createElement('td'); td3.textContent = row.mongoObjectId;
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
        tbody.appendChild(tr);
      });
    }

    mintNew();
    compareIds();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🆔 Section 2 (ObjectId vs Primary Key Lab) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, dissectObjectId };
