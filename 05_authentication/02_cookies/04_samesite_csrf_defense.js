// =============================================================================
// 🟣 LEVEL 4: SameSite Cookie Attribute & CSRF Defense Mechanics
// =============================================================================
//
// 🧠 WHAT IS CSRF (CROSS-SITE REQUEST FORGERY)?
// -----------------------------------------------------------------------------
// 1. You log into your bank: `mybank.com`. The bank gives you a session cookie.
// 2. Without logging out, you open a new tab and visit `evil-cat-videos.com`.
// 3. Hidden on the evil site is an invisible form:
//      <form action="https://mybank.com/api/transfer" method="POST">
//        <input name="to" value="hacker_account">
//        <input name="amount" value="5000">
//      </form>
//      <script>document.forms[0].submit();</script>
// 4. By default in old browsers, the browser AUTOMATICALLY attached your `mybank.com`
//    cookie to that cross-site POST! The bank server processed the $5,000 transfer!
//
// 🛡️ THE SAMESITE ATTRIBUTE TRILOGY:
// -----------------------------------------------------------------------------
// 1. `SameSite: 'Strict'`
//    - Cookie is NEVER sent in any cross-site context.
//    - Even if a user clicks a regular link from Gmail to your app, the cookie is NOT sent!
//    - (User must refresh the page after arriving to be recognized as logged in).
//
// 2. `SameSite: 'Lax'` (Modern Standard Default)
//    - Cookie is WITHHELD on dangerous cross-site requests (POST, PUT, DELETE, iframe embeds).
//    - Cookie IS sent on safe "top-level navigations" (e.g. clicking a normal GET <a href> link).
//    - Perfect balance of high security against CSRF with smooth UX!
//
// 3. `SameSite: 'None'`
//    - Cookie is sent on ALL cross-site requests (third-party contexts).
//    - MUST be paired with `secure: true` (HTTPS). Used for embedded payment widgets.
// =============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 7004;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Mock user bank account
let bankAccount = {
  owner: 'alice_crypto',
  balance: 10000,
  transfers: []
};

// -----------------------------------------------------------------------------
// 1. API Endpoints
// -----------------------------------------------------------------------------

// Configure user auth cookie with chosen SameSite policy
app.post('/api/samesite/set-cookie', (req, res) => {
  const { policy = 'lax' } = req.body; // 'strict', 'lax', or 'none'

  const options = {
    httpOnly: true,
    maxAge: 1000 * 60 * 60,
    sameSite: policy
  };

  if (policy === 'none') {
    options.secure = true; // SameSite=None requires Secure
  }

  res.cookie('bank_session', 'authenticated_session_alice_999', options);

  res.json({
    success: true,
    policyConfigured: policy.toUpperCase(),
    options,
    message: `Cookie set with SameSite=${policy.toUpperCase()}`
  });
});

// Sensitive action: Transfer Funds (Requires valid bank_session cookie)
app.post('/api/bank/transfer', (req, res) => {
  const sessionCookie = req.cookies['bank_session'];
  const { recipient = 'attacker_wallet', amount = 1000 } = req.body;

  if (!sessionCookie) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: bank_session cookie was BLOCKED or missing! Transfer aborted by browser security.',
      csrfBlocked: true
    });
  }

  const transferAmount = parseInt(amount, 10) || 1000;
  bankAccount.balance -= transferAmount;
  bankAccount.transfers.push({
    timestamp: new Date().toLocaleTimeString(),
    recipient,
    amount: transferAmount
  });

  res.json({
    success: true,
    message: `Successfully transferred $${transferAmount} to ${recipient}!`,
    newBalance: bankAccount.balance,
    transfers: bankAccount.transfers
  });
});

// Get current account state
app.get('/api/bank/account', (req, res) => {
  res.json({
    account: bankAccount,
    hasSessionCookie: Boolean(req.cookies['bank_session']),
    receivedCookies: req.cookies
  });
});

