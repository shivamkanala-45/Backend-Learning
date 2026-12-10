// =============================================================================
// 🛡️ 02. Input Validation Middleware Using Library (express-validator)
// =============================================================================
// Why use a validation library instead of manual if/else checks?
// 1. Cleaner Code: No messy 50-line if/else blocks inside route handlers.
// 2. Powerful Sanitization: Trimming spaces, normalizing emails, casting types.
// 3. Built-in Security: Validating emails, strong passwords, UUIDs, numbers, etc.
// 4. Reusable Middleware: Define rules once, run before any controller!
// =============================================================================

const express = require('express');
const { body, validationResult } = require('express-validator');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable JSON body parsing
app.use(express.json());

// -----------------------------------------------------------------------------
// 1. Reusable Validation Error Handling Middleware
// -----------------------------------------------------------------------------
// This middleware checks if express-validator found any errors.
// If yes -> stops the request and returns 400 Bad Request with all errors.
// If no  -> calls next() to let the route handler run!
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed!',
      errors: errors.array().map((err) => ({
        field: err.path,
        message: err.msg,
      })),
    });
  }

  next();
};

// -----------------------------------------------------------------------------
// 2. Define Validation Rules using the Library
// -----------------------------------------------------------------------------
const registerValidationRules = [
  // Validate 'name': Must be string, trimmed, min 3 characters
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 3 }).withMessage('Name must be at least 3 characters long'),

  // Validate 'email': Must be a valid email format and normalized
  body('email')
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),

  // Validate 'age': Optional, but if provided must be an integer between 18 and 100
  body('age')
    .optional()
    .isInt({ min: 18, max: 100 }).withMessage('Age must be a number between 18 and 100'),

  // Validate 'password': Must be at least 6 characters
  body('password')
    .isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
];

// -----------------------------------------------------------------------------
// 3. Route using the Validation Middleware
// -----------------------------------------------------------------------------
// Request Flow:
// [Client Request] ──► [registerValidationRules] ──► [validate] ──► [Route Handler]
app.post('/api/register', registerValidationRules, validate, (req, res) => {
  // If we reached here, req.body is 100% clean and validated!
  const { name, email, age } = req.body;

  res.status(201).json({
    success: true,
    message: 'User registered successfully with validated data! 🎉',
    user: { name, email, age: age || null },
  });
});

