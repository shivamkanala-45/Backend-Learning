// =============================================================================
// ⚠️ 03. Async Errors in Express — The Real Problem & The Clean Solution
// =============================================================================
// 📌 THE REAL PROBLEM:
// Regular try/catch catches synchronous errors. But in Express (versions < 5),
// if a Promise rejects inside an ASYNC route handler and you didn't wrap it in try/catch,
// Express DOES NOT automatically catch it!
//
// Consequences:
// 1. The HTTP request hangs forever until the browser times out.
// 2. An 'UnhandledPromiseRejection' event occurs, which can crash the entire Node.js process!
//
// 📌 THE NAIVE FIX:
// Writing try/catch inside EVERY single controller function.
// -> Leads to massive code duplication and is very easy to forget.
//
// 📌 THE CLEAN FIX:
// 1. A small higher-order function: asyncHandler(fn)
// 2. Wrap async controller functions with asyncHandler.
// 3. A 4-parameter centralized error-handling middleware: errorHandler(err, req, res, next)
// 4. Register errorHandler LAST (after all routes).
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// -----------------------------------------------------------------------------
// STEP 1: The asyncHandler Higher-Order Function
// -----------------------------------------------------------------------------
// • What it is: A function that takes your async controller (fn) and returns
//   a standard Express middleware (req, res, next).
// • How it works:
//     1. fn(req, res, next) executes your async controller (which returns a Promise).
//     2. .catch(next) catches any error thrown or Promise rejected inside fn.
//     3. It calls next(err). Passing an argument into next() tells Express:
//        "Skip all normal routes and jump straight to the 4-parameter error middleware!"
function asyncHandler(fn) {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

// -----------------------------------------------------------------------------
// STEP 2: Define Routes & Async Controllers using asyncHandler
// -----------------------------------------------------------------------------

// Simulated asynchronous database helper function
function fakeDatabaseQuery(shouldFail = false) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (shouldFail) {
        reject(new Error('💥 Database connection failed! (Simulated rejection)'));
      } else {
        resolve([
          { id: 1, task: 'Master Express Middleware', status: 'Completed' },
          { id: 2, task: 'Understand Async Error Handling', status: 'In Progress' }
        ]);
      }
    }, 300); // 300ms simulated network delay
  });
}

// Route A: Normal Async Operation (Success)
// Wrapped with asyncHandler -> No try/catch needed!
app.get(
  '/api/tasks',
  asyncHandler(async (req, res) => {
    const tasks = await fakeDatabaseQuery(false);
    res.json({
      success: true,
      data: tasks
    });
  })
);

// Route B: Async Operation that Fails (Simulated Database Crash)
// Notice: There is NO try/catch here!
// asyncHandler catches the rejection and forwards it to errorHandler automatically!
app.get(
  '/api/crash',
  asyncHandler(async (req, res) => {
    // This will reject the promise:
    const tasks = await fakeDatabaseQuery(true);
    res.json({ success: true, data: tasks });
  })
);

