// =============================================================================
// 🎯 04. Custom Error Classes — Smart Status Codes & Clean Architecture
// =============================================================================
// 📌 THE PROBLEM:
// In simple error handlers, everything is sent back as HTTP 500 (Server Error).
// But a 404 (Not Found) or 400 (Bad Request) is NOT a server crash — it is an
// EXPECTED operational case caused by client input.
//
// 📌 THE SOLUTION:
// Create an `AppError` class extending JavaScript's built-in `Error`.
// It attaches a custom `statusCode` (e.g. 404, 400, 403, 401) to the error object.
// The centralized error middleware reads `err.statusCode` and sends the exact
// right HTTP status code automatically!
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Define the Custom Error Class (AppError)
// -----------------------------------------------------------------------------
class AppError extends Error {
  /**
   * @param {string} message - Human-readable error description
   * @param {number} statusCode - HTTP status code (e.g. 400, 401, 403, 404)
   */
  constructor(message, statusCode) {
    super(message); // Call parent Error constructor to set this.message

    this.statusCode = statusCode;
    // 4xx errors represent client 'fail', 5xx errors represent server 'error'
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true; // Identifies expected operational errors vs unexpected system bugs

    // Capture clean stack trace omitting constructor frames
    Error.captureStackTrace(this, this.constructor);
  }
}

// Convenience subclasses (optional, highly readable in business logic):
class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request') {
    super(message, 400);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden: Access denied') {
    super(message, 403);
  }
}

// -----------------------------------------------------------------------------
// 2. The asyncHandler Wrapper
// -----------------------------------------------------------------------------
const asyncHandler = (fn) => (req, res, next) => {
  fn(req, res, next).catch(next);
};

// -----------------------------------------------------------------------------
// 3. Mock Database & Service Layer
// -----------------------------------------------------------------------------
const tasksDB = [
  { id: 1, title: 'Learn Custom Errors', priority: 'HIGH' },
  { id: 2, title: 'Master HTTP Status Codes', priority: 'MEDIUM' }
];

const taskService = {
  async getTaskById(id) {
    const numericId = parseInt(id, 10);
    if (isNaN(numericId)) {
      // Throwing 400 Bad Request
      throw new BadRequestError(`Task ID "${id}" is invalid. It must be an integer.`);
    }

    const task = tasksDB.find(t => t.id === numericId);
    if (!task) {
      // Throwing 404 Not Found
      throw new NotFoundError(`Task with ID ${numericId} was not found in the database.`);
    }

    return task;
  },

  async deleteProtectedTask(id, userRole) {
    if (userRole !== 'ADMIN') {
      // Throwing 403 Forbidden
      throw new ForbiddenError('Only users with ADMIN role can delete protected tasks.');
    }
    return { success: true, message: `Task ${id} deleted.` };
  }
};

// -----------------------------------------------------------------------------
// 4. Define Routes using Custom Errors
// -----------------------------------------------------------------------------

// Route 1: Normal Success (HTTP 200)
app.get('/api/tasks/:id', asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.params.id);
  res.json({
    status: 'success',
    data: task
  });
}));

// Route 2: Delete Protected Task (Demonstrates 403 Forbidden)
app.delete('/api/tasks/:id', asyncHandler(async (req, res) => {
  const role = req.headers['x-user-role'] || 'GUEST';
  const result = await taskService.deleteProtectedTask(req.params.id, role);
  res.json(result);
}));

// Route 3: Unexpected Programmer Bug (Demonstrates fallback to 500)
app.get('/api/bug', asyncHandler(async (req, res) => {
  // Simulating an unhandled syntax/code crash (e.g. undefined variable access)
  // This does NOT have a custom statusCode, so errorHandler will default to 500!
  throw new Error('💥 Unexpected internal crash (e.g. database server unreachable)');
}));

