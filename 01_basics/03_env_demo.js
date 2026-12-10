// -------------------------------------------------------------
// 🚀 03. HTTP Server Powered by Environment Variables (.env)
// -------------------------------------------------------------

const http = require('http');

// 1. Read environment variables from process.env with fallback defaults
const PORT = process.env.PORT || 4000;
const APP_NAME = process.env.APP_NAME || 'Default Node Application';
const SECRET_KEY = process.env.SECRET_API_KEY || 'No secret key set!';
const DB_URL = process.env.DATABASE_URL || 'mongodb://localhost:27017/default_db';
const ENV_MODE = process.env.NODE_ENV || 'development';

// 2. Create HTTP Server using the environment variables
const server = http.createServer((req, res) => {
  console.log(`[${new Date().toLocaleTimeString()}] Request received for: ${req.url}`);

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`
    <div style="font-family: sans-serif; padding: 40px; max-width: 600px; margin: 0 auto; line-height: 1.6;">
      <h1 style="color: #4F46E5;">🔑 ${APP_NAME}</h1>
      <p style="color: #4B5563; font-size: 16px;">
        This server dynamically loaded its configuration from the <code>.env</code> file!
      </p>
      
      <div style="background: #F3F4F6; padding: 20px; border-radius: 8px; border-left: 4px solid #4F46E5;">
        <h3 style="margin-top: 0;">Loaded Environment Variables:</h3>
        <ul>
          <li><strong>PORT:</strong> <code>${PORT}</code></li>
          <li><strong>APP_NAME:</strong> <code>${APP_NAME}</code></li>
          <li><strong>SECRET_API_KEY:</strong> <code>${SECRET_KEY}</code></li>
          <li><strong>DATABASE_URL:</strong> <code>${DB_URL}</code></li>
          <li><strong>NODE_ENV:</strong> <code>${ENV_MODE}</code></li>
        </ul>
      </div>
    </div>
  `);
});

// 3. Start listening on the port specified in .env
server.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 ${APP_NAME} Server is Running!`);
  console.log(`Listening on Port: ${PORT}`);
  console.log(`URL              : http://localhost:${PORT}`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: const http = require('http');
 * -----------------------------------------------------------------------------
 * • What it does: Loads the built-in HTTP module to create the web server.
 *
 * LINES 8-12: const PORT = process.env.PORT || 4000; ...
 * -----------------------------------------------------------------------------
 * • What process.env is: A global object provided by Node.js that holds all system
 *   and injected environment variables as key-value pairs (strings).
 * • Why use .env variables?
 *     1. Security: Never hardcode database passwords or secret API keys in code
 *        committed to Git.
 *     2. Flexibility: You can deploy the same code to Development, Staging, and
 *        Production, and each environment simply provides its own .env values.
 * • The Fallback Pattern (|| default):
 *     If process.env.PORT is undefined (e.g. no .env file loaded), JavaScript's
 *     logical OR operator evaluates the right side (4000) as the default fallback.
 *
 * LINE 15: const server = http.createServer((req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Creates the server and registers the request handler callback.
 *
 * LINE 18: res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
 * -----------------------------------------------------------------------------
 * • What it does: Sends HTTP status 200 (Success) and informs the browser to render
 *   the response as UTF-8 encoded HTML.
 *
 * LINES 19-37: res.end(`...`);
 * -----------------------------------------------------------------------------
 * • What it does: Sends an HTML template displaying the loaded configuration values
 *   and completes the HTTP response cycle.
 * • Security Note in Real Projects: While displayed here for learning/debugging,
 *   NEVER expose secret keys (SECRET_KEY or DB passwords) in a public webpage!
 *
 * LINES 41-47: server.listen(PORT, () => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Binds the server to the dynamically configured PORT (4000 or from .env)
 *   and logs a formatted confirmation message to the console.
 * =============================================================================
 */

