// =============================================================================
// 🟠 LEVEL 3: Request Validation & Sanitization Middleware
// =============================================================================
//
// 🧠 WHY DEDICATED VALIDATION MIDDLEWARE?
// -----------------------------------------------------------------------------
// If you validate user input manually inside every controller:
//   app.post('/register', (req, res) => {
//     if (!req.body.email) ...
//     if (!req.body.password || req.body.password.length < 6) ...
//     if (typeof req.body.age !== 'number') ...
//   });
//
// ❌ Problems:
// 1. Controller bloat: 80% of your code becomes validation boilerplate instead of business logic.
// 2. High risk of human error: Missing edge cases like leading/trailing spaces or lowercase normalization.
// 3. Security vulnerabilities: Unsanitized input leading to NoSQL injection or XSS.
//
// 🛡️ THE CLEAN ARCHITECTURE SOLUTION:
// -----------------------------------------------------------------------------
// 1. Separate Validation Rules into arrays using `express-validator`.
// 2. Write a single reusable `validate` middleware:
//    - It calls `validationResult(req)`.
//    - If errors exist -> STOP the request immediately with HTTP 400 Bad Request!
//    - If clean -> Call `next()` so the controller receives 100% clean, verified data!
//
// 🧼 VALIDATION vs SANITIZATION:
// - Validation: "Does this meet requirements?" (`isEmail()`, `isLength({ min: 8 })`).
// - Sanitization: "Transform & clean data!" (`trim()`, `normalizeEmail()`, `toInt()`).
// =============================================================================

const express = require('express');
const { body, validationResult } = require('express-validator');