// Interactive Frontend for testing POST /api/register in browser
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>express-validator Interactive Tester</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; }
    body { background: #0f172a; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 30px; width: 100%; max-width: 520px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5); }
    h2 { color: #38bdf8; font-size: 22px; margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
    p.subtitle { color: #94a3b8; font-size: 14px; margin-bottom: 20px; }
    .quick-actions { display: flex; gap: 10px; margin-bottom: 20px; }
    .quick-btn { flex: 1; padding: 8px 12px; font-size: 13px; font-weight: 500; border-radius: 6px; cursor: pointer; border: 1px solid #475569; background: #334155; color: #f1f5f9; transition: all 0.2s; }
    .quick-btn:hover { background: #475569; }
    .form-group { margin-bottom: 16px; }
    label { display: block; font-size: 13px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px; }
    input { width: 100%; padding: 10px 14px; background: #0f172a; border: 1px solid #334155; border-radius: 6px; color: #fff; font-size: 14px; outline: none; transition: border-color 0.2s; }
    input:focus { border-color: #38bdf8; }
    .submit-btn { width: 100%; padding: 12px; font-size: 15px; font-weight: 600; border: none; border-radius: 6px; cursor: pointer; background: #2563eb; color: #fff; transition: background 0.2s; margin-top: 8px; }
    .submit-btn:hover { background: #1d4ed8; }
    .result-box { margin-top: 24px; padding: 16px; border-radius: 8px; display: none; }
    .result-box.success { background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; }
    .result-box.error { background: rgba(239, 68, 68, 0.15); border: 1px solid #ef4444; }
    .result-title { font-weight: 700; font-size: 14px; margin-bottom: 8px; }
    .result-box.success .result-title { color: #34d399; }
    .result-box.error .result-title { color: #f87171; }
    .error-list { margin-left: 18px; color: #fca5a5; font-size: 13px; line-height: 1.5; }
    pre { background: #0b1120; padding: 10px; border-radius: 6px; font-size: 12px; color: #e2e8f0; overflow-x: auto; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>🛡️ Validation Tester</h2>
    <p class="subtitle">Test library-based input validation for <code>POST /api/register</code></p>

    <div class="quick-actions">
      <button type="button" class="quick-btn" onclick="fillValid()">✨ Fill Valid Data</button>
      <button type="button" class="quick-btn" onclick="fillInvalid()">❌ Fill Invalid Data</button>
    </div>

    <form id="regForm" onsubmit="handleRegister(event)">
      <div class="form-group">
        <label for="name">Name (min 3 chars)</label>
        <input type="text" id="name" placeholder="e.g. Shivam" required />
      </div>

      <div class="form-group">
        <label for="email">Email (valid email)</label>
        <input type="text" id="email" placeholder="e.g. shivam@example.com" required />
      </div>

      <div class="form-group">
        <label for="age">Age (optional, 18 - 100)</label>
        <input type="number" id="age" placeholder="e.g. 24" />
      </div>

      <div class="form-group">
        <label for="password">Password (min 6 chars)</label>
        <input type="password" id="password" placeholder="••••••" required />
      </div>

      <button type="submit" id="btnSubmit" class="submit-btn">🚀 Send POST Request</button>
    </form>

    <div id="resultBox" class="result-box">
      <div id="resultTitle" class="result-title"></div>
      <ul id="errorList" class="error-list"></ul>
      <pre id="rawResponse"></pre>
    </div>
  </div>

  <script>
    function fillValid() {
      document.getElementById('name').value = 'Shivam Sharma';
      document.getElementById('email').value = 'shivam@example.com';
      document.getElementById('age').value = '22';
      document.getElementById('password').value = 'secret123';
      document.getElementById('resultBox').style.display = 'none';
    }

    function fillInvalid() {
      document.getElementById('name').value = 'A';             // Too short (< 3)
      document.getElementById('email').value = 'not-an-email'; // Invalid email
      document.getElementById('age').value = '12';             // Under 18
      document.getElementById('password').value = '123';       // Too short (< 6)
      document.getElementById('resultBox').style.display = 'none';
    }

    async function handleRegister(e) {
      e.preventDefault();
      const btn = document.getElementById('btnSubmit');
      const box = document.getElementById('resultBox');
      const title = document.getElementById('resultTitle');
      const errList = document.getElementById('errorList');
      const raw = document.getElementById('rawResponse');

      btn.disabled = true;
      btn.innerText = '⏳ Validating...';

      const payload = {
        name: document.getElementById('name').value,
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      };

      const ageVal = document.getElementById('age').value;
      if (ageVal !== '') payload.age = Number(ageVal);

      try {
        const res = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        box.style.display = 'block';
        errList.innerHTML = '';
        raw.innerText = JSON.stringify(data, null, 2);

        if (res.ok && data.success) {
          box.className = 'result-box success';
          title.innerHTML = '🎉 Success (HTTP 201 Created)';
        } else {
          box.className = 'result-box error';
          title.innerHTML = '❌ Validation Failed (HTTP 400 Bad Request)';
          if (data.errors && data.errors.length) {
            data.errors.forEach(err => {
              const li = document.createElement('li');
              li.innerHTML = '<strong>' + err.field + '</strong>: ' + err.message;
              errList.appendChild(li);
            });
          }
        }
      } catch (err) {
        box.style.display = 'block';
        box.className = 'result-box error';
        title.innerHTML = '💥 Network Error: ' + err.message;
      } finally {
        btn.disabled = false;
        btn.innerText = '🚀 Send POST Request';
      }
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 4. Start Server
// -----------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Validation Server running on http://localhost:${PORT}`);
  console.log(`👉 Test POST /api/register with Postman or curl`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 11: const { body, validationResult } = require('express-validator');
 * -----------------------------------------------------------------------------
 * • What it does: Imports two core functions from 'express-validator':
 *     - body(): Creates validation & sanitization chains targeting properties inside req.body.
 *     - validationResult(): Gathers all validation errors that occurred during the chain.
 * • Why: express-validator is the standard Express validation library, wrapping validator.js.
 *
 * LINE 13-17: const app = express(); const PORT = ...; app.use(express.json());
 * -----------------------------------------------------------------------------
 * • Express application instantiation and JSON body parser middleware registration.
 *
 * LINES 25-39: const validate = (req, res, next) => { ... };
 * -----------------------------------------------------------------------------
 * • What it is: A custom reusable Express middleware that acts as the "Decision Gate".
 * • How it works:
 *     1. validationResult(req): Inspects the request object to see if any preceding
 *        validation rules flagged errors.
 *     2. !errors.isEmpty(): Checks if errors exist.
 *     3. If errors exist:
 *        - Formats the error array cleanly: { field: err.path, message: err.msg }.
 *        - Halts execution and responds immediately with HTTP 400 Bad Request.
 *     4. next(): If NO errors exist, calls next() to permit the request to proceed
 *        to the route handler!
 *
 * LINES 44-65: const registerValidationRules = [ ... ];
 * -----------------------------------------------------------------------------
 * • What it is: An array of express-validator middleware chain rules.
 * • Method Breakdown:
 *     - body('name'): Focuses on req.body.name.
 *     - .trim(): Sanitizer that strips accidental leading and trailing whitespace.
 *     - .notEmpty().withMessage(...): Requires the field to not be blank.
 *     - .isLength({ min: 3 }): Enforces minimum length constraint.
 *     - body('email').isEmail(): Uses RFC regex to ensure valid email format (user@domain.com).
 *     - .normalizeEmail(): Converts email to lowercase and strips dots for Gmail (user.name@gmail -> username@gmail).
 *     - body('age').optional(): Allows the field to be omitted, but IF supplied, it MUST satisfy .isInt({ min: 18, max: 100 }).
 *     - body('password').isLength({ min: 6 }): Enforces minimum security length.
 *
 * LINE 72: app.post('/api/register', registerValidationRules, validate, (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Middleware Pipeline Execution Order:
 *     Step 1: 'registerValidationRules' runs first and checks each field.
 *     Step 2: 'validate' runs next. If any field failed, it stops and sends 400.
 *     Step 3: The final handler function executes ONLY IF all validations passed!
 * • Result: The controller is guaranteed to receive sanitized, safe, and valid data.
 *
 * LINES 83-97: app.get('/', ...)
 * -----------------------------------------------------------------------------
 * • Serves a test landing page with sample JSON payload instructions for testing.
 *
 * LINES 102-107: app.listen(PORT, ...)
 * -----------------------------------------------------------------------------
 * • Starts the server on the configured port.
 * =============================================================================
 */
