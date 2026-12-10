// =============================================================================
// 🟣 LEVEL 4: Async Errors, asyncHandler & 4-Parameter Error Middleware
// =============================================================================
//
// 🧠 THE PROBLEM WITH ASYNC CODE IN EXPRESS:
// -----------------------------------------------------------------------------
// In synchronous Express code:
//   app.get('/sync-fail', (req, res) => {
//     throw new Error('Boom!'); // Express catches this automatically!
//   });
//
// BUT in asynchronous code:
//   app.get('/async-fail', async (req, res) => {
//     const data = await fakeDbQueryThatFails();
//     // ⚠️ IF REJECTED: Express DOES NOT catch it!
//     // 1. The HTTP request hangs until the client times out.
//     // 2. Node.js logs 'UnhandledPromiseRejectionWarning', which can crash your server!
//   });
//
// 🚫 THE NAIVE FIX: Putting try/catch in EVERY route:
//   app.get('/users', async (req, res, next) => {
//     try { ... } catch (err) { next(err); }
//   });
//   // Violates DRY! You will forget it in a critical route sooner or later.
//
// 🛡️ THE CLEAN ARCHITECTURAL FIX: `asyncHandler`
// -----------------------------------------------------------------------------
// A tiny higher-order function that wraps your async handler:
//
//   const asyncHandler = (fn) => (req, res, next) => {
//     fn(req, res, next).catch(next);
//   };
//
// 1. `fn(req, res, next)` runs your async function (which returns a Promise).
// 2. `.catch(next)` catches any thrown error or rejection and calls `next(err)`.
// 3. Passing an argument to `next(err)` signals Express:
//    "HALT all normal routes and jump directly to the 4-parameter error middleware!"
//
// ⚠️ WHY THE 4-PARAMETER ERROR MIDDLEWARE IS SPECIAL:
// -----------------------------------------------------------------------------
// Express uses JavaScript function arity (`fn.length`) to detect error handlers!
//   function errorHandler(err, req, res, next) { ... }
// Notice `err, req, res, next` has exactly 4 arguments!
// If you omit `next` and write `(err, req, res)`, `fn.length` is 3, and Express
// will treat it as a regular middleware and IGNORE IT!
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 4004;

app.use(express.json());

// In-memory log of intercepted errors
const interceptedErrorsLog = [];

// -----------------------------------------------------------------------------
// 1. The asyncHandler Higher-Order Function
// -----------------------------------------------------------------------------
function asyncHandler(fn) {
  return (req, res, next) => {
    // Executes the controller; if Promise rejects, forwards to next(err)
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// -----------------------------------------------------------------------------
// 2. Simulated Async Services
// -----------------------------------------------------------------------------
function fakeAsyncDbLookup(shouldFail = false) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (shouldFail) {
        reject(new Error('💥 PostgreSQL Connection Timed Out (Simulated Database Failure)'));
      } else {
        resolve({ id: 101, name: 'Cloud Infrastructure Report', status: 'Online' });
      }
    }, 400);
  });
}

// -----------------------------------------------------------------------------
// 3. API Routes Testing Different Error Scenarios
// -----------------------------------------------------------------------------

// SCENARIO 1: Success Route
app.get('/api/async/success', asyncHandler(async (req, res) => {
  const result = await fakeAsyncDbLookup(false);
  res.json({ success: true, data: result });
}));

// SCENARIO 2: Handled Async Error (Wrapped in asyncHandler)
app.get('/api/async/handled-error', asyncHandler(async (req, res) => {
  // Database lookup intentionally fails!
  const result = await fakeAsyncDbLookup(true);
  res.json({ success: true, data: result });
}));

// SCENARIO 3: Synchronous Error (Threw error directly)
app.get('/api/async/sync-error', (req, res) => {
  throw new Error('💥 Synchronous Error: Variable `userToken` is undefined!');
});