// Reset account balance
app.post('/api/bank/reset', (req, res) => {
  bankAccount.balance = 10000;
  bankAccount.transfers = [];
  res.json({ success: true, message: 'Account balance reset to $10,000.' });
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
  <title>Level 4: SameSite Cookies & CSRF Defense</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090e17;
      --card-bg: #111a2e;
      --card-border: #1e293b;
      --accent: #a855f7;
      --accent-green: #34d399;
      --accent-red: #f87171;
      --accent-blue: #38bdf8;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --code-bg: #030712;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', sans-serif;
      min-height: 100vh;
      padding: 2.5rem 1.5rem;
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
      background: rgba(168, 85, 247, 0.15);
      color: var(--accent);
      border: 1px solid rgba(168, 85, 247, 0.3);
      margin-bottom: 0.75rem;
    }
    h1 { font-size: 2.1rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 0.5rem; }
    .subtitle { color: var(--text-muted); font-size: 1.05rem; }

    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 2rem; }
    @media (max-width: 768px) { .grid-3 { grid-template-columns: 1fr; } }

    .policy-card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 1.25rem;
      cursor: pointer;
      transition: all 0.2s;
      position: relative;
    }
    .policy-card:hover { border-color: var(--accent); transform: translateY(-2px); }
    .policy-card.active { border-color: var(--accent); background: rgba(168, 85, 247, 0.1); }
    .policy-name { font-size: 1.1rem; font-weight: 700; margin-bottom: 0.5rem; display: flex; align-items: center; justify-content: space-between; }
    .policy-desc { font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; }

    .bank-vault-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.5rem;
      margin-bottom: 2rem;
    }
    @media (max-width: 768px) { .bank-vault-grid { grid-template-columns: 1fr; } }

    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 14px;
      padding: 1.5rem;
    }
    .card h2 { font-size: 1.2rem; margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem; }

    .balance-display {
      font-size: 2.5rem;
      font-weight: 800;
      color: var(--accent-green);
      margin-bottom: 1rem;
      font-family: 'JetBrains Mono', monospace;
    }

    .btn {
      width: 100%;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
    }
    .btn-purple { background: #9333ea; color: white; }
    .btn-purple:hover { background: #7e22ce; }
    .btn-red { background: #dc2626; color: white; }
    .btn-red:hover { background: #b91c1c; }

    .log-box {
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      border-radius: 10px;
      padding: 1rem;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      min-height: 120px;
      white-space: pre-wrap;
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
<body>
  <div class="container">
    <header>
      <span class="badge">Level 4 of 5 • Cross-Site Defenses</span>
      <h1>SameSite Cookies & CSRF Prevention</h1>
      <p class="subtitle">Understand the 3 SameSite modes and test simulated cross-site transfers live.</p>
    </header>

    <h2 style="font-size: 1.1rem; margin-bottom: 0.75rem;">1. Select Cookie Policy to Test:</h2>
    <div class="grid-3">
      <div class="policy-card active" id="cardLax" onclick="selectPolicy('lax')">
        <div class="policy-name">
          <span>SameSite=Lax</span>
          <span style="font-size: 0.75rem; color: var(--accent-green);">(Recommended)</span>
        </div>
        <div class="policy-desc">
          Blocks cross-site POST/PUT/AJAX requests. Allows safe top-level GET navigation clicks.
        </div>
      </div>

      <div class="policy-card" id="cardStrict" onclick="selectPolicy('strict')">
        <div class="policy-name">
          <span>SameSite=Strict</span>
          <span style="font-size: 0.75rem; color: var(--accent-blue);">(Max Privacy)</span>
        </div>
        <div class="policy-desc">
          Withholds cookie on ALL cross-site requests, even when clicking a link from an external website.
        </div>
      </div>

      <div class="policy-card" id="cardNone" onclick="selectPolicy('none')">
        <div class="policy-name">
          <span>SameSite=None</span>
          <span style="font-size: 0.75rem; color: var(--accent-red);">(Vulnerable)</span>
        </div>
        <div class="policy-desc">
          Sends cookie everywhere cross-site. Vulnerable to CSRF attacks unless paired with anti-CSRF tokens.
        </div>
      </div>
    </div>

    <div class="bank-vault-grid">
      <!-- Bank Account Vault -->
      <div class="card">
        <h2>🏦 Victim Bank Account</h2>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.5rem;">Current Account Balance:</div>
        <div class="balance-display" id="balanceDisplay">$10,000</div>
        
        <div style="display: flex; gap: 0.5rem; margin-top: 1rem;">
          <button class="btn btn-purple" onclick="setCookieWithPolicy()">Apply Selected Policy</button>
          <button class="btn" style="background: transparent; border: 1px solid var(--card-border); color: var(--text-muted);" onclick="resetBank()">Reset</button>
        </div>
      </div>

      <!-- Hacker CSRF Simulator -->
      <div class="card" style="border-color: rgba(248, 113, 113, 0.4);">
        <h2 style="color: var(--accent-red);">🦹 Evil Site CSRF Simulator</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem;">
          Simulates an attacker site attempting to execute an unauthorized $2,500 bank transfer.
        </p>

        <button class="btn btn-red" onclick="simulateAttack()">🚨 Trigger Cross-Site CSRF Attack</button>

        <div style="margin-top: 1rem;">
          <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.4rem;">Transfer Log / Attack Result:</div>
          <div class="log-box" id="attackLog">Awaiting test...</div>
        </div>
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-box">
      <span class="interview-badge">Senior Web Security Interview Question</span>
      <div class="interview-q">"Does SameSite=Lax completely eliminate the need for Anti-CSRF tokens?"</div>
      <div class="interview-a">
        <strong>The Model Answer:</strong>
        <ul>
          <li><strong>What SameSite=Lax protects:</strong> In all modern browsers, <code>SameSite: 'Lax'</code> is the default. It successfully prevents cross-origin <code>POST</code>, <code>PUT</code>, and <code>DELETE</code> forms from attaching your session cookie, which mitigates approximately 95% of CSRF attacks out of the box.</li>
          <li><strong>The Remaining Gap:</strong> <code>SameSite: 'Lax'</code> DOES send cookies on top-level <code>GET</code> requests (like following a link). If an application improperly uses <code>GET</code> requests to perform state-changing operations (e.g. <code>GET /api/delete-user?id=12</code>), an attacker can execute CSRF simply by embedding an <code>&lt;a href&gt;</code> tag or sending a phishing link.</li>
          <li><strong>Production Standard:</strong> Always use <strong>Defense-in-Depth</strong>:
            1. Ensure all state-mutating operations strictly use <code>POST/PUT/DELETE</code>.
            2. Configure <code>SameSite: 'Lax'</code> or <code>'Strict'</code>.
            3. Implement Anti-CSRF Synchronizer Tokens (or Double-Submit Cookie pattern) for high-risk actions (e.g., password changes, payments).</li>
        </ul>
      </div>
    </div>
  </div>

  <script>
    let currentPolicy = 'lax';

    function selectPolicy(policy) {
      currentPolicy = policy;
      ['lax', 'strict', 'none'].forEach(p => {
        const id = 'card' + p.charAt(0).toUpperCase() + p.slice(1);
        document.getElementById(id).classList.toggle('active', p === policy);
      });
    }

    async function setCookieWithPolicy() {
      const res = await fetch('/api/samesite/set-cookie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ policy: currentPolicy })
      });
      const data = await res.json();
      alert('Cookie successfully configured with policy: SameSite=' + currentPolicy.toUpperCase());
      updateAccount();
    }

    async function simulateAttack() {
      const log = document.getElementById('attackLog');
      log.textContent = 'Simulating cross-site POST form submission to /api/bank/transfer...';

      try {
        const res = await fetch('/api/bank/transfer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient: 'hacker_crypto_vault_666', amount: 2500 })
        });
        const data = await res.json();

        if (res.ok) {
          log.innerHTML = '<span style="color: #f87171; font-weight: bold;">🚨 VULNERABLE / EXECUTED!</span>\\n' + JSON.stringify(data, null, 2);
        } else {
          log.innerHTML = '<span style="color: #34d399; font-weight: bold;">🛡️ ATTACK BLOCKED!</span>\\n' + JSON.stringify(data, null, 2);
        }
        updateAccount();
      } catch (err) {
        log.textContent = 'Request error: ' + err.message;
      }
    }

    async function updateAccount() {
      const res = await fetch('/api/bank/account');
      const data = await res.json();
      document.getElementById('balanceDisplay').textContent = '$' + data.account.balance.toLocaleString();
    }

    async function resetBank() {
      await fetch('/api/bank/reset', { method: 'POST' });
      document.getElementById('attackLog').textContent = 'Account reset.';
      updateAccount();
    }

    // Initialize
    updateAccount();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🍪 LEVEL 4: SameSite Cookies & CSRF Defense`);
  console.log(`🚀 Server running on: http://localhost:${PORT}`);
  console.log(`======================================================\n`);
});
