// =============================================================================
// 🌐 SECURITY SECTION 2: CORS (Cross-Origin Resource Sharing)
// =============================================================================
//
// 🧠 1. WHAT IS AN ORIGIN? (PROTOCOL + DOMAIN + PORT)
// -----------------------------------------------------------------------------
// An Origin is defined by THREE exact parts:
//   Origin = <protocol> + <domain/host> + <port>
//
// Let's compare against `http://localhost:5173`:
//   • `http://localhost:5173/dashboard` --> ✅ SAME ORIGIN (path doesn't matter)
//   • `http://localhost:3000/api/tasks` --> ❌ CROSS-ORIGIN (different port: 5173 vs 3000)
//   • `https://localhost:5173`          --> ❌ CROSS-ORIGIN (http vs https)
//   • `http://127.0.0.1:5173`           --> ❌ CROSS-ORIGIN (localhost vs 127.0.0.1)
//
// 🛡️ 2. SAME-ORIGIN POLICY (SOP) & WHY CORS EXISTS:
// -----------------------------------------------------------------------------
// By default, browsers enforce the **Same-Origin Policy (SOP)**:
//   JavaScript running on Origin A (`http://evil.com`) is BLOCKED from reading
//   responses fetched from Origin B (`https://mybank.com`).
//
// WHY? Without SOP, any random website you visit could silently `fetch()` your
// private bank API or Gmail inbox using your browser and read the response!
//
// WHAT IS CORS?
// When your own React/Vite frontend (`http://localhost:5173`) legitimately needs
// to call your Express API (`http://localhost:9102`), they have different ports
// (different origins!). **CORS** is a browser mechanism where the backend sends
// HTTP response headers explicitly saying: "Yes, `http://localhost:5173` is
// allowed to read this response."
//
// ⚠️ CRITICAL REALIZATION: POSTMAN & CURL DO NOT ENFORCE CORS!
// -----------------------------------------------------------------------------
// CORS is enforced strictly by **WEB BROWSERS** (Chrome, Firefox, Safari).
// Tools like Postman, `curl`, Thunder Client, or another Node.js server ignore
// CORS headers completely and always receive the response!
// 👉 Therefore: CORS is NOT authentication or a server firewall. You STILL need
//    JWT / Session auth and RBAC on every private route!
//
// ✈️ 3. PREFLIGHT REQUESTS (`OPTIONS`) — STEP-BY-STEP FLOW:
// -----------------------------------------------------------------------------
// Browsers classify cross-origin requests into two categories:
//   • "Simple" requests: `GET` / `HEAD` / `POST` with only basic headers and
//     basic Content-Types (`text/plain`, `application/x-www-form-urlencoded`,
//     `multipart/form-data`). Sent directly.
//   • "Preflighted" requests: `PUT`, `PATCH`, `DELETE`, `Content-Type: application/json`,
//     OR custom headers like `Authorization: Bearer <token>`!
//     Why does `Authorization` trigger a preflight? Because it is NOT a
//     CORS-safelisted header—the browser asks the backend for permission FIRST
//     before sending credentials or mutating data!
//
// COMPLETE PREFLIGHT REQUEST FLOW:
//   Step 1: Frontend (`http://localhost:5173`) executes:
//           `fetch('http://localhost:9102/api/profile', {
//              method: 'DELETE',
//              headers: { 'Authorization': 'Bearer ...', 'Content-Type': 'application/json' }
//            })`
//   Step 2: Browser PAUSES the `DELETE` request and sends a lightweight `OPTIONS`
//           preflight request FIRST:
//             OPTIONS /api/profile HTTP/1.1
//             Origin: http://localhost:5173
//             Access-Control-Request-Method: DELETE
//             Access-Control-Request-Headers: authorization, content-type
//   Step 3: Express CORS middleware inspects the headers and replies `204 No Content`:
//             Access-Control-Allow-Origin: http://localhost:5173
//             Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
//             Access-Control-Allow-Headers: Content-Type, Authorization
//             Access-Control-Allow-Credentials: true
//   Step 4: Browser verifies the permissions match. If approved, the browser NOW
//           sends the real `DELETE /api/profile` request! If rejected, the browser
//           blocks the real request and throws a CORS error in DevTools Console.
//
// 📋 4. THE 6 CORS HEADERS EXPLAINED INDIVIDUALLY:
// -----------------------------------------------------------------------------
//   1. `Origin` (Request Header — sent by Browser):
//      Identifies who is making the cross-origin call (`http://localhost:5173`).
//   2. `Access-Control-Request-Method` (Preflight Request Header — sent by Browser):
//      Tells the server which HTTP verb (`PUT`, `DELETE`, etc.) the real request wants to use.
//   3. `Access-Control-Request-Headers` (Preflight Request Header — sent by Browser):
//      Lists non-simple headers (`authorization, content-type`) the real request wants to send.
//   4. `Access-Control-Allow-Origin` (Response Header — sent by Server):
//      Specifies which origin (`http://localhost:5173` or `*`) may read the response.
//   5. `Access-Control-Allow-Methods` (Preflight Response Header — sent by Server):
//      Comma-separated list of HTTP methods permitted from that origin.
//   6. `Access-Control-Allow-Headers` (Preflight Response Header — sent by Server):
//      Comma-separated list of request headers permitted from that origin.
//
// ⚠️ 5. WHY `origin: "*"` IS DANGEROUS & HOW COOKIES/CREDENTIALS WORK:
// -----------------------------------------------------------------------------
//   • `Access-Control-Allow-Origin: *` lets ANY website on the internet read your
//     API's responses inside a user's browser (only appropriate for truly public
//     read-only APIs like public weather or open docs—NEVER private APIs!).
//   • CORS WITH COOKIES / CREDENTIALS:
//     If your frontend sends cookies (`fetch(url, { credentials: 'include' })` or
//     Axios `withCredentials: true`), the server MUST send:
//       `Access-Control-Allow-Credentials: true`
//       AND `Access-Control-Allow-Origin` MUST be an **exact explicit origin**
//       (e.g., `http://localhost:5173`). Browsers flatly REJECT `*` when
//       `Allow-Credentials: true`!
//
// 📦 6. PRODUCTION EXPRESS `cors` PACKAGE EQUIVALENT:
// -----------------------------------------------------------------------------
// In a real Express project (`npm install cors`):
//   const cors = require('cors');
//   const allowedOrigins = ['http://localhost:5173', 'https://app.example.com'];
//   app.use(cors({
//     origin: (origin, callback) => {
//       if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
//       return callback(new Error('Not allowed by CORS'));
//     },
//     methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
//     allowedHeaders: ['Content-Type', 'Authorization'],
//     credentials: true
//   }));
//
// ❌ 7. COMMON MISTAKES & SECURITY CONSIDERATIONS:
// -----------------------------------------------------------------------------
//   • Mistake 1 (Blindly reflecting Origin): Setting `Access-Control-Allow-Origin`
//     to `req.headers.origin` WITHOUT checking an allowlist (`ALLOWED_ORIGINS`).
//     That is just as dangerous as `origin: "*"`—and even worse when combined
//     with `credentials: true`!
//   • Mistake 2 (`origin: "*"` with `credentials: true`): Browsers strictly reject
//     wildcard `*` on credentialed requests.
//   • Mistake 3 (Missing `Authorization` in `allowedHeaders`): Causes preflight
//     `OPTIONS` requests to fail when the frontend sends Bearer JWTs.
//   • Mistake 4 (Forgetting `Vary: Origin`): A CDN or proxy may cache a CORS
//     response for one origin and serve the wrong `Allow-Origin` to another.
//   • Mistake 5 (Treating CORS as security): Remember Postman, `curl`, and
//     backend scripts ignore CORS completely—always protect routes with auth!
// =============================================================================

