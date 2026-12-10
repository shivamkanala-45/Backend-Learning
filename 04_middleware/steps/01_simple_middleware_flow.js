// =============================================================================
// 🟢 LEVEL 1: Middleware Fundamentals & The Execution Pipeline
// =============================================================================
//
// 🧠 WHAT IS A MIDDLEWARE?
// -----------------------------------------------------------------------------
// Think of an Express server like an Airport:
//   1. PASSENGER (Client Request) arrives at the terminal.
//   2. CHECKPOINT 1 (ID Verification): Security guard checks your ticket.
//   3. CHECKPOINT 2 (Baggage Scan): Your bag is scanned and stamped.
//   4. GATE (Route Handler): You finally board the airplane and receive service.
//
// In Express, a Middleware is a function that sits IN THE MIDDLE between the
// incoming request and the final route handler!
//
// 🔍 THE 3 PARAMETERS OF EVERY MIDDLEWARE:
// -----------------------------------------------------------------------------
// function myMiddleware(req, res, next) { ... }
//   1. `req`  -> The incoming HTTP Request object (method, URL, headers, body).
//   2. `res`  -> The outgoing HTTP Response object (send, json, status).
//   3. `next` -> A callback function you MUST call to pass control to the NEXT
//                middleware in line.
//
// ⚠️ THE MOST COMMON JUNIOR MISTAKE:
// If you forget to call `next()`, Express freezes! The request hangs indefinitely
// until the browser times out.
//
// 💡 THE POWER OF MUTATING `req`:
// Because the EXACT SAME `req` object travels down the entire pipeline, any
// middleware can attach new properties to `req` (e.g. `req.user`, `req.startTime`,
// `req.requestId`), and all downstream handlers can read them!
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 4001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-memory request log history for the visual dashboard
const pipelineExecutionLogs = [];

// -----------------------------------------------------------------------------
// 1. Middleware #1: Request Timestamp & Correlation ID Generator
// -----------------------------------------------------------------------------
function requestIdAndTimer(req, res, next) {
  // Generate a unique ID for this request
  req.requestId = 'req_' + Math.random().toString(36).substring(2, 9);
  req.startTime = Date.now();

  pipelineExecutionLogs.push({
    id: req.requestId,
    step: '1. RequestId & Timer Middleware',
    message: `Assigned ID [${req.requestId}] at ${new Date(req.startTime).toLocaleTimeString()}`
  });

  // Pass control to the next checkpoint!
  next();
}

// -----------------------------------------------------------------------------
// 2. Middleware #2: Request Logger with Latency Tracking
// -----------------------------------------------------------------------------
function requestLogger(req, res, next) {
  const method = req.method;
  const url = req.url;

  // Listen to response 'finish' event to calculate exact response duration
  res.on('finish', () => {
    const duration = Date.now() - req.startTime;
    console.log(`[LOG] 📢 [${req.requestId}] ${method} ${url} -> Status ${res.statusCode} (${duration}ms)`);
  });

  pipelineExecutionLogs.push({
    id: req.requestId,
    step: '2. Request Logger Middleware',
    message: `Logged ${method} ${url}. Ready to advance.`
  });

  next();
}

// -----------------------------------------------------------------------------
// 3. Middleware #3: Client Header Inspector (Simulated User-Agent Check)
// -----------------------------------------------------------------------------
function clientInspector(req, res, next) {
  req.clientType = req.headers['user-agent'] ? 'Browser/Client' : 'API Tool';

  pipelineExecutionLogs.push({
    id: req.requestId,
    step: '3. Client Inspector Middleware',
    message: `Detected client: ${req.clientType}`
  });

  next();
}

// Register application-level middlewares in sequential order
app.use(requestIdAndTimer);
app.use(requestLogger);
app.use(clientInspector);

// -----------------------------------------------------------------------------
// 4. API Endpoints
// -----------------------------------------------------------------------------

// Normal route that completes the pipeline
app.get('/api/data/greeting', (req, res) => {
  // By the time this runs, all 3 middlewares have enriched req!
  res.json({
    success: true,
    message: 'Hello from the final route handler!',
    pipelineMetadata: {
      assignedRequestId: req.requestId,
      processedInMs: Date.now() - req.startTime,
      detectedClient: req.clientType
    }
  });
});