// Route 4: Interactive Visual Dashboard
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Custom Error Classes Tester</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; }
    body { background: #0f172a; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 30px; width: 100%; max-width: 620px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    h2 { color: #38bdf8; font-size: 22px; margin-bottom: 8px; }
    p.sub { color: #94a3b8; font-size: 14px; margin-bottom: 20px; line-height: 1.5; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px; }
    button { padding: 12px; font-size: 13px; font-weight: 600; border-radius: 6px; border: none; cursor: pointer; transition: transform 0.1s, filter 0.2s; text-align: left; }
    button:active { transform: scale(0.98); }
    button:hover { filter: brightness(1.15); }
    .btn-200 { background: #10b981; color: white; }
    .btn-404 { background: #f59e0b; color: white; }
    .btn-400 { background: #f97316; color: white; }
    .btn-403 { background: #8b5cf6; color: white; }
    .btn-500 { background: #ef4444; color: white; grid-column: span 2; }
    .result { display: none; padding: 16px; border-radius: 8px; margin-top: 10px; }
    .badge { font-weight: 700; font-size: 14px; margin-bottom: 8px; }
    pre { background: #0b1120; padding: 12px; border-radius: 6px; font-size: 12px; overflow-x: auto; color: #e2e8f0; }
  </style>
</head>
<body>
  <div class="card">
    <h2>🎯 Custom Error Classes Tester</h2>
    <p class="sub">Notice how the server returns the EXACT appropriate HTTP status code (404, 400, 403, 500) instead of blindly returning 500 for everything!</p>

    <div class="grid">
      <button class="btn-200" onclick="test('/api/tasks/1')">✅ 1. Success (200 OK)</button>
      <button class="btn-404" onclick="test('/api/tasks/999')">🔍 2. Not Found (404)</button>
      <button class="btn-400" onclick="test('/api/tasks/invalid-id')">⚠️ 3. Bad Request (400)</button>
      <button class="btn-403" onclick="test('/api/tasks/1', 'DELETE')">🚫 4. Forbidden (403)</button>
      <button class="btn-500" onclick="test('/api/bug')">💥 5. Unexpected Crash (500 Fallback)</button>
    </div>

    <div id="resultBox" class="result">
      <div id="statusBadge" class="badge"></div>
      <pre id="jsonOutput"></pre>
    </div>
  </div>

  <script>
    async function test(url, method = 'GET') {
      const box = document.getElementById('resultBox');
      const badge = document.getElementById('statusBadge');
      const output = document.getElementById('jsonOutput');

      box.style.display = 'block';
      badge.innerText = 'Requesting ' + method + ' ' + url + '...';
      output.innerText = '';

      try {
        const res = await fetch(url, { method });
        const data = await res.json();
        
        output.innerText = JSON.stringify(data, null, 2);
        badge.innerText = 'Status: ' + res.status + ' ' + res.statusText;

        if (res.status === 200) {
          box.style.background = 'rgba(16, 185, 129, 0.15)';
          box.style.border = '1px solid #10b981';
          badge.style.color = '#34d399';
        } else if (res.status === 404) {
          box.style.background = 'rgba(245, 158, 11, 0.15)';
          box.style.border = '1px solid #f59e0b';
          badge.style.color = '#fbbf24';
        } else if (res.status === 400 || res.status === 403) {
          box.style.background = 'rgba(139, 92, 246, 0.15)';
          box.style.border = '1px solid #8b5cf6';
          badge.style.color = '#c084fc';
        } else {
          box.style.background = 'rgba(239, 68, 68, 0.15)';
          box.style.border = '1px solid #ef4444';
          badge.style.color = '#f87171';
        }
      } catch (err) {
        badge.innerText = 'Network error: ' + err.message;
      }
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 5. Smart Centralized Error-Handling Middleware
// -----------------------------------------------------------------------------
// This middleware inspects `err.statusCode`:
// • If an AppError was thrown: Uses the specific statusCode provided (404, 400, 403).
// • If a normal/unexpected Error occurred: Defaults safely to 500 Internal Server Error.
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const status = err.status || 'error';

  console.error(`❌ [${statusCode} ${status.toUpperCase()}]:`, err.message);

  res.status(statusCode).json({
    status,
    statusCode,
    message: err.message || 'Something went wrong',
    isOperational: err.isOperational || false,
    timestamp: new Date().toISOString(),
  });
}

// -----------------------------------------------------------------------------
// 6. Handle 404 for Unmatched Routes & Register Error Middleware Last
// -----------------------------------------------------------------------------
app.use((req, res, next) => {
  next(new NotFoundError(`Cannot find route ${req.method} ${req.originalUrl} on this server!`));
});

app.use(errorHandler);

// -----------------------------------------------------------------------------
// 7. Start Server
// -----------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Custom Error Server running on http://localhost:${PORT}`);
  console.log(`👉 Open http://localhost:${PORT} in your browser to test!`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 23: class AppError extends Error { ... }
 * -----------------------------------------------------------------------------
 * • What it does: Creates a custom class that inherits from JavaScript's built-in Error.
 * • Why: Standard errors (new Error('message')) only have 'message' and 'stack'.
 *   They do NOT have an HTTP status code (e.g. 404, 400). Extending Error lets us
 *   attach 'statusCode', 'status', and 'isOperational' flags.
 *
 * LINE 30: super(message);
 * -----------------------------------------------------------------------------
 * • Calls the built-in Error parent constructor to properly initialize 'this.message'
 *   and keep the standard error prototype chain intact.
 *
 * LINE 32: this.statusCode = statusCode;
 * -----------------------------------------------------------------------------
 * • Stores the exact HTTP response code (e.g. 404 for Not Found, 400 for Bad Request).
 *
 * LINE 34: this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
 * -----------------------------------------------------------------------------
 * • Categorization rule:
 *     - If status code starts with '4' (e.g. 400, 404): status is 'fail' (client mistake).
 *     - If status code starts with '5' (e.g. 500): status is 'error' (server failure).
 *
 * LINE 35: this.isOperational = true;
 * -----------------------------------------------------------------------------
 * • Operational vs Programmer Errors:
 *     - Operational errors: Known, expected errors (user entered wrong password, item not found).
 *     - Programmer bugs: Syntax errors, undefined variables, database connection lost.
 *   This boolean flag tells error-logging monitoring systems (like Sentry or Datadog)
 *   whether the server crashed due to a bug or just an expected client rejection.
 *
 * LINE 38: Error.captureStackTrace(this, this.constructor);
 * -----------------------------------------------------------------------------
 * • Excludes the AppError constructor call from the stack trace so it points directly
 *   to the line of code where the error was thrown.
 *
 * LINES 43-59: class NotFoundError / BadRequestError / ForbiddenError
 * -----------------------------------------------------------------------------
 * • Domain-specific subclasses that make service code ultra-readable:
 *   Instead of writing: throw new AppError('Task not found', 404);
 *   You can write:     throw new NotFoundError('Task not found');
 *
 * LINES 64-66: const asyncHandler = (fn) => (req, res, next) => { ... };
 * -----------------------------------------------------------------------------
 * • Automatically catches any thrown AppError or Promise rejection and forwards it
 *   via next(err) straight to the error-handling middleware.
 *
 * LINES 76-102: The Service Layer (taskService)
 * -----------------------------------------------------------------------------
 * • Notice where errors are thrown!
 *   Services DO NOT know about Express 'res.status(404)'.
 *   Services simply THROW meaningful error objects:
 *     - isNaN(numericId) -> throw new BadRequestError(...)
 *     - !task            -> throw new NotFoundError(...)
 *     - role !== 'ADMIN' -> throw new ForbiddenError(...)
 * • This completely separates your business logic from Express HTTP transport!
 *
 * LINES 108-130: Controller Routes
 * -----------------------------------------------------------------------------
 * • Routes stay extremely lean and clean. They call service methods without
 *   repetitive if/else status code logic.
 *
 * LINES 218-232: function errorHandler(err, req, res, next) { ... }
 * -----------------------------------------------------------------------------
 * • The Smart Error Decider:
 *     const statusCode = err.statusCode || 500;
 * • If an AppError was thrown: uses err.statusCode (404, 400, 403).
 * • If an unhandled bug was thrown (like in /api/bug): defaults to 500!
 * • Responds with a consistent, informative JSON response.
 *
 * LINES 237-239: Catch-All 404 Route
 * -----------------------------------------------------------------------------
 * • Placed right before errorHandler to catch any request matching an unknown URL
 *   and forward a NotFoundError(404).
 * =============================================================================
 */