// Route C: Interactive Visual Tester (HTML Dashboard)
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Express Async Error Handling Tester</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; }
    body { background: #0f172a; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 30px; width: 100%; max-width: 580px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    h2 { color: #38bdf8; font-size: 22px; margin-bottom: 8px; }
    p.sub { color: #94a3b8; font-size: 14px; margin-bottom: 24px; line-height: 1.5; }
    .btn-group { display: flex; gap: 12px; margin-bottom: 24px; }
    button { flex: 1; padding: 12px; font-size: 14px; font-weight: 600; border-radius: 8px; border: none; cursor: pointer; transition: transform 0.1s, opacity 0.2s; }
    button:active { transform: scale(0.98); }
    .btn-success { background: #10b981; color: white; }
    .btn-error { background: #ef4444; color: white; }
    .result { display: none; padding: 16px; border-radius: 8px; margin-top: 16px; }
    .result.success { background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; }
    .result.error { background: rgba(239, 68, 68, 0.15); border: 1px solid #ef4444; }
    .status-badge { font-weight: 700; font-size: 14px; margin-bottom: 8px; }
    .result.success .status-badge { color: #34d399; }
    .result.error .status-badge { color: #f87171; }
    pre { background: #0b1120; padding: 12px; border-radius: 6px; font-size: 12px; overflow-x: auto; color: #e2e8f0; }
  </style>
</head>
<body>
  <div class="card">
    <h2>⚡ Async Error Handling Demo</h2>
    <p class="sub">Test how <code>asyncHandler</code> catches unhandled Promise rejections and safely sends them to centralized error middleware without crashing the server or hanging the request.</p>

    <div class="btn-group">
      <button class="btn-success" onclick="testEndpoint('/api/tasks')">✅ Test Success Route</button>
      <button class="btn-error" onclick="testEndpoint('/api/crash')">💥 Trigger Async Error</button>
    </div>

    <div id="resultBox" class="result">
      <div id="statusBadge" class="status-badge"></div>
      <pre id="jsonOutput"></pre>
    </div>
  </div>

  <script>
    async function testEndpoint(endpoint) {
      const box = document.getElementById('resultBox');
      const badge = document.getElementById('statusBadge');
      const output = document.getElementById('jsonOutput');

      box.style.display = 'block';
      badge.innerText = '⏳ Requesting ' + endpoint + '...';
      badge.style.color = '#94a3b8';
      output.innerText = '';

      try {
        const res = await fetch(endpoint);
        const data = await res.json();
        
        output.innerText = JSON.stringify(data, null, 2);

        if (res.ok) {
          box.className = 'result success';
          badge.innerText = '🎉 ' + res.status + ' OK - Response received successfully!';
        } else {
          box.className = 'result error';
          badge.innerText = '🛡️ ' + res.status + ' Internal Server Error - Caught by Centralized Error Middleware!';
        }
      } catch (err) {
        box.className = 'result error';
        badge.innerText = 'Network error: ' + err.message;
      }
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// STEP 3: Centralized Error-Handling Middleware
// -----------------------------------------------------------------------------
// ⚠️ Why this middleware looks different:
// It takes FOUR arguments: (err, req, res, next).
// Express checks function.length === 4 behind the scenes. This exact signature
// is how Express distinguishes error middleware from standard 3-parameter middleware!
function errorHandler(err, req, res, next) {
  console.error('❌ [Centralized Error Handler caught]:', err.message);

  // Send a clean, standardized JSON response back to the client
  res.status(500).json({
    success: false,
    error: 'Internal Server Error',
    message: err.message || 'Something went wrong',
    timestamp: new Date().toISOString()
  });
}

// -----------------------------------------------------------------------------
// STEP 4: Register Error Middleware LAST
// -----------------------------------------------------------------------------
// ⚠️ CRITICAL: Must be registered AFTER all app.use() routes.
// Error middleware only intercepts errors from handlers registered BEFORE it!
app.use(errorHandler);

// -----------------------------------------------------------------------------
// Start Server
// -----------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Async Error Handling Server running on http://localhost:${PORT}`);
  console.log(`💡 Open http://localhost:${PORT} in your browser to test!`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 25-27: Express setup & JSON middleware
 * -----------------------------------------------------------------------------
 * • express(): Creates the core Express application instance.
 * • app.use(express.json()): Parses incoming JSON request payloads.
 *
 * LINES 39-43: function asyncHandler(fn) { ... }
 * -----------------------------------------------------------------------------
 * • What it is: A Higher-Order Function (a function that takes another function as input
 *   and returns a brand-new function).
 * • fn: The async controller function you pass into it (e.g. async (req, res) => { ... }).
 * • return (req, res, next) => { ... }:
 *   Express expects every middleware or route handler to have the signature (req, res, next).
 * • fn(req, res, next): Calls your async controller. Because the controller is marked 'async',
 *   JavaScript automatically makes it return a Promise.
 * • .catch(next):
 *   This is the magic! If the Promise resolves successfully, nothing happens here.
 *   BUT if an error is thrown or a Promise rejects anywhere inside fn (e.g. await db.query fails),
 *   .catch() catches it and passes the error to next(err).
 * • Why next(err) is special in Express:
 *   When you pass an argument to next(), Express immediately cancels all remaining normal
 *   routes/middleware in the chain and jumps directly to the 4-parameter error handler!
 *
 * LINES 48-60: function fakeDatabaseQuery(shouldFail) { ... }
 * -----------------------------------------------------------------------------
 * • Helper function returning a Promise to simulate real-world asynchronous database I/O.
 * • If shouldFail is true, it rejects after 300ms, simulating a database connection crash.
 *
 * LINES 64-75: app.get('/api/tasks', asyncHandler(async (req, res) => { ... }))
 * -----------------------------------------------------------------------------
 * • Shows the happy path. The controller executes, awaits data, and returns HTTP 200 JSON.
 * • Notice how clean the controller is without any try/catch boilerplate!
 *
 * LINES 79-88: app.get('/api/crash', asyncHandler(async (req, res) => { ... }))
 * -----------------------------------------------------------------------------
 * • Demonstrates the error path.
 * • 'await fakeDatabaseQuery(true)' rejects with an Error.
 * • Because there is NO try/catch here, the rejection bubbles out of the async function.
 * • asyncHandler's .catch(next) intercepts it and hands it to Express via next(err).
 * • The request DOES NOT hang, and the server DOES NOT crash!
 *
 * LINES 91-177: app.get('/', ...)
 * -----------------------------------------------------------------------------
 * • Serves a visual testing dashboard with two buttons:
 *   1. "Test Success Route" -> calls /api/tasks (returns 200).
 *   2. "Trigger Async Error" -> calls /api/crash (returns 500 cleanly).
 *
 * LINES 185-195: function errorHandler(err, req, res, next) { ... }
 * -----------------------------------------------------------------------------
 * • The Centralized Error Handler:
 * • The 4 Parameters: (err, req, res, next).
 *   Express internally inspects 'fn.length'. If fn.length === 4, Express treats it as
 *   an error handler. If you omit 'next', fn.length === 3 and Express will NOT use it!
 * • res.status(500).json(...): Returns a unified, professional error format to the client.
 *
 * LINE 201: app.use(errorHandler);
 * -----------------------------------------------------------------------------
 * • Registration Order is Critical!
 *   Error-handling middleware MUST be registered AFTER all other routes and middleware.
 *   Express processes middleware top-to-bottom. If you put app.use(errorHandler) at the top,
 *   it will never receive errors thrown by the routes below it.
 *
 * LINES 206-210: app.listen(PORT, ...)
 * -----------------------------------------------------------------------------
 * • Starts the server on port 3000.
 *
 * =============================================================================
 * 🔄 COMPLETE EXECUTION LIFECYCLE FLOW
 * =============================================================================
 *
 *   [Client Request: GET /api/crash]
 *                  │
 *                  ▼
 *   1. Hits asyncHandler wrapper:
 *      fn(req, res, next) executes async controller.
 *                  │
 *                  ▼
 *   2. Inside controller:
 *      await fakeDatabaseQuery(true) throws/rejects Error!
 *                  │
 *                  ▼
 *   3. Promise rejects:
 *      asyncHandler's .catch(next) catches rejection and calls next(err).
 *                  │
 *                  ▼
 *   4. Express jumps:
 *      Skips all remaining normal middleware and routes.
 *                  │
 *                  ▼
 *   5. Enters errorHandler(err, req, res, next):
 *      Logs error to console and responds with HTTP 500 JSON.
 *                  │
 *                  ▼
 *   [Client receives clean 500 JSON - Zero server crash, Zero hanging request!]
 * =============================================================================
 */
