// =============================================================================
// 🟢 LEVEL 5: Production Architecture: Client Preferences & Guest Cart System
// =============================================================================
//
// 🧠 ARCHITECTURAL BLUEPRINT: THE 3 TIERS OF COOKIES
// -----------------------------------------------------------------------------
// In high-scale production systems, cookies serve 3 distinct roles:
//
// 1. TIER 1: Client UI State (Theme, Language, UI Preferences)
//    - `httpOnly: false` (Must be readable by client JS for instant theme rendering
//      to prevent FOUC - Flash of Unstyled Content).
//    - `maxAge`: 365 days (Long-lived).
//
// 2. TIER 2: Anonymous Guest State (Guest Shopping Cart, Referral Tracking)
//    - Signed cookie (`signed: true`) to prevent tampering with item pricing or IDs.
//    - `httpOnly: true` (Client manipulates cart via REST API).
//    - `maxAge`: 30 days.
//
// 3. TIER 3: Sensitive Authentication & Session Identifiers
//    - `httpOnly: true` (Blocks XSS theft).
//    - `secure: true` (Encrypted transit over HTTPS).
//    - `sameSite: 'lax'` (Blocks CSRF on cross-origin POST).
//    - `signed: true` (Guarantees HMAC integrity).
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 7005;

const COOKIE_SECRET = process.env.COOKIE_SECRET || 'prod-cart-secret-cookie-key-5544';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(COOKIE_SECRET));

// Mock catalog of products
const PRODUCTS = [
  { id: 'p1', name: 'Mechanical Keyboard RGB', price: 120 },
  { id: 'p2', name: 'Ultra-Wide 4K Monitor', price: 450 },
  { id: 'p3', name: 'Ergonomic Developer Chair', price: 320 }
];

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// 1. Update Client Preferences (Tier 1)
app.post('/api/preferences/theme', (req, res) => {
  const { theme = 'dark', fontSize = 'medium' } = req.body;

  res.cookie('app_theme', theme, {
    httpOnly: false, // Accessible by JS to apply CSS styling instantaneously
    maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
    sameSite: 'lax'
  });

  res.cookie('app_font_size', fontSize, {
    httpOnly: false,
    maxAge: 365 * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });

  res.json({
    success: true,
    message: 'Preferences updated in client-accessible cookie jar.',
    preferences: { theme, fontSize }
  });
});

// 2. Guest Shopping Cart Endpoints (Tier 2 - Signed Cookie)
app.get('/api/cart', (req, res) => {
  // Read signed cart cookie
  let cart = [];
  try {
    const rawCart = req.signedCookies['guest_cart'];
    if (rawCart) {
      cart = JSON.parse(rawCart);
    }
  } catch (err) {
    cart = [];
  }

  // Calculate totals
  const detailedItems = cart.map(item => {
    const product = PRODUCTS.find(p => p.id === item.productId) || { name: 'Unknown', price: 0 };
    return {
      ...item,
      name: product.name,
      price: product.price,
      total: product.price * item.quantity
    };
  });

  const grandTotal = detailedItems.reduce((acc, item) => acc + item.total, 0);

  res.json({
    cartCount: cart.reduce((acc, item) => acc + item.quantity, 0),
    items: detailedItems,
    grandTotal,
    isSignedAndVerified: Boolean(req.signedCookies['guest_cart'])
  });
});

app.post('/api/cart/add', (req, res) => {
  const { productId } = req.body;
  const product = PRODUCTS.find(p => p.id === productId);

  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }

  // Read existing signed cart
  let cart = [];
  try {
    const raw = req.signedCookies['guest_cart'];
    if (raw) cart = JSON.parse(raw);
  } catch (e) {
    cart = [];
  }

  // Add or increment
  const existing = cart.find(item => item.productId === productId);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ productId, quantity: 1 });
  }

  // Save back as signed cookie (Tier 2)
  res.cookie('guest_cart', JSON.stringify(cart), {
    signed: true,
    httpOnly: true, // Client cannot tamper via JS
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    sameSite: 'lax'
  });

  res.json({
    success: true,
    message: `Added ${product.name} to guest cart!`,
    totalItems: cart.reduce((acc, i) => acc + i.quantity, 0)
  });
});

app.post('/api/cart/clear', (req, res) => {
  res.clearCookie('guest_cart');
  res.json({ success: true, message: 'Guest cart cleared!' });
});

