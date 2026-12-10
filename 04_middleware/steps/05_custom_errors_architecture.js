// =============================================================================
// 🔴 LEVEL 5: Custom Error Classes & Production Error Architecture
// =============================================================================
//
// 🧠 THE PROBLEM WITH RETURNING HTTP 500 FOR EVERYTHING:
// -----------------------------------------------------------------------------
// A client typing an invalid password or requesting a user ID that doesn't exist
// is NOT a server crash! It is an EXPECTED, operational error.
// If your server returns 500 for everything:
//   1. Frontend developers cannot tell if their form was bad or if the server crashed.
//   2. Monitoring tools (DataDog, Sentry) alert on-call engineers for simple typos.
//
// 🛡️ THE SOLUTION: CUSTOM `AppError` CLASS
// -----------------------------------------------------------------------------
// We create an `AppError` class extending JavaScript's built-in `Error`:
//   - `statusCode`: HTTP code (400, 401, 403, 404, 409, 500).
//   - `status`: 'fail' for 4xx errors, 'error' for 5xx errors.
//   - `isOperational: true`: Distinguishes expected errors from unknown bugs!
//
// ⚖️ OPERATIONAL ERRORS vs PROGRAMMER ERRORS:
// -----------------------------------------------------------------------------
// | Type               | Definition                                  | Action Taken                |
// |--------------------|---------------------------------------------|-----------------------------|
// | Operational Errors | Known, expected failures (404, invalid input)| Send friendly message to user|
// | Programmer Errors  | Unknown system bugs (SyntaxError, undefined)| Log stack, hide details     |
//
// 🔒 DEVELOPMENT vs PRODUCTION ERROR RESPONSES:
// - DEVELOPMENT: Send full stack trace so developers can debug instantly.
// - PRODUCTION: Never leak stack traces! Return clean, secure generic messages.
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 4005;

app.use(express.json());

// Toggle simulated environment for the interactive UI
let SIMULATED_ENV = 'development'; // 'development' or 'production'

// -----------------------------------------------------------------------------
// 1. Custom AppError Base Class & Domain Subclasses
// -----------------------------------------------------------------------------
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true; // Marks trusted operational errors

    Error.captureStackTrace(this, this.constructor);
  }
}

// Convenient Domain Subclasses
class BadRequestError extends AppError {
  constructor(message = 'Bad Request') { super(message, 400); }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized: Access token missing or invalid') { super(message, 401); }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden: You lack necessary permissions') { super(message, 403); }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') { super(message, 404); }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict: Resource already exists') { super(message, 409); }
}

// -----------------------------------------------------------------------------
// 2. API Routes Triggering Different Error Classes
// -----------------------------------------------------------------------------

// 400 Bad Request
app.get('/api/trigger/400', (req, res, next) => {
  next(new BadRequestError('Username must not contain special symbols!'));
});

// 401 Unauthorized
app.get('/api/trigger/401', (req, res, next) => {
  next(new UnauthorizedError('Session expired. Please log in again.'));
});

// 403 Forbidden
app.get('/api/trigger/403', (req, res, next) => {
  next(new ForbiddenError('Only SuperAdmins can delete user accounts.'));
});

// 404 Not Found
app.get('/api/trigger/404', (req, res, next) => {
  next(new NotFoundError('User with ID 98234 was not found in database.'));
});

// 409 Conflict
app.get('/api/trigger/409', (req, res, next) => {
  next(new ConflictError('An account with email shiva@example.com already exists!'));
});

// 500 Uncaught Programmer Bug (NOT an AppError)
app.get('/api/trigger/500', (req, res, next) => {
  // Simulating an unexpected JavaScript crash (TypeError: Cannot read properties of undefined)
  const nonExistentObject = undefined;
  nonExistentObject.someFunction(); // Throws raw TypeError!
});

// Environment Switcher API for the UI
app.post('/api/env/switch', (req, res) => {
  SIMULATED_ENV = req.body.env === 'production' ? 'production' : 'development';
  res.json({ success: true, currentEnv: SIMULATED_ENV });
});

app.get('/api/env/current', (req, res) => {
  res.json({ currentEnv: SIMULATED_ENV });
});