// -----------------------------------------------------------------------------
// 4. Interactive Visual Frontend
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 4: Async Error Handling & asyncHandler</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #a855f7;
      --primary-hover: #9333ea;
      --emerald: #10b981;
      --rose: #ef4444;
      --amber: #f59e0b;
      --text: #f3f4f6;
      --text-muted: #9ca3af;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 32px 20px;
      line-height: 1.6;
    }
    .container { max-width: 1040px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(168, 85, 247, 0.15);
      color: #c084fc;
      border: 1px solid rgba(168, 85, 247, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #c084fc, #a855f7);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .card h3 { font-size: 1.05rem; margin-bottom: 6px; }
    .card p { font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px; }

    button {
      padding: 10px 14px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
    }
    button.success { background: #059669; color: white; }
    button.danger { background: #b91c1c; color: white; }
    button.warning { background: #d97706; color: white; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 250px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .interview-card {
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 20px;
      margin-top: 24px;
    }
    .interview-card h3 { color: #facc15; font-size: 1.1rem; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
  </style>
</head>
<body>
  <div class="container">
    <span class="badge">Level 4: Async Errors & Handlers</span>
    <h1>Async Error Handling & The 4-Parameter Middleware</h1>
    <p class="lead">See how <code>asyncHandler</code> catches rejected promises and routes them directly to the 4-parameter error handler.</p>

    <!-- Test Grid -->
    <div class="grid">
      <!-- 1. Async Success -->
      <div class="card" style="border-top: 3px solid #10b981;">
        <div>
          <h3 style="color: #34d399;">1. Async Success</h3>
          <p>Database query resolves properly. No error thrown.</p>
        </div>
        <button class="success" onclick="testEndpoint('/api/async/success')">Test Success</button>
      </div>

      <!-- 2. Handled Async Error -->
      <div class="card" style="border-top: 3px solid #ef4444;">
        <div>
          <h3 style="color: #f87171;">2. Async DB Rejection</h3>
          <p>DB query rejects. <code>asyncHandler</code> intercepts and passes to <code>next(err)</code>.</p>
        </div>
        <button class="danger" onclick="testEndpoint('/api/async/handled-error')">Test Async Error</button>
      </div>

      <!-- 3. Sync Error -->
      <div class="card" style="border-top: 3px solid #f59e0b;">
        <div>
          <h3 style="color: #fbbf24;">3. Synchronous Error</h3>
          <p>Throws raw <code>new Error()</code> inside route. Express catches it automatically.</p>
        </div>
        <button class="warning" onclick="testEndpoint('/api/async/sync-error')">Test Sync Error</button>
      </div>

      <!-- 4. 404 Route Not Found -->
      <div class="card" style="border-top: 3px solid #a855f7;">
        <div>
          <h3 style="color: #c084fc;">4. 404 Fallthrough</h3>
          <p>Hits non-existent route; forward to error middleware with 404.</p>
        </div>
        <button class="secondary" onclick="testEndpoint('/api/non-existent-path')">Test 404 Route</button>
      </div>
    </div>

    <!-- Response Console -->
    <h2 style="font-size: 1.15rem; margin-bottom: 8px;">Centralized Error Middleware Interceptor:</h2>
    <div class="terminal-box" id="errorConsole">// Click any test button above to inspect response...</div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: 4-Parameter Error Middleware:</h3>
      <p><strong>Question:</strong> "Why does an Express error-handling middleware require 4 parameters: <code>(err, req, res, next)</code>?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Express uses JavaScript's function arity (<code>fn.length</code>) to identify error-handling middleware. Normal middleware has 3 arguments <code>(req, res, next)</code>, so its length is 3. Error middleware has 4 arguments <code>(err, req, res, next)</code>, giving it a length of 4. When an error is passed into <code>next(err)</code>, Express skips all standard 3-parameter middlewares and only invokes middlewares where <code>fn.length === 4</code>. If you write <code>(err, req, res)</code> and omit <code>next</code>, Express sees 3 parameters and fails to treat it as an error handler."
      </p>
    </div>
  </div>

  <script>
    async function testEndpoint(url) {
      const res = await fetch(url);
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK' : '❌ HTTP ' + res.status;
      document.getElementById('errorConsole').innerText = 
        'RESPONSE STATUS: ' + statusText + '\\n' +
        'URL TESTED:      ' + url + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 5. 404 Unhandled Route Catch-All (Must come AFTER all valid routes!)
// -----------------------------------------------------------------------------
app.use((req, res, next) => {
  const notFoundErr = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  notFoundErr.statusCode = 404;
  next(notFoundErr); // Forward to error middleware!
});

// -----------------------------------------------------------------------------
// 6. Centralized 4-Parameter Error-Handling Middleware (Must come LAST!)
// -----------------------------------------------------------------------------
// ⚠️ MUST HAVE ALL 4 ARGUMENTS: (err, req, res, next)
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const errorRecord = {
    timestamp: new Date().toLocaleTimeString(),
    statusCode,
    message: err.message,
    path: req.originalUrl,
    method: req.method
  };

  interceptedErrorsLog.push(errorRecord);
  console.error(`[CENTRAL ERROR HANDLER] Caught [${statusCode}]: ${err.message}`);

  // Send consistent, clean JSON error payload
  res.status(statusCode).json({
    success: false,
    statusCode,
    error: err.message,
    interceptedBy: '4-Parameter Centralized Error Middleware (err, req, res, next)',
    timestamp: errorRecord.timestamp
  });
});

// -----------------------------------------------------------------------------
// 7. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟣 LEVEL 4: Async Error Handling & asyncHandler Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test async promise rejection handling`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