// A route that intentionally forgets next() to show the bug!
app.get('/api/test/hanging-route', (req, res, next) => {
  // ⚠️ SIMULATING THE "FORGOT NEXT()" MISTAKE:
  // Neither next() nor res.send() is called! The request freezes here!
  console.warn(`[WARNING] Client requested /api/test/hanging-route. Neither next() nor res.send() called!`);
  // (We do nothing. The request will spin indefinitely)
});

// Fetch recent pipeline logs for the UI
app.get('/api/pipeline/logs', (req, res) => {
  res.json(pipelineExecutionLogs.slice(-15).reverse());
});

// Clear logs
app.post('/api/pipeline/clear', (req, res) => {
  pipelineExecutionLogs.length = 0;
  res.json({ success: true, message: 'Logs cleared' });
});

// -----------------------------------------------------------------------------
// 5. Interactive Visual Frontend
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Level 1: Express Middleware Pipeline</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: #1f2937;
      --primary: #10b981;
      --primary-hover: #059669;
      --accent: #38bdf8;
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
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.3);
      margin-bottom: 12px;
    }
    h1 {
      font-size: 2.2rem;
      font-weight: 800;
      background: linear-gradient(135deg, #34d399, #38bdf8);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }
    p.lead { color: var(--text-muted); font-size: 1.05rem; margin-bottom: 24px; }

    /* Pipeline Step Diagram */
    .pipeline-diagram {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 24px;
      overflow-x: auto;
    }
    .pipe-step {
      background: #1f2937;
      border: 1px solid #374151;
      border-radius: 10px;
      padding: 12px 16px;
      text-align: center;
      min-width: 150px;
      position: relative;
    }
    .pipe-step.active {
      border-color: var(--primary);
      box-shadow: 0 0 15px rgba(16, 185, 129, 0.3);
    }
    .pipe-step strong { display: block; font-size: 0.9rem; margin-bottom: 4px; color: var(--text); }
    .pipe-step span { font-size: 0.75rem; color: var(--text-muted); }
    .arrow { color: #64748b; font-size: 1.3rem; font-weight: bold; }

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
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    button {
      padding: 11px 18px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s;
      width: 100%;
    }
    button.primary { background: var(--primary); color: #000; }
    button.primary:hover { background: var(--primary-hover); }
    button.danger { background: var(--rose); color: white; }
    button.danger:hover { background: #dc2626; }
    button.secondary { background: #1f2937; color: var(--text); border: 1px solid var(--border); }
    button.secondary:hover { background: #374151; }

    .terminal-box {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      color: #38bdf8;
      max-height: 240px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
      margin-top: 14px;
    }

    .log-item {
      padding: 8px 12px;
      border-bottom: 1px solid #1f2937;
      font-size: 0.85rem;
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .log-item:last-child { border-bottom: none; }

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
    <span class="badge">Level 1: Core Fundamentals</span>
    <h1>Express Middleware Execution Pipeline</h1>
    <p class="lead">Discover how Express routes requests through sequential checkpoints, mutates <code>req</code>, and why <code>next()</code> is critical.</p>

    <!-- Visual Pipeline -->
    <div class="pipeline-diagram">
      <div class="pipe-step" id="step0">
        <strong>🌐 Client Request</strong>
        <span>GET /api/data</span>
      </div>
      <div class="arrow">➔</div>
      <div class="pipe-step" id="step1">
        <strong>1. ID & Timer</strong>
        <span>Attaches req.requestId</span>
      </div>
      <div class="arrow">➔</div>
      <div class="pipe-step" id="step2">
        <strong>2. Request Logger</strong>
        <span>Tracks Latency</span>
      </div>
      <div class="arrow">➔</div>
      <div class="pipe-step" id="step3">
        <strong>3. Inspector</strong>
        <span>Checks User-Agent</span>
      </div>
      <div class="arrow">➔</div>
      <div class="pipe-step" id="step4">
        <strong>🏁 Route Handler</strong>
        <span>res.json() sent!</span>
      </div>
    </div>

    <div class="grid">
      <!-- Card 1: Trigger Pipeline -->
      <div class="card">
        <h2><span>🚀</span> 1. Trigger Full Pipeline</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Send an HTTP GET request that flows smoothly through all 3 middlewares and hits the final route handler:
        </p>
        <button class="primary" onclick="sendNormalRequest()">Send Valid Request (next() called)</button>
        <div class="terminal-box" id="normalOutput">// Click above to trigger request...</div>
      </div>

      <!-- Card 2: Test What Happens When next() is Forgotten -->
      <div class="card">
        <h2><span>⚠️</span> 2. The "Forgot next()" Bug</h2>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 14px;">
          Test an endpoint that fails to call <code>next()</code> or <code>res.send()</code>. Notice the client hangs!
        </p>
        <button class="danger" onclick="sendHangingRequest()">💥 Send Request with Forgotten next()</button>
        <div class="terminal-box" id="hangOutput">// Click above to see timeout simulation...</div>
      </div>
    </div>

    <!-- Live Execution Logs -->
    <div class="card" style="margin-bottom: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h2><span>📜</span> Live Pipeline Execution Checkpoint Logs</h2>
        <button class="secondary" style="width: auto; padding: 6px 12px; font-size: 0.8rem;" onclick="clearLogs()">Clear Logs</button>
      </div>
      <div id="logsContainer" style="background: #050811; border: 1px solid var(--border); border-radius: 10px; max-height: 220px; overflow-y: auto;">
        <!-- Logs populated dynamically -->
      </div>
    </div>

    <!-- Interview Question -->
    <div class="interview-card">
      <h3><span>🎤</span> Interview Gold: Explaining Middleware in Express:</h3>
      <p><strong>Question:</strong> "What is middleware in Express, what are its 3 parameters, and what happens if you don't call next()?"</p>
      <p style="color: #cbd5e1; font-size: 0.92rem;">
        <strong>Your Answer:</strong> "A middleware is a function with access to the request object (<code>req</code>), the response object (<code>res</code>), and the next middleware function in the application’s request-response cycle (<code>next</code>). Middlewares can execute code, modify <code>req</code> and <code>res</code> (such as attaching <code>req.user</code> or <code>req.startTime</code>), and end the cycle with <code>res.send()</code>. If a middleware does not end the request-response cycle, it <strong>must</strong> call <code>next()</code> to pass control to the next handler; otherwise, the request will hang indefinitely and the client will time out."
      </p>
    </div>
  </div>

  <script>
    async function sendNormalRequest() {
      highlightStep(1);
      const res = await fetch('/api/data/greeting');
      const data = await res.json();
      highlightStep(4);
      document.getElementById('normalOutput').innerText = JSON.stringify(data, null, 2);
      fetchLogs();
    }

    async function sendHangingRequest() {
      document.getElementById('hangOutput').innerText = '⏳ Request sent... Waiting for response...\\n(Notice the server never responded because next() was not called!)';
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      try {
        await fetch('/api/test/hanging-route', { signal: controller.signal });
      } catch (err) {
        document.getElementById('hangOutput').innerText = 
          '❌ CLIENT TIMEOUT / ABORTED!\\n' +
          'Reason: The middleware forgot to call next() or send a response!\\n' +
          'This causes browser memory leaks and user frustration.';
      }
    }

    async function fetchLogs() {
      const res = await fetch('/api/pipeline/logs');
      const logs = await res.json();
      const container = document.getElementById('logsContainer');
      container.innerHTML = '';
      if (logs.length === 0) {
        container.innerHTML = '<div style="padding: 12px; color: var(--text-muted);">No logs yet. Click "Send Valid Request" above!</div>';
        return;
      }
      logs.forEach(l => {
        const div = document.createElement('div');
        div.className = 'log-item';
        div.innerHTML = '<strong style="color: #34d399;">' + l.step + '</strong> <span style="color: #94a3b8;">' + l.message + '</span>';
        container.appendChild(div);
      });
    }

    async function clearLogs() {
      await fetch('/api/pipeline/clear', { method: 'POST' });
      fetchLogs();
    }

    function highlightStep(stepNum) {
      for (let i = 0; i <= 4; i++) {
        const el = document.getElementById('step' + i);
        if (el) el.classList.remove('active');
      }
      const activeEl = document.getElementById('step' + stepNum);
      if (activeEl) activeEl.classList.add('active');
    }

    fetchLogs();
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// 6. Start Server
// -----------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🟢 LEVEL 1: Middleware Fundamentals Server`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`👉 Open in browser to test sequential execution and next()`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app };
