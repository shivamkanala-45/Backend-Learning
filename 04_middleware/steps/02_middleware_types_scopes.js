// =============================================================================
// 🟡 LEVEL 2: The 5 Types of Middleware & Routing Scopes
// =============================================================================
//
// 🧠 THE 5 CLASSIFICATIONS OF EXPRESS MIDDLEWARE:
// -----------------------------------------------------------------------------
// 1. APPLICATION-LEVEL MIDDLEWARE:
//    - Bound to `app` using `app.use()`.
//    - Executes for EVERY incoming request to the server, regardless of URL.
//    - Examples: Global loggers, rate limiters, session parsers.
//
// 2. ROUTER-LEVEL MIDDLEWARE:
//    - Bound to an `express.Router()` instance using `router.use()`.
//    - Scoped strictly to routes managed by that specific router prefix (e.g. `/api/v1`).
//
// 3. ROUTE-LEVEL / ENDPOINT MIDDLEWARE:
//    - Passed as an argument directly inside a specific route definition:
//      `app.get('/api/admin', verifyAuth, verifyAdmin, handler);`
//    - Executes ONLY when that specific path and HTTP method are matched!
//
// 4. BUILT-IN MIDDLEWARE:
//    - Shipped natively with Express (since Express 4.16+):
//      - `express.json()`: Parses incoming JSON request bodies.
//      - `express.urlencoded()`: Parses form-encoded submissions.
//      - `express.static()`: Serves static assets (HTML, images, CSS).
//
// 5. THIRD-PARTY MIDDLEWARE:
//    - Installed via npm:
//      - `cors`: Cross-Origin Resource Sharing headers.
//      - `helmet`: Sets HTTP security headers.
//      - `morgan`: Professional HTTP request logging.
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 4002;

// -----------------------------------------------------------------------------
// 1. BUILT-IN MIDDLEWARE: Parse JSON & Form bodies
// -----------------------------------------------------------------------------
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -----------------------------------------------------------------------------
// 2. APPLICATION-LEVEL MIDDLEWARE: Runs on EVERY request
// -----------------------------------------------------------------------------
app.use((req, res, next) => {
  req.executedMiddlewares = ['1. Global App-Level Middleware'];
  next();
});

// -----------------------------------------------------------------------------
// 3. ROUTE-LEVEL SPECIFIC MIDDLEWARES: Guards that run only when attached
// -----------------------------------------------------------------------------

// Guard A: Authentication Check
function checkAuthToken(req, res, next) {
  req.executedMiddlewares.push('2. Route-Level: checkAuthToken');
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer secret-token-123')) {
    return res.status(401).json({
      success: false,
      statusCode: 401,
      error: '401 Unauthorized: Valid Authorization header required (Bearer secret-token-123)',
      executedMiddlewares: req.executedMiddlewares
    });
  }

  req.user = { id: 10, username: 'alex', role: req.headers['x-user-role'] || 'user' };
  next();
}

// Guard B: Role Check
function checkAdminRole(req, res, next) {
  req.executedMiddlewares.push('3. Route-Level: checkAdminRole');

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      statusCode: 403,
      error: `403 Forbidden: Admin role required. Your role is '${req.user.role}'.`,
      executedMiddlewares: req.executedMiddlewares
    });
  }

  next();
}

// -----------------------------------------------------------------------------
// 4. ROUTER-LEVEL MIDDLEWARE: Scoped to /api/shop routes
// -----------------------------------------------------------------------------
const shopRouter = express.Router();

shopRouter.use((req, res, next) => {
  req.executedMiddlewares.push('Router-Level Middleware (Scoped to /api/shop/*)');
  req.shopCurrency = 'USD ($)';
  next();
});

shopRouter.get('/products', (req, res) => {
  res.json({
    success: true,
    currency: req.shopCurrency,
    items: ['Laptop', 'Keyboard', 'Monitor'],
    executedMiddlewares: req.executedMiddlewares
  });
});

// Mount router
app.use('/api/shop', shopRouter);

// -----------------------------------------------------------------------------
// 5. Standalone Route Endpoints
// -----------------------------------------------------------------------------

// Public Route (Only Application-Level middleware executes)
app.get('/api/public/news', (req, res) => {
  res.json({
    success: true,
    route: 'Public News',
    message: 'Open to everyone in the world!',
    executedMiddlewares: req.executedMiddlewares
  });
});

// Member Route (Requires checkAuthToken)
app.get('/api/member/profile', checkAuthToken, (req, res) => {
  res.json({
    success: true,
    route: 'Member Profile',
    user: req.user,
    executedMiddlewares: req.executedMiddlewares
  });
});

// Admin Route (Requires checkAuthToken AND checkAdminRole)
app.get('/api/admin/settings', checkAuthToken, checkAdminRole, (req, res) => {
  res.json({
    success: true,
    route: 'Admin Settings',
    systemConfig: { database: 'Connected', serverStatus: 'Optimal' },
    executedMiddlewares: req.executedMiddlewares
  });
});

