// =============================================================================
// 🛡️ What is a Middleware in Express?
// =============================================================================
// Think of middleware like a "security guard" or "checkpoint" at a gate.
// Whenever a user makes a request to your server, the request passes through
// the middleware FIRST before reaching your route handler (like app.get).
//
// A middleware function always receives 3 arguments:
//   1. req  -> The incoming request object
//   2. res  -> The outgoing response object
//   3. next -> A function you MUST call to pass control to the next step!
//              (If you forget next(), the request will just hang forever!)
// =============================================================================

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// -----------------------------------------------------------------------------
// 1. Define the Simplest Middleware Function
// -----------------------------------------------------------------------------
function simpleLogger(req, res, next) {
  // This code runs on EVERY incoming request before any route handler!
  console.log(`[LOG] 📢 New Request: ${req.method} ${req.url} at ${new Date().toLocaleTimeString()}`);

  // You can also attach custom data to 'req' for later route handlers to use:
  req.requestReceivedAt = Date.now();

  // ⚠️ CRITICAL: Call next() to pass control to the next middleware or route handler!
  // If you forget this, the browser will keep loading and time out.
  next();
}

// -----------------------------------------------------------------------------
// 2. Register the Middleware with app.use()
// -----------------------------------------------------------------------------
// app.use() tells Express: "Run this middleware for ALL routes and ALL HTTP methods!"
app.use(simpleLogger);

// -----------------------------------------------------------------------------
// 3. Define Route Handlers
// -----------------------------------------------------------------------------
// Notice: By the time this handler runs, 'simpleLogger' has already executed!
app.get('/', (req, res) => {
  res.send(`
    <h1>Hello from Home Page!</h1>
    <p>Middleware already logged this request in your terminal.</p>
  `);
});

app.get('/about', (req, res) => {
  res.send(`
    <h1>About Page</h1>
    <p>Check your terminal to see the log for /about!</p>
  `);
});

// -----------------------------------------------------------------------------
// 4. Start the Server
// -----------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`💡 Try opening http://localhost:${PORT} or http://localhost:${PORT}/about in your browser`);
  console.log(`👀 Watch the terminal to see the middleware log every single request!`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 15: const express = require('express');
 * -----------------------------------------------------------------------------
 * • What it does: Imports the 'express' package from your node_modules folder.
 * • Why: 'express' is a function/object that gives us tools to build web servers,
 *   manage routing, and set up middlewares easily without raw HTTP boilerplate.
 *
 * LINE 16: const app = express();
 * -----------------------------------------------------------------------------
 * • What it does: Calls the express() function to create an Express application instance.
 * • Why: 'app' is the core central object representing our server. We use 'app'
 *   to register middlewares (app.use), create routes (app.get), and start
 *   the server (app.listen).
 *
 * LINE 17: const PORT = 3000;
 * -----------------------------------------------------------------------------
 * • What it does: Defines a constant variable storing the network port number (3000).
 * • Why: A port is like a specific door or channel on your computer (localhost).
 *   When users visit http://localhost:3000, their traffic enters through this door.
 *
 * LINE 22: function simpleLogger(req, res, next) {
 * -----------------------------------------------------------------------------
 * • What it does: Declares a custom middleware function named 'simpleLogger'.
 * • The 3 Parameters Explained:
 *     1. req (Request Object): Contains all data sent by the client (browser/Postman),
 *        such as HTTP method (GET, POST), URL path (/about), headers, query params,
 *        and body payload.
 *     2. res (Response Object): Contains methods used to send data back to the
 *        client (e.g., res.send(), res.json(), res.status()).
 *     3. next (Next Function): A callback pointer provided by Express. When you
 *        execute next(), Express moves forward to the NEXT middleware or route
 *        handler in the execution pipeline.
 *
 * LINE 24: console.log(`[LOG] 📢 New Request: ${req.method} ${req.url} ...`);
 * -----------------------------------------------------------------------------
 * • What it does: Prints details about the incoming request to the server terminal.
 * • Details printed:
 *     - req.method: The HTTP verb used (e.g., 'GET', 'POST', 'DELETE').
 *     - req.url: The URL path visited (e.g., '/', '/about').
 *     - new Date().toLocaleTimeString(): Formatted current system time.
 * • Why: This gives server administrators real-time visibility into who is visiting
 *   what endpoints and when.
 *
 * LINE 27: req.requestReceivedAt = Date.now();
 * -----------------------------------------------------------------------------
 * • What it does: Modifies the 'req' object by adding a custom property named
 *   'requestReceivedAt' containing the current Unix timestamp in milliseconds.
 * • Why this is powerful: In Express, the EXACT SAME 'req' object travels from
 *   middleware to middleware to the final route handler! Any property you attach
 *   here can be read inside app.get('/', (req, res) => { ... req.requestReceivedAt }).
 *   This is commonly used to attach decoded authentication tokens (e.g., req.user).
 *
 * LINE 31: next();
 * -----------------------------------------------------------------------------
 * • What it does: Signals Express to pass control to the NEXT function in the chain.
 * • ⚠️ WHY THIS IS CRITICAL:
 *   Express does NOT automatically move forward. If you forget to write next(),
 *   the server gets stuck inside this middleware. The browser will keep spinning,
 *   waiting for a response until it eventually times out with an error!
 *
 * LINE 38: app.use(simpleLogger);
 * -----------------------------------------------------------------------------
 * • What it does: Registers 'simpleLogger' as an APPLICATION-LEVEL middleware.
 * • Why: 'app.use()' tells Express: "Every time ANY incoming HTTP request arrives,
 *   run this middleware function BEFORE checking matching route paths."
 * • Order Matters: Middlewares execute in the EXACT order they are registered with
 *   app.use(). Because this is placed before app.get('/'), it runs before the routes.
 *
 * LINE 44-49: app.get('/', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Defines a Route Handler for HTTP GET requests targeting the root path '/'.
 * • Parameters:
 *     - '/': The route path (home page).
 *     - (req, res) => { ... }: The handler function that executes only when the client
 *       requests GET '/'.
 * • res.send(...): Sends an HTML string response back to the client's browser with
 *   an automatic 200 OK status code and closes the HTTP connection.
 *
 * LINE 51-56: app.get('/about', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Defines another Route Handler for HTTP GET requests to '/about'.
 * • Flow: When a user visits '/about', 'simpleLogger' executes first (printing the log),
 *   calls next(), and then this handler runs and sends the about page HTML.
 *
 * LINE 61-65: app.listen(PORT, () => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Binds and listens for incoming network connections on port 3000.
 * • The Callback: Runs once the server is successfully booted and ready to receive requests.
 * • console.log(...): Informs the developer that the server is active, shows the URL,
 *   and provides testing instructions.
 *
 * =============================================================================
 * 🔄 SUMMARY: THE COMPLETE REQUEST LIFECYCLE FLOW
 * =============================================================================
 *
 *   [Client Browser: visits http://localhost:3000/about]
 *                         │
 *                         ▼
 *         1. Request hits Express Server
 *                         │
 *                         ▼
 *         2. Passes through simpleLogger()
 *            - Logs "[LOG] 📢 New Request: GET /about"
 *            - Attaches req.requestReceivedAt = Date.now()
 *            - Calls next()  ───► Passes control!
 *                         │
 *                         ▼
 *         3. Express matches Route Handler: app.get('/about')
 *            - Executes res.send(...)
 *                         │
 *                         ▼
 *   [Client Browser: Receives HTML Response and renders page!]
 * =============================================================================
 */