const express = require('express');

const app = express();
const PORT = process.env.PORT || 9102;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Dynamic Policy State & Custom Express CORS Middleware
// -----------------------------------------------------------------------------
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:3000',
  `http://localhost:${PORT}`
]);

const corsPolicyState = {
  mode: 'STRICT_ALLOWLIST', // 'STRICT_ALLOWLIST' | 'WILDCARD_PUBLIC' | 'BROKEN_WILDCARD_CREDS'
  allowedMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token']
};

function corsMiddleware(req, res, next) {
  const requestOrigin = req.headers.origin;

  if (corsPolicyState.mode === 'WILDCARD_PUBLIC') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (corsPolicyState.mode === 'BROKEN_WILDCARD_CREDS') {
    // Intentional anti-pattern demo: browsers reject '*' + Allow-Credentials: true
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (requestOrigin && ALLOWED_ORIGINS.has(requestOrigin)) {
    // Production standard: echo exact trusted origin + Vary: Origin
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  } else if (requestOrigin && !ALLOWED_ORIGINS.has(requestOrigin)) {
    if (req.method === 'OPTIONS') {
      return res.status(403).json({
        success: false,
        error: `CORS Preflight Rejected: Origin '${requestOrigin}' is not in ALLOWED_ORIGINS.`
      });
    }
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', corsPolicyState.allowedMethods.join(', '));
    res.setHeader('Access-Control-Allow-Headers', corsPolicyState.allowedHeaders.join(', '));
    res.setHeader('Access-Control-Max-Age', '600');
    return res.status(204).end();
  }

  next();
}

app.use(corsMiddleware);

// -----------------------------------------------------------------------------
// 2. Origin Analyzer, Policy Controller & Preflight Simulator APIs
// -----------------------------------------------------------------------------
app.post('/api/cors/analyze-origin', (req, res) => {
  const { frontendUrl = 'http://localhost:5173/tasks', backendUrl = `http://localhost:${PORT}/api/tasks` } = req.body;
  try {
    const fe = new URL(frontendUrl);
    const be = new URL(backendUrl);
    const sameOrigin = fe.origin === be.origin;
    const differences = [];
    if (fe.protocol !== be.protocol) differences.push(`Protocol differs (${fe.protocol} vs ${be.protocol})`);
    if (fe.hostname !== be.hostname) differences.push(`Domain/Host differs (${fe.hostname} vs ${be.hostname})`);
    if ((fe.port || (fe.protocol === 'https:' ? '443' : '80')) !== (be.port || (be.protocol === 'https:' ? '443' : '80'))) {
      differences.push(`Port differs (${fe.port || 'default'} vs ${be.port || 'default'})`);
    }

    res.json({
      sameOrigin,
      verdict: sameOrigin ? 'SAME-ORIGIN (SOP allows directly)' : 'CROSS-ORIGIN (CORS headers required by browser)',
      frontendOrigin: fe.origin,
      backendOrigin: be.origin,
      differences
    });
  } catch {
    res.status(400).json({ success: false, error: 'Please provide valid URLs including http:// or https://' });
  }
});

app.get('/api/cors/config', (req, res) => {
  res.json({
    mode: corsPolicyState.mode,
    allowedOrigins: [...ALLOWED_ORIGINS],
    allowedMethods: corsPolicyState.allowedMethods,
    allowedHeaders: corsPolicyState.allowedHeaders
  });
});

app.post('/api/cors/config', (req, res) => {
  const { mode, addOrigin, removeOrigin } = req.body;
  if (['STRICT_ALLOWLIST', 'WILDCARD_PUBLIC', 'BROKEN_WILDCARD_CREDS'].includes(mode)) {
    corsPolicyState.mode = mode;
  }
  if (addOrigin && typeof addOrigin === 'string') {
    try {
      ALLOWED_ORIGINS.add(new URL(addOrigin).origin);
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid origin URL.' });
    }
  }
  if (removeOrigin && ALLOWED_ORIGINS.has(removeOrigin) && removeOrigin !== `http://localhost:${PORT}`) {
    ALLOWED_ORIGINS.delete(removeOrigin);
  }
  res.json({
    success: true,
    mode: corsPolicyState.mode,
    allowedOrigins: [...ALLOWED_ORIGINS]
  });
});

app.post('/api/cors/simulate-request', (req, res) => {
  const {
    origin = 'http://localhost:5173',
    method = 'DELETE',
    contentType = 'application/json',
    hasAuthorizationHeader = true,
    withCredentials = true
  } = req.body;

  const upperMethod = String(method).toUpperCase();
  const isSimpleMethod = ['GET', 'HEAD', 'POST'].includes(upperMethod);
  const isSimpleContentType = ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'].includes(
    String(contentType).toLowerCase()
  );

  const preflightTriggers = [];
  if (!isSimpleMethod) preflightTriggers.push(`HTTP method '${upperMethod}' is not simple`);
  if (upperMethod === 'POST' && !isSimpleContentType) preflightTriggers.push(`Content-Type '${contentType}' is not CORS-safelisted`);
  if (hasAuthorizationHeader) preflightTriggers.push("Custom 'Authorization' header is not CORS-safelisted");

  const needsPreflight = preflightTriggers.length > 0;
  const originAllowed =
    corsPolicyState.mode === 'WILDCARD_PUBLIC' ||
    corsPolicyState.mode === 'BROKEN_WILDCARD_CREDS' ||
    ALLOWED_ORIGINS.has(origin);

  let browserDecision = 'ALLOWED';
  let reason = 'Origin and policy permit the browser to read the response.';

  if (withCredentials && corsPolicyState.mode === 'WILDCARD_PUBLIC') {
    browserDecision = 'BLOCKED BY BROWSER';
    reason = 'Missing Access-Control-Allow-Credentials: true for credentialed request.';
  } else if (withCredentials && corsPolicyState.mode === 'BROKEN_WILDCARD_CREDS') {
    browserDecision = 'BLOCKED BY BROWSER';
    reason = "Browser forbids Access-Control-Allow-Origin: '*' when Access-Control-Allow-Credentials: true!";
  } else if (!originAllowed) {
    browserDecision = 'BLOCKED BY BROWSER';
    reason = `Origin '${origin}' is not in ALLOWED_ORIGINS—Access-Control-Allow-Origin is omitted.`;
  }

  const responseAllowOrigin =
    corsPolicyState.mode === 'STRICT_ALLOWLIST'
      ? (ALLOWED_ORIGINS.has(origin) ? origin : '(omitted)')
      : '*';

  res.json({
    needsPreflight,
    preflightTriggers,
    browserDecision,
    reason,
    wireTrace: {
      step1_jsFetch: { origin, method: upperMethod, contentType, hasAuthorizationHeader, withCredentials },
      step2_preflightRequest: needsPreflight
        ? {
            method: 'OPTIONS',
            headers: {
              Origin: origin,
              'Access-Control-Request-Method': upperMethod,
              'Access-Control-Request-Headers': [
                hasAuthorizationHeader ? 'authorization' : null,
                contentType !== 'text/plain' ? 'content-type' : null
              ].filter(Boolean).join(', ') || '(none)'
            }
          }
        : 'Skipped (Simple Request)',
      step3_serverHeaders: {
        'Access-Control-Allow-Origin': responseAllowOrigin,
        'Access-Control-Allow-Methods': corsPolicyState.allowedMethods.join(', '),
        'Access-Control-Allow-Headers': corsPolicyState.allowedHeaders.join(', '),
        ...(corsPolicyState.mode !== 'WILDCARD_PUBLIC' ? { 'Access-Control-Allow-Credentials': 'true' } : {})
      },
      step4_postmanOrCurl: 'ALWAYS SUCCEEDS (Postman/curl ignore CORS headers completely—only Auth stops them!)'
    }
  });
});