// -----------------------------------------------------------------------------
// 6. Interactive Frontend UI
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 2: Middleware Types & Routing Scopes</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #f59e0b;
      --primary-hover: #d97706;
      --emerald: #10b981;
      --rose: #ef4444;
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
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #fbbf24, #f97316);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    .types-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .type-pill {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      text-align: center;
    }
    .type-pill strong { display: block; font-size: 0.88rem; color: #f3f4f6; margin-bottom: 4px; }
    .type-pill span { font-size: 0.75rem; color: var(--text-muted); }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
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
    button.primary { background: var(--primary); color: #000; }
    button.primary:hover { background: var(--primary-hover); }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .output-console {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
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
    <span class="badge">Level 2: Scopes & Types</span>
    <h1>The 5 Types of Express Middleware</h1>
    <p class="lead">Compare how Application-level, Router-level, and Route-level middleware execute based on URL and routing scope.</p>

    <!-- 5 Types Overview -->
    <div class="types-grid">
      <div class="type-pill">
        <strong>1. Application-Level</strong>
        <span>app.use() - Runs on all routes</span>
      </div>
      <div class="type-pill">
        <strong>2. Router-Level</strong>
        <span>router.use() - Scoped to prefix</span>
      </div>
      <div class="type-pill">
        <strong>3. Route-Level</strong>
        <span>app.get(path, guard, fn)</span>
      </div>
      <div class="type-pill">
        <strong>4. Built-in</strong>
        <span>express.json(), express.static</span>
      </div>
      <div class="type-pill">
        <strong>5. Third-Party</strong>
        <span>cors, helmet, morgan</span>
      </div>
    </div>

    <!-- Interactive Route Testing Grid -->
    <div class="grid">
      <!-- 1. Public Route -->
      <div class="card" style="border-top: 3px solid #10b981;">
        <div>
          <h3>🌐 Public Route</h3>
          <p>Has NO route-level guards. Only Application-level middleware executes.</p>
        </div>
        <button class="secondary" onclick="testRoute('/api/public/news', false)">Test /api/public/news</button>
      </div>

      <!-- 2. Member Route -->
      <div class="card" style="border-top: 3px solid #38bdf8;">
        <div>
          <h3>👤 Member Profile</h3>
          <p>Protected by <code>checkAuthToken</code>. Sends token to pass guard.</p>
        </div>
        <div style="display: flex; gap: 6px;">
          <button class="secondary" style="flex: 1; font-size: 0.78rem;" onclick="testRoute('/api/member/profile', false)">Fail (No Token)</button>
          <button class="secondary" style="flex: 1; font-size: 0.78rem; background: #0284c7; color: white;" onclick="testRoute('/api/member/profile', true, 'user')">Pass (With Token)</button>
        </div>
      </div>

      <!-- 3. Admin Route -->
      <div class="card" style="border-top: 3px solid #f59e0b;">
        <div>
          <h3>👑 Admin Settings</h3>
          <p>Chains TWO route guards: <code>checkAuthToken</code> AND <code>checkAdminRole</code>.</p>
        </div>
        <div style="display: flex; gap: 6px;">
          <button class="secondary" style="flex: 1; font-size: 0.78rem;" onclick="testRoute('/api/admin/settings', true, 'user')">Test as User (403)</button>
          <button class="primary" style="flex: 1; font-size: 0.78rem;" onclick="testRoute('/api/admin/settings', true, 'admin')">Test as Admin (200)</button>
        </div>
      </div>

      <!-- 4. Router-Scoped Route -->
      <div class="card" style="border-top: 3px solid #a855f7;">
        <div>
          <h3>🛍️ Shop Router</h3>
          <p>Managed by <code>shopRouter.use()</code>. Attaches currency symbol.</p>
        </div>
        <button class="secondary" onclick="testRoute('/api/shop/products', false)">Test /api/shop/products</button>
      </div>
    </div>

    <!-- Inspector Output -->
    <h2 style="font-size: 1.15rem; margin-bottom: 8px;">Execution Chain Inspector:</h2>
    <div class="output-console" id="consoleOutput">// Click any button above to see which middlewares executed...</div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: The 5 Types of Middleware:</h3>
      <p><strong>Question:</strong> "Can you name and explain the different types of middleware in Express?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "Express has 5 primary classifications of middleware:
        1. <strong>Application-level</strong>: bound to <code>app</code> with <code>app.use()</code>, executing on every request.
        2. <strong>Router-level</strong>: bound to <code>express.Router()</code>, scoped strictly to routes mounted under that router.
        3. <strong>Route-level</strong>: passed into specific endpoints (e.g. <code>app.get('/admin', authGuard, handler)</code>) to protect individual routes.
        4. <strong>Built-in</strong>: provided by Express, such as <code>express.json()</code> and <code>express.static()</code>.
        5. <strong>Error-handling</strong>: defined with 4 arguments <code>(err, req, res, next)</code> to catch errors centrally."
      </p>
    </div>
  </div>

  <script>
    async function testRoute(url, sendAuth = false, role = 'user') {
      const headers = {};
      if (sendAuth) {
        headers['Authorization'] = 'Bearer secret-token-123';
        headers['X-User-Role'] = role;
      }

      const res = await fetch(url, { headers });
      const data = await res.json();
      const statusText = res.status === 200 ? '✅ 200 OK' : (res.status === 401 ? '❌ 401 UNAUTHORIZED' : '🚫 403 FORBIDDEN');

      document.getElementById('consoleOutput').innerText = 
        'STATUS: ' + statusText + '\\n' +
        'URL: ' + url + '\\n' +
        'EXECUTED MIDDLEWARE CHAIN:\\n' +
        (data.executedMiddlewares ? data.executedMiddlewares.map(m => '  -> ' + m).join('\\n') : '  None') + '\\n\\n' +
        'FULL RESPONSE:\\n' + JSON.stringify(data, null, 2);
    }
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 7. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟡 LEVEL 2: Middleware Types & Scopes Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test App-level vs Router vs Route guards`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