// -----------------------------------------------------------------------------
// 2. Interactive Visual Frontend
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 5: Production Cookie Architecture</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090e17;
      --card-bg: #111a2e;
      --card-border: #1e293b;
      --accent: #10b981;
      --accent-blue: #38bdf8;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --code-bg: #030712;
    }
    /* Theme variations dynamic */
    body.theme-light {
      --bg: #f8fafc;
      --card-bg: #ffffff;
      --card-border: #e2e8f0;
      --text: #0f172a;
      --text-muted: #64748b;
      --code-bg: #f1f5f9;
    }
    body.theme-cyberpunk {
      --bg: #13091f;
      --card-bg: #210d36;
      --card-border: #4a154b;
      --accent: #f43f5e;
      --text: #fdf4ff;
      --text-muted: #d946ef;
      --code-bg: #0a0412;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', sans-serif;
      min-height: 100vh;
      padding: 2.5rem 1.5rem;
      transition: background 0.3s, color 0.3s;
    }
    .container { max-width: 1050px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--card-border); padding-bottom: 1.5rem; }
    .badge {
      display: inline-block;
      padding: 0.35rem 0.85rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent);
      border: 1px solid rgba(16, 185, 129, 0.3);
      margin-bottom: 0.75rem;
    }
    h1 { font-size: 2.1rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 0.5rem; }
    .subtitle { color: var(--text-muted); font-size: 1.05rem; }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
    @media (max-width: 768px) { .grid-2 { grid-template-columns: 1fr; } }

    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 1.5rem;
    }
    .card h2 { font-size: 1.2rem; margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; }

    .theme-picker { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
    .theme-btn {
      flex: 1;
      padding: 0.6rem;
      border-radius: 8px;
      border: 1px solid var(--card-border);
      background: var(--code-bg);
      color: var(--text);
      font-weight: 600;
      cursor: pointer;
      font-size: 0.85rem;
    }
    .theme-btn:hover { border-color: var(--accent); }

    .catalog-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.75rem;
      border: 1px solid var(--card-border);
      border-radius: 8px;
      margin-bottom: 0.75rem;
      background: var(--code-bg);
    }
    .btn {
      padding: 0.5rem 0.85rem;
      border-radius: 6px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
    }
    .btn-green { background: #059669; color: white; }
    .btn-green:hover { background: #047857; }
    .btn-outline { background: transparent; border: 1px solid var(--card-border); color: var(--text-muted); }
    .btn-outline:hover { background: #1f2937; color: var(--text); }

    .cart-summary {
      background: var(--code-bg);
      border-radius: 10px;
      padding: 1rem;
      border: 1px solid var(--card-border);
    }
    .cart-item-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.85rem;
      padding: 0.4rem 0;
      border-bottom: 1px dashed var(--card-border);
    }
    .cart-total-row {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 1.05rem;
      padding-top: 0.75rem;
      color: var(--accent);
    }

    .interview-box {
      background: #1e1b4b;
      border: 1px solid #4338ca;
      border-radius: 12px;
      padding: 1.5rem;
      margin-top: 2rem;
    }
    .interview-badge {
      display: inline-block;
      background: #4f46e5;
      color: white;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      margin-bottom: 0.75rem;
    }
    .interview-q { font-size: 1.1rem; font-weight: 700; color: #e0e7ff; margin-bottom: 0.75rem; }
    .interview-a { font-size: 0.9rem; color: #c7d2fe; line-height: 1.6; }
    .interview-a ul { margin-left: 1.25rem; margin-top: 0.5rem; }
    .interview-a li { margin-bottom: 0.35rem; }
  </style>
</head>
<body id="appBody">
  <div class="container">
    <header>
      <span class="badge">Level 5 of 5 • Production Architecture</span>
      <h1>Production Cookie Architecture</h1>
      <p class="subtitle">Real-world design: Client UI Preferences + Signed Guest Cart + HttpOnly Auth.</p>
    </header>

    <div class="grid-2">
      <!-- Tier 1: Client Preferences -->
      <div class="card">
        <h2>🎨 Tier 1: Client UI Preferences (httpOnly: false)</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">
          Readable immediately on page load via JavaScript to eliminate layout flash.
        </p>

        <label style="display: block; font-size: 0.85rem; margin-bottom: 0.5rem;">Select Workspace Theme:</label>
        <div class="theme-picker">
          <button class="theme-btn" onclick="applyTheme('dark')">Dark (Default)</button>
          <button class="theme-btn" onclick="applyTheme('light')">Clean Light</button>
          <button class="theme-btn" onclick="applyTheme('cyberpunk')">Cyberpunk</button>
        </div>

        <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 1rem;">
          Active <code>app_theme</code> Cookie: <span id="themeCookieLabel" style="font-family: 'JetBrains Mono'; color: var(--accent-blue);"></span>
        </div>
      </div>

      <!-- Tier 2: Guest Cart -->
      <div class="card">
        <h2>
          <span>🛒 Tier 2: Anonymous Guest Cart</span>
          <span style="font-size: 0.85rem; color: var(--accent); font-weight: normal;" id="cartCountBadge">0 items</span>
        </h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">
          Signed HMAC cookie (<code>signed: true, httpOnly: true</code>) that persists guest shopping across reloads.
        </p>

        <div>
          <div class="catalog-item">
            <div>
              <div style="font-weight: 600; font-size: 0.9rem;">RGB Mechanical Keyboard</div>
              <div style="font-size: 0.8rem; color: var(--text-muted);">$120</div>
            </div>
            <button class="btn btn-green" onclick="addToCart('p1')">+ Add to Cart</button>
          </div>

          <div class="catalog-item">
            <div>
              <div style="font-weight: 600; font-size: 0.9rem;">Ultra-Wide 4K Monitor</div>
              <div style="font-size: 0.8rem; color: var(--text-muted);">$450</div>
            </div>
            <button class="btn btn-green" onclick="addToCart('p2')">+ Add to Cart</button>
          </div>

          <div class="catalog-item">
            <div>
              <div style="font-weight: 600; font-size: 0.9rem;">Ergonomic Chair</div>
              <div style="font-size: 0.8rem; color: var(--text-muted);">$320</div>
            </div>
            <button class="btn btn-green" onclick="addToCart('p3')">+ Add to Cart</button>
          </div>
        </div>

        <div style="margin-top: 1.25rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
            <span style="font-size: 0.85rem; font-weight: 600;">Guest Cart Contents:</span>
            <button class="btn btn-outline" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;" onclick="clearCart()">Clear Cart</button>
          </div>
          <div class="cart-summary" id="cartSummary">Loading cart...</div>
        </div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">System Design & Architecture Interview Question</span>
      <div class="interview-q">"When should you store user state in Cookies vs Server Sessions vs Database?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>Cookies (Client-Side Storage):</strong> Best for small (&lt; 4KB), non-confidential UI preferences (theme, language) or signed temporary guest identifiers (guest cart token). Pros: Zero server RAM usage. Cons: Bandwidth overhead (sent on every HTTP request) and strict 4KB size limits.</li>
          <li><strong>Server Sessions (e.g. Redis Store):</strong> Best for stateful user authentication and temporary workflow data (e.g. multi-step checkout wizard). Pros: Secret data never leaves the server; easy to revoke instantly. Cons: Requires scalable caching infrastructure (Redis cluster).</li>
          <li><strong>Database (PostgreSQL, MongoDB):</strong> Best for persistent domain entities (orders, invoices, user profiles). Never store temporary high-frequency UI toggles directly in primary relational databases.</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    // 1. Initial theme load from cookie
    function getCookie(name) {
      const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
      return match ? decodeURIComponent(match[2]) : null;
    }

    function initTheme() {
      const savedTheme = getCookie('app_theme') || 'dark';
      document.body.className = 'theme-' + savedTheme;
      document.getElementById('themeCookieLabel').textContent = savedTheme;
    }

    async function applyTheme(theme) {
      document.body.className = 'theme-' + theme;
      document.getElementById('themeCookieLabel').textContent = theme;

      await fetch('/api/preferences/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme })
      });
    }

    // 2. Cart Operations
    async function loadCart() {
      const res = await fetch('/api/cart');
      const data = await res.json();

      document.getElementById('cartCountBadge').textContent = data.cartCount + ' items';

      const summary = document.getElementById('cartSummary');
      if (data.items.length === 0) {
        summary.innerHTML = '<span style="color: var(--text-muted); font-size: 0.85rem;">Cart is currently empty. Add products above!</span>';
        return;
      }

      let html = '';
      data.items.forEach(item => {
        html += '<div class="cart-item-row">' +
          '<span>' + item.name + ' (x' + item.quantity + ')</span>' +
          '<span>$' + item.total + '</span>' +
        '</div>';
      });

      html += '<div class="cart-total-row">' +
        '<span>Total</span>' +
        '<span>$' + data.grandTotal + '</span>' +
      '</div>';

      summary.innerHTML = html;
    }

    async function addToCart(productId) {
      await fetch('/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId })
      });
      loadCart();
    }

    async function clearCart() {
      await fetch('/api/cart/clear', { method: 'POST' });
      loadCart();
    }

    // Startup
    initTheme();
    loadCart();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🍪 LEVEL 5: Production Cookie Architecture`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
