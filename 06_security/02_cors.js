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
//
// Below, we implement that exact CORS middleware directly in Express (no extra
// install needed) so you can inspect every header and preflight step live!
// =============================================================================

const express = require('express');

const app = express();
const PORT = process.env.PORT || 9102;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Explicit Allowlist & Custom Express CORS Middleware
// -----------------------------------------------------------------------------
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:3000',
  `http://localhost:${PORT}`
]);

function corsMiddleware(req, res, next) {
  const requestOrigin = req.headers.origin;

  // Same-origin or non-browser tools (Postman, curl) may have no `Origin` header.
  if (requestOrigin && ALLOWED_ORIGINS.has(requestOrigin)) {
    // Echo the exact trusted origin (NEVER '*' when credentials: true!)
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    // Tell caches/CDNs that the response varies depending on Origin
    res.setHeader('Vary', 'Origin');
  } else if (requestOrigin && !ALLOWED_ORIGINS.has(requestOrigin)) {
    // Do NOT attach Access-Control-Allow-Origin; the browser will block reading!
    if (req.method === 'OPTIONS') {
      return res.status(403).json({
        success: false,
        error: `CORS Preflight Rejected: Origin '${requestOrigin}' is not in ALLOWED_ORIGINS.`
      });
    }
  }

  // Handle Preflight OPTIONS requests
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');
    res.setHeader('Access-Control-Max-Age', '600'); // Cache preflight for 10 minutes
    return res.status(204).end();
  }

  next();
}

app.use(corsMiddleware);

// -----------------------------------------------------------------------------
// 2. API Endpoints to Test CORS & Preflight Headers
// -----------------------------------------------------------------------------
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
      error: 'Missing Authorization: Bearer <token> header (CORS is not auth!).'
    });
  }

  res.json({
    success: true,
    message: `Item ${req.params.id} deleted after passing CORS preflight AND Bearer auth check.`
  });
});

// -----------------------------------------------------------------------------
// 3. Interactive Preflight & Origin Inspector UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Section 2: CORS & Preflight Lab</title>
  <style>
    body { font-family: system-ui, sans-serif; background:#090d16; color:#f3f4f6; padding:28px; max-width:960px; margin:0 auto; line-height:1.6; }
    .card { background:#111827; border:1px solid #1f2937; border-radius:12px; padding:18px; margin-bottom:18px; }
    button { padding:9px 14px; border:none; border-radius:6px; background:#0284c7; color:#fff; font-weight:600; cursor:pointer; margin:4px 6px 8px 0; }
    pre { background:#050811; border:1px solid #1f2937; padding:12px; border-radius:8px; overflow:auto; color:#93c5fd; font-size:0.84rem; }
  </style>
</head>
<body>
  <h1>Section 2: CORS &amp; Preflight Inspector</h1>
  <div class="card">
    <p>Note: Browser <code>fetch()</code> cannot spoof the forbidden <code>Origin</code> header, so this lab tests <code>OPTIONS</code> preflight and <code>DELETE</code> with <code>Authorization</code> directly against Express.</p>
    <button onclick="runPreflight()">Simulate Preflight (OPTIONS /api/protected-item/7)</button>
    <button onclick="runDelete()">Send DELETE with Authorization Header</button>
    <button onclick="runPublic()">Send GET /api/public-data</button>
    <pre id="out">// Click a button above to inspect CORS headers...</pre>
  </div>
  <script>
    async function runPreflight() {
      const r = await fetch('/api/protected-item/7', {
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'DELETE',
          'Access-Control-Request-Headers': 'authorization, content-type'
        }
      });
      const headers = {};
      r.headers.forEach((v, k) => { headers[k] = v; });
      document.getElementById('out').textContent = JSON.stringify({ status: r.status, responseHeaders: headers }, null, 2);
    }
    async function runDelete() {
      const r = await fetch('/api/protected-item/7', {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer demo-jwt-token', 'Content-Type': 'application/json' }
      });
      document.getElementById('out').textContent = JSON.stringify({ status: r.status, body: await r.json() }, null, 2);
    }
    async function runPublic() {
      const r = await fetch('/api/public-data');
      document.getElementById('out').textContent = JSON.stringify({ status: r.status, body: await r.json() }, null, 2);
    }
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🌐 Section 2 (CORS) running at http://localhost:${PORT}\n`);
  });
}

module.exports = { app, corsMiddleware, ALLOWED_ORIGINS };