// Real Express endpoints
app.get('/api/public-data', (req, res) => {
  res.json({
    success: true,
    receivedOrigin: req.headers.origin || '(none - same-origin or curl/Postman)',
    corsAllowOriginSet: res.getHeader('Access-Control-Allow-Origin') || null,
    data: { message: 'Response returned by Express server.' }
  });
});

app.delete('/api/protected-item/:id', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Missing Authorization: Bearer <token> header (CORS is not authentication!).'
    });
  }
  res.json({
    success: true,
    message: `Item ${req.params.id} deleted after passing CORS preflight AND Bearer auth.`
  });
});

// -----------------------------------------------------------------------------
// 3. Professional Interactive CORS Studio UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Section 2: CORS & Preflight Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root { --bg:#070b14; --card:#0f172a; --panel:#050811; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --blue:#38bdf8; --green:#34d399; --red:#f87171; --amber:#fbbf24; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Plus Jakarta Sans',sans-serif; background:radial-gradient(circle at top,#0e2238 0%,var(--bg) 55%); color:var(--text); padding:28px 18px 60px; line-height:1.6; }
    .container { max-width:1140px; margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:22px; padding-bottom:16px; border-bottom:1px solid var(--border); }
    .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:0.74rem; font-weight:700; text-transform:uppercase; background:rgba(56,189,248,0.14); color:var(--blue); border:1px solid rgba(56,189,248,0.3); margin-bottom:8px; }
    h1 { font-size:2rem; font-weight:800; background:linear-gradient(135deg,#f8fafc,#38bdf8); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .subtitle { color:var(--muted); font-size:0.95rem; }
    .grid-2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(460px,1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:560px) { .grid-2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
    .card h2 { font-size:1.1rem; margin-bottom:6px; }
    .hint { color:var(--muted); font-size:0.84rem; margin-bottom:12px; }
    label { display:block; font-size:0.76rem; font-weight:600; color:var(--muted); margin-bottom:4px; text-transform:uppercase; }
    input, select { width:100%; padding:9px 12px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); font-family:'JetBrains Mono',monospace; font-size:0.82rem; margin-bottom:10px; }
    .btn-row { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    button { padding:8px 13px; border-radius:8px; border:none; font-weight:600; font-size:0.81rem; cursor:pointer; }
    .btn-blue { background:#0284c7; color:#fff; }
    .btn-green { background:#059669; color:#fff; }
    .btn-red { background:#dc2626; color:#fff; }
    .btn-amber { background:#d97706; color:#fff; }
    .btn-ghost { background:#1e293b; color:var(--text); border:1px solid #334155; }
    .terminal { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-family:'JetBrains Mono',monospace; font-size:0.78rem; color:#93c5fd; white-space:pre-wrap; word-break:break-word; max-height:270px; overflow:auto; }
    .headers-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:10px; margin-top:10px; }
    .hdr-card { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; font-size:0.82rem; }
    .hdr-card code { color:var(--blue); font-family:'JetBrains Mono',monospace; font-weight:600; }
    .pill { display:inline-block; padding:3px 9px; border-radius:999px; font-size:0.74rem; font-family:'JetBrains Mono',monospace; background:#1e293b; color:var(--green); margin:2px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <span class="badge">06_security • Section 2 • CORS &amp; Preflight</span>
        <h1>CORS, Origins &amp; Preflight Wire-Trace Studio</h1>
        <p class="subtitle">Compare Origins, switch Express CORS policies live, inspect all 6 CORS headers, and trace <code>OPTIONS</code> preflight step-by-step.</p>
      </div>
      <div class="pill" id="policyBadge">Policy: STRICT_ALLOWLIST</div>
    </header>

    <div class="grid-2">
      <!-- Origin Analyzer -->
      <div class="card">
        <h2><span>🧭</span> 1. Origin Comparator (Protocol + Domain + Port)</h2>
        <p class="hint">Test what counts as Same-Origin vs Cross-Origin.</p>
        <div class="btn-row">
          <button class="btn-ghost" onclick="setUrls('http://localhost:5173/app','http://localhost:${PORT}/api')">Different Port</button>
          <button class="btn-ghost" onclick="setUrls('https://localhost:${PORT}','http://localhost:${PORT}')">Different Protocol</button>
          <button class="btn-ghost" onclick="setUrls('http://127.0.0.1:${PORT}','http://localhost:${PORT}')">127.0.0.1 vs localhost</button>
          <button class="btn-green" onclick="setUrls('http://localhost:${PORT}/a','http://localhost:${PORT}/b')">Same Origin</button>
        </div>
        <label>Frontend URL</label>
        <input id="feUrl" value="http://localhost:5173/dashboard" />
        <label>Backend API URL</label>
        <input id="beUrl" value="http://localhost:${PORT}/api/tasks" />
        <button class="btn-blue" onclick="analyzeOrigin()">Analyze Origin Match</button>
        <div class="terminal" id="originOut" style="margin-top:10px;">// Origin analysis...</div>
      </div>

      <!-- Policy Switcher & Live Express Tests -->
      <div class="card">
        <h2><span>⚙️</span> 2. Server CORS Policy &amp; Live Express Headers</h2>
        <p class="hint">Switch Express middleware behavior or trigger real <code>OPTIONS</code> / <code>DELETE</code> calls.</p>
        <div class="btn-row">
          <button class="btn-green" onclick="setPolicy('STRICT_ALLOWLIST')">Strict Allowlist</button>
          <button class="btn-amber" onclick="setPolicy('WILDCARD_PUBLIC')">Wildcard (*)</button>
          <button class="btn-red" onclick="setPolicy('BROKEN_WILDCARD_CREDS')">Broken: * + Credentials</button>
        </div>
        <div id="originsList" style="margin-bottom:10px;"></div>
        <div style="display:flex; gap:8px; margin-bottom:10px;">
          <input id="newOriginInput" style="margin:0;" placeholder="https://myapp.example.com" />
          <button class="btn-ghost" onclick="addOrigin()">Add Origin</button>
        </div>
        <div class="btn-row">
          <button class="btn-blue" onclick="realPreflight()">Live OPTIONS Preflight</button>
          <button class="btn-blue" onclick="realDelete(true)">Live DELETE + Bearer</button>
          <button class="btn-red" onclick="realDelete(false)">Live DELETE (No Auth → 401)</button>
        </div>
        <div class="terminal" id="liveOut">// Live Express headers &amp; responses appear here...</div>
      </div>
    </div>

    <!-- 4-Step Preflight Wire Trace Simulator -->
    <div class="card">
      <h2><span>✈️</span> 3. 4-Step Preflight Request Simulator (Why Authorization Triggers OPTIONS)</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px;">
        <div>
          <label>Caller Origin</label>
          <select id="simOrigin">
            <option value="http://localhost:5173">http://localhost:5173 (Allowed)</option>
            <option value="http://evil-site.com">http://evil-site.com (Untrusted)</option>
          </select>
        </div>
        <div>
          <label>HTTP Method</label>
          <select id="simMethod">
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE" selected>DELETE</option>
          </select>
        </div>
        <div>
          <label>Content-Type</label>
          <select id="simContentType">
            <option value="application/json" selected>application/json</option>
            <option value="text/plain">text/plain</option>
          </select>
        </div>
        <div>
          <label>Authorization Header?</label>
          <select id="simAuth">
            <option value="true" selected>Yes (Bearer JWT)</option>
            <option value="false">No</option>
          </select>
        </div>
        <div>
          <label>Cookies / Credentials?</label>
          <select id="simCreds">
            <option value="true" selected>credentials: 'include'</option>
            <option value="false">omit</option>
          </select>
        </div>
      </div>
      <button class="btn-blue" onclick="simulatePreflight()">Trace 4-Step Browser + Server Flow</button>
      <div class="terminal" id="traceOut" style="margin-top:10px;">// 4-Step wire trace appears here...</div>
    </div>

    <div class="card">
      <h2><span>📋</span> 4. The 6 Essential CORS Headers (Quick Reference)</h2>
      <div class="headers-grid">
        <div class="hdr-card"><code>Origin</code><br><span style="color:var(--muted);">Browser → Server.</span> Identifies the calling frontend origin.</div>
        <div class="hdr-card"><code>Access-Control-Request-Method</code><br><span style="color:var(--muted);">Browser → Server (OPTIONS).</span> Declares intended verb (e.g., DELETE).</div>
        <div class="hdr-card"><code>Access-Control-Request-Headers</code><br><span style="color:var(--muted);">Browser → Server (OPTIONS).</span> Declares custom headers (e.g., authorization).</div>
        <div class="hdr-card"><code>Access-Control-Allow-Origin</code><br><span style="color:var(--muted);">Server → Browser.</span> Exact allowed origin (never <code>*</code> with credentials!).</div>
        <div class="hdr-card"><code>Access-Control-Allow-Methods</code><br><span style="color:var(--muted);">Server → Browser.</span> Allowed HTTP methods for cross-origin calls.</div>
        <div class="hdr-card"><code>Access-Control-Allow-Headers</code><br><span style="color:var(--muted);">Server → Browser.</span> Allowed headers like <code>Content-Type, Authorization</code>.</div>
      </div>
    </div>
  </div>

  <script>
    function setUrls(fe, be) {
      document.getElementById('feUrl').value = fe;
      document.getElementById('beUrl').value = be;
      analyzeOrigin();
    }

    async function analyzeOrigin() {
      const r = await fetch('/api/cors/analyze-origin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frontendUrl: document.getElementById('feUrl').value,
          backendUrl: document.getElementById('beUrl').value
        })
      });
      document.getElementById('originOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    async function refreshConfig() {
      const r = await fetch('/api/cors/config');
      const data = await r.json();
      document.getElementById('policyBadge').textContent = 'Policy: ' + data.mode;
      const box = document.getElementById('originsList');
      box.innerHTML = '<span style="font-size:0.78rem;color:#94a3b8;">Allowed Origins: </span>';
      data.allowedOrigins.forEach(function (o) {
        const s = document.createElement('span');
        s.className = 'pill';
        s.textContent = o;
        box.appendChild(s);
      });
    }

    async function setPolicy(mode) {
      await fetch('/api/cors/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode })
      });
      await refreshConfig();
      await simulatePreflight();
    }

    async function addOrigin() {
      const addOrigin = document.getElementById('newOriginInput').value.trim();
      if (!addOrigin) return;
      const r = await fetch('/api/cors/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addOrigin })
      });
      document.getElementById('liveOut').textContent = JSON.stringify(await r.json(), null, 2);
      document.getElementById('newOriginInput').value = '';
      await refreshConfig();
    }

    async function realPreflight() {
      const r = await fetch('/api/protected-item/7', {
        method: 'OPTIONS',
        headers: { 'Access-Control-Request-Method': 'DELETE', 'Access-Control-Request-Headers': 'authorization, content-type' }
      });
      const hdrs = {};
      r.headers.forEach(function (v, k) { hdrs[k] = v; });
      document.getElementById('liveOut').textContent = JSON.stringify({ status: r.status, headers: hdrs }, null, 2);
    }

    async function realDelete(withAuth) {
      const headers = { 'Content-Type': 'application/json' };
      if (withAuth) headers['Authorization'] = 'Bearer demo-jwt-token';
      const r = await fetch('/api/protected-item/7', { method: 'DELETE', headers });
      document.getElementById('liveOut').textContent = JSON.stringify({ status: r.status, body: await r.json() }, null, 2);
    }

    async function simulatePreflight() {
      const r = await fetch('/api/cors/simulate-request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: document.getElementById('simOrigin').value,
          method: document.getElementById('simMethod').value,
          contentType: document.getElementById('simContentType').value,
          hasAuthorizationHeader: document.getElementById('simAuth').value === 'true',
          withCredentials: document.getElementById('simCreds').value === 'true'
        })
      });
      document.getElementById('traceOut').textContent = JSON.stringify(await r.json(), null, 2);
    }

    analyzeOrigin();
    refreshConfig();
    simulatePreflight();
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🌐 Section 2 (CORS Studio) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, corsMiddleware, ALLOWED_ORIGINS, corsPolicyState };