const app = express();
const PORT = process.env.PORT || 4003;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 1. Reusable Validation Error Catcher Middleware
// -----------------------------------------------------------------------------
/**
 * Generic middleware that checks if express-validator collected any errors.
 * Reusable across EVERY route in your entire backend!
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);

  // If there are validation failures, respond with 400 and stop the pipeline!
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      statusCode: 400,
      errorCount: errors.array().length,
      message: 'Validation failed: Invalid input provided.',
      fieldErrors: errors.array().map(err => ({
        field: err.path,
        rejectedValue: err.value,
        message: err.msg
      }))
    });
  }

  // All clean! Advance to the controller
  next();
};

// -----------------------------------------------------------------------------
// 2. Schema Validation Rules
// -----------------------------------------------------------------------------
const registerValidationRules = [
  // Username: Trim, not empty, 3-20 chars, alphanumeric
  body('username')
    .trim()
    .notEmpty().withMessage('Username is required')
    .isLength({ min: 3, max: 20 }).withMessage('Username must be 3 to 20 characters')
    .isAlphanumeric().withMessage('Username must contain only letters and numbers'),

  // Email: Trim, valid email format, normalize (lowercase & canonical)
  body('email')
    .trim()
    .notEmpty().withMessage('Email address is required')
    .isEmail().withMessage('Please provide a valid email format (e.g. name@domain.com)')
    .normalizeEmail(),

  // Password: min 8 characters, at least 1 number, 1 uppercase
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters long')
    .matches(/\d/).withMessage('Password must contain at least one number')
    .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter'),

  // Age: Optional, but if present must be integer 18-120
  body('age')
    .optional({ checkFalsy: true })
    .isInt({ min: 18, max: 120 }).withMessage('Age must be an integer between 18 and 120')
    .toInt() // Sanitization: converts string "25" to integer 25
];

// -----------------------------------------------------------------------------
// 3. API Route Using the Middleware Chain
// -----------------------------------------------------------------------------
// Notice the elegant chain:
// [Rules Array] -> [handleValidationErrors Middleware] -> [Clean Controller Handler]
app.post('/api/users/register', registerValidationRules, handleValidationErrors, (req, res) => {
  // If execution reaches here, we are 100% guaranteed that input is sanitized & valid!
  const { username, email, age } = req.body;

  res.status(201).json({
    success: true,
    statusCode: 201,
    message: `Account created successfully for '${username}'!`,
    sanitizedUserData: {
      username,
      email,
      age: age || 'Not provided',
      registeredAt: new Date().toISOString()
    }
  });
});

// -----------------------------------------------------------------------------
// 4. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 3: Request Validation Middleware</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #ec4899;
      --primary-hover: #db2777;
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
      background: rgba(236, 72, 153, 0.15);
      color: #f472b6;
      border: 1px solid rgba(236, 72, 153, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #f472b6, #ec4899);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 20px;
      margin-bottom: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
    }
    .card h2 {
      font-size: 1.15rem;
      font-weight: 700;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .form-group { margin-bottom: 12px; }
    label { display: block; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); margin-bottom: 6px; }
    input {
      width: 100%;
      padding: 9px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #090d16;
      color: var(--text);
      font-size: 0.92rem;
      outline: none;
    }
    input:focus { border-color: var(--primary); }

    .presets-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
    button.preset-btn {
      padding: 6px 10px;
      font-size: 0.78rem;
      background: #1f2937;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
    }
    button.preset-btn:hover { background: #374151; }

    button.submit-btn {
      width: 100%;
      padding: 11px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      background: var(--primary);
      color: white;
      transition: all 0.2s;
    }
    button.submit-btn:hover { background: var(--primary-hover); }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 280px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .error-pill {
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.3);
      color: #f87171;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 0.82rem;
      margin-bottom: 8px;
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
    <span class="badge">Level 3: Validation & Sanitization</span>
    <h1>Request Validation Middleware</h1>
    <p class="lead">Learn how <code>express-validator</code> decouples input validation from controllers to prevent dirty data and security bugs.</p>

    <div class="grid">
      <!-- Card 1: Registration Form with Preset Tests -->
      <div class="card">
        <h2><span>📝</span> User Registration Test Form</h2>

        <!-- Quick Presets -->
        <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 6px;">Try Instant Test Presets:</div>
        <div class="presets-row">
          <button class="preset-btn" onclick="fillPreset('invalidEmail')">❌ Bad Email</button>
          <button class="preset-btn" onclick="fillPreset('shortPass')">❌ Weak Password</button>
          <button class="preset-btn" onclick="fillPreset('underage')">❌ Underage (15)</button>
          <button class="preset-btn" style="border-color: #10b981; color: #34d399;" onclick="fillPreset('valid')">✅ Valid Input</button>
        </div>

        <form id="regForm" onsubmit="event.preventDefault(); submitForm();">
          <div class="form-group">
            <label>Username (3-20 chars, alphanumeric)</label>
            <input type="text" id="username" value="shiva_dev">
          </div>
          <div class="form-group">
            <label>Email Address</label>
            <input type="text" id="email" value="shiva@example.com">
          </div>
          <div class="form-group">
            <label>Password (Min 8 chars, 1 uppercase, 1 number)</label>
            <input type="password" id="password" value="Secret999">
          </div>
          <div class="form-group">
            <label>Age (Optional, 18-120)</label>
            <input type="number" id="age" value="24">
          </div>
          <button type="submit" class="submit-btn">🚀 Submit to /api/users/register</button>
        </form>
      </div>

      <!-- Card 2: Middleware Response Inspector -->
      <div class="card">
        <h2><span>🔍</span> Validation Middleware Response</h2>
        <div id="errorPillsContainer"></div>
        <div class="terminal-box" id="jsonOutput">// Submit the form to see server response...</div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Validation in Express:</h3>
      <p><strong>Question:</strong> "Why should you use validation middleware instead of checking <code>req.body</code> inside your controllers?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Putting validation logic inside controllers violates the Single Responsibility Principle and creates bloated, duplicated code. By using a validation middleware layer with a library like <code>express-validator</code> or <code>zod</code>, we declare validation rules and sanitization schemas independently. If validation fails, the middleware immediately rejects the request with HTTP 400 Bad Request and structured error details, completely protecting the controller from ever running with invalid or malicious data."
      </p>
    </div>
  </div>

  <script>
    function fillPreset(type) {
      if (type === 'invalidEmail') {
        document.getElementById('username').value = 'john_doe';
        document.getElementById('email').value = 'not-an-email';
        document.getElementById('password').value = 'ValidPass1';
        document.getElementById('age').value = '25';
      } else if (type === 'shortPass') {
        document.getElementById('username').value = 'john_doe';
        document.getElementById('email').value = 'john@example.com';
        document.getElementById('password').value = '123';
        document.getElementById('age').value = '25';
      } else if (type === 'underage') {
        document.getElementById('username').value = 'teen_coder';
        document.getElementById('email').value = 'teen@example.com';
        document.getElementById('password').value = 'ValidPass1';
        document.getElementById('age').value = '14';
      } else if (type === 'valid') {
        document.getElementById('username').value = 'alice_pro';
        document.getElementById('email').value = 'alice@example.com';
        document.getElementById('password').value = 'SuperSecret123';
        document.getElementById('age').value = '28';
      }
    }

    async function submitForm() {
      const username = document.getElementById('username').value;
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const age = document.getElementById('age').value;

      const res = await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, age: age ? Number(age) : undefined })
      });

      const data = await res.json();
      document.getElementById('jsonOutput').innerText = JSON.stringify(data, null, 2);

      const pillsContainer = document.getElementById('errorPillsContainer');
      pillsContainer.innerHTML = '';

      if (!data.success && data.fieldErrors) {
        data.fieldErrors.forEach(err => {
          const div = document.createElement('div');
          div.className = 'error-pill';
          div.innerHTML = '⚠️ <strong>' + err.field + '</strong>: ' + err.message;
          pillsContainer.appendChild(div);
        });
      } else if (data.success) {
        const div = document.createElement('div');
        div.style.background = 'rgba(16, 185, 129, 0.15)';
        div.style.border = '1px solid rgba(16, 185, 129, 0.3)';
        div.style.color = '#34d399';
        div.style.padding = '8px 12px';
        div.style.borderRadius = '6px';
        div.style.fontSize = '0.85rem';
        div.style.marginBottom = '8px';
        div.innerHTML = '✅ ' + data.message;
        pillsContainer.appendChild(div);
      }
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 5. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟠 LEVEL 3: Request Validation Middleware Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test real-time validation and sanitization`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
