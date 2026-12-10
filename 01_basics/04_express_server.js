// -------------------------------------------------------------
// 🚀 04. Super Simple Express.js Server
// -------------------------------------------------------------

const express = require('express');
const app = express();
const PORT = 3000;

// 1. Main Route (Home Page)
app.get('/', (req, res) => {
  res.send('Hello World from Express Server!');
});

// 2. About Route
app.get('/about', (req, res) => {
  res.send('This is the About page!');
});

// 3. Start the Server
app.listen(PORT, () => {
  console.log(`🚀 Express server running on http://localhost:${PORT}`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: const express = require('express');
 * -----------------------------------------------------------------------------
 * • What it does: Imports the Express.js framework function from 'node_modules'.
 * • Why: Express abstracts away messy low-level HTTP boilerplate, providing clean
 *   methods for routing (app.get, app.post), middleware (app.use), and body parsing.
 *
 * LINE 6: const app = express();
 * -----------------------------------------------------------------------------
 * • What it does: Instantiates the Express application.
 * • 'app' is the central nerve system of your application where you define routes,
 *   attach middleware, and configure settings.
 *
 * LINE 7: const PORT = 3000;
 * -----------------------------------------------------------------------------
 * • What it does: Stores the TCP port number (3000) where the server will listen.
 *
 * LINE 10-12: app.get('/', (req, res) => { res.send('Hello World...'); });
 * -----------------------------------------------------------------------------
 * • What it does: Registers a route handler for HTTP GET requests matching root ('/').
 * • 'app.get()': Matches only GET requests (the default method used when you type a
 *   URL into a web browser address bar).
 * • 'res.send()': Automatically sets the appropriate 'Content-Type' header (text/html)
 *   and status code (200 OK), sends the response string, and ends the response cycle.
 *
 * LINE 15-17: app.get('/about', (req, res) => { res.send('This is the About page!'); });
 * -----------------------------------------------------------------------------
 * • What it does: Registers an additional GET endpoint at path '/about'.
 * • Notice how simple routing is in Express compared to native http if/else blocks!
 *
 * LINE 20-22: app.listen(PORT, () => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Boots the server and begins listening for HTTP requests on port 3000.
 * =============================================================================
 */