// -----------------------------------------------------------------------------
// 3. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 5: Custom Errors & Architecture</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #06b6d4;
      --primary-hover: #0891b2;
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
    .container { max-width: 1060px; margin: 0 auto; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 9999px;
      background: rgba(6, 182, 212, 0.15);
      color: #22d3ee;
      border: 1px solid rgba(6, 182, 212, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #22d3ee, #3b82f6);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .env-banner {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 24px;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .btn-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
    }
    .btn-card:hover { border-color: var(--primary); transform: translateY(-2px); }
    .btn-card strong { display: block; font-size: 0.95rem; margin-bottom: 4px; }
    .btn-card span { font-size: 0.75rem; color: var(--text-muted); }

    button {
      padding: 8px 14px;
      border-radius: 6px;
      border: none;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
    }
    button.primary { background: var(--primary); color: #000; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 280px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
      margin-bottom: 24px;
    }

    .interview-card {
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 20px;
    }
    .interview-card h3 { color: #facc15; font-size: 1.1rem; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
  </style>
</head>
<body>
  <div class="container">
    <span class="badge">Level 5: Clean Architecture</span>
    <h1>Custom Error Classes & Production Handling</h1>
    <p class="lead">Distinguish Operational vs Programmer errors and see how Development (stack trace) differs from Production responses.</p>

    <!-- Top Environment Switcher -->
    <div class="env-banner">
      <div>
        <span style="color: var(--text-muted); font-size: 0.85rem;">CURRENT SIMULATED ENVIRONMENT: </span>
        <strong id="envLabel" style="color: #38bdf8; font-size: 1rem;">DEVELOPMENT</strong>
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="secondary" onclick="setEnv('development')">🛠️ Switch to Development</button>
        <button class="secondary" style="background: #059669; color: white;" onclick="setEnv('production')">🚀 Switch to Production</button>
      </div>
    </div>

    <!-- Error Trigger Buttons Grid -->
    <h2 style="font-size: 1.15rem; margin-bottom: 12px;">Trigger Domain Error Classes:</h2>
    <div class="grid">
      <div class="btn-card" onclick="triggerError('/api/trigger/400')">
        <strong style="color: #fbbf24;">400 Bad Request</strong>
        <span>BadRequestError</span>
      </div>
      <div class="btn-card" onclick="triggerError('/api/trigger/401')">
        <strong style="color: #f87171;">401 Unauthorized</strong>
        <span>UnauthorizedError</span>
      </div>
      <div class="btn-card" onclick="triggerError('/api/trigger/403')">
        <strong style="color: #f472b6;">403 Forbidden</strong>
        <span>ForbiddenError</span>
      </div>
      <div class="btn-card" onclick="triggerError('/api/trigger/404')">
        <strong style="color: #38bdf8;">404 Not Found</strong>
        <span>NotFoundError</span>
      </div>
      <div class="btn-card" onclick="triggerError('/api/trigger/409')">
        <strong style="color: #c084fc;">409 Conflict</strong>
        <span>ConflictError</span>
      </div>
      <div class="btn-card" style="border-color: #ef444455;" onclick="triggerError('/api/trigger/500')">
        <strong style="color: #ef4444;">500 Bug Crash</strong>
        <span>TypeError (Bug)</span>
      </div>
    </div>

    <!-- Response Terminal -->
    <h2 style="font-size: 1.15rem; margin-bottom: 8px;">Centralized Error Response Output:</h2>
    <div class="terminal-box" id="errorTerminal">// Click any error class above to trigger response...</div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Operational vs Programmer Errors:</h3>
      <p><strong>Question:</strong> "What is the difference between an Operational Error and a Programmer Error in Node.js?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "An <strong>Operational Error</strong> is a known, expected runtime situation that is a natural part of a system's operation (e.g., 404 resource not found, invalid user input, failed login, network timeout). We handle these using custom <code>AppError</code> classes with appropriate HTTP status codes. A <strong>Programmer Error</strong> is an unexpected bug in the code itself (e.g., calling a method on <code>undefined</code>, a syntax error, or passing invalid arguments). In production, operational errors send informative error messages to the client, whereas programmer errors return a generic 500 status code while logging the stack trace internally to avoid leaking sensitive server details."
      </p>
    </div>
  </div>

  <script>
    async function triggerError(url) {
      const res = await fetch(url);
      const data = await res.json();
      const statusText = res.status < 500 ? '⚠️ ' + res.status : '💥 ' + res.status;
      document.getElementById('errorTerminal').innerText = 
        'HTTP STATUS: ' + statusText + '\\n' +
        'URL TRIGGERED: ' + url + '\\n\\n' +
        JSON.stringify(data, null, 2);
    }

    async function setEnv(env) {
      const res = await fetch('/api/env/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env })
      });
      const data = await res.json();
      document.getElementById('envLabel').innerText = data.currentEnv.toUpperCase();
      document.getElementById('envLabel').style.color = data.currentEnv === 'production' ? '#34d399' : '#38bdf8';
      document.getElementById('errorTerminal').innerText = '// Switched environment to: ' + data.currentEnv.toUpperCase() + '\\nClick an error above to test how the response payload changes!';
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 4. Centralized Error Handler (Development vs Production Formatting)
// -----------------------------------------------------------------------------
// ⚠️ Placed AFTER all routes so all next(err) calls flow here!
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const status = err.status || 'error';
  const isOperational = err.isOperational || false;

  console.error(`\n[ERROR HANDLER] [${status.toUpperCase()}] Status: ${statusCode} | Operational: ${isOperational}`);
  console.error(err.message);

  // 1. DEVELOPMENT RESPONSE (Verbose with complete stack trace)
  if (SIMULATED_ENV === 'development') {
    return res.status(statusCode).json({
      environment: 'DEVELOPMENT',
      success: false,
      status,
      statusCode,
      message: err.message,
      isOperational,
      stack: err.stack ? err.stack.split('\n') : undefined
    });
  }

  // 2. PRODUCTION RESPONSE (Sanitized and secure)
  if (isOperational) {
    // Trusted operational error: safe to send descriptive message to client
    return res.status(statusCode).json({
      environment: 'PRODUCTION',
      success: false,
      status,
      statusCode,
      message: err.message
    });
  }

  // Unknown programmer bug: HIDE technical details to prevent security leaks!
  return res.status(500).json({
    environment: 'PRODUCTION',
    success: false,
    status: 'error',
    statusCode: 500,
    message: 'Something went wrong on our end. Please try again later.'
  });
});

// -----------------------------------------------------------------------------
// 5. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🔴 LEVEL 5: Custom Errors & Architecture Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test AppError classes & Dev vs Prod modes`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
