// -------------------------------------------------------------
// 🚀 02. Simple Native HTTP Server (Built-in 'http' module)
// -------------------------------------------------------------

const http = require('http');

const PORT = 3000;

// Create an HTTP server using Node's native built-in 'http' module
const server = http.createServer((req, res) => {
  // Log incoming request details in console
  console.log(`[${new Date().toLocaleTimeString()}] Received request for URL: ${req.url}`);

  // 1. Set response HTTP headers (Status 200 OK, Content-Type HTML)
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });

  // 2. Send the HTTP response body back to the client/browser
  res.end(`
    <div style="font-family: sans-serif; text-align: center; padding: 50px;">
      <h1 style="color: #2563EB;">🚀 Hello World from your Native Node.js Server!</h1>
      <p style="color: #4B5563; font-size: 18px;">
        This server is built using Node.js native <strong>http</strong> module without any external libraries.
      </p>
      <p>Requested Path: <code>${req.url}</code></p>
    </div>
  `);
});

// Start listening for incoming connections on port 3000
server.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Native HTTP server is running at http://localhost:${PORT}`);
  console.log(`Press Ctrl+C in terminal to stop the server.`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: const http = require('http');
 * -----------------------------------------------------------------------------
 * • What it does: Imports Node.js's native 'http' module.
 * • Why: Before libraries like Express existed, Node.js provided the built-in 'http'
 *   module to create web servers, parse raw network packets, handle TCP connections,
 *   and emit HTTP request/response events.
 *
 * LINE 7: const PORT = 3000;
 * -----------------------------------------------------------------------------
 * • What it does: Sets the listening port to 3000.
 * • Why: A designated port number tells the operating system where to route incoming
 *   web traffic directed to this specific process.
 *
 * LINE 10: const server = http.createServer((req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Creates an HTTP server instance and registers a callback function
 *   (the request listener) that fires EVERY time a client makes an HTTP request.
 * • Parameters:
 *     1. req (http.IncomingMessage): An event-driven stream representing the request.
 *        Contains headers, method, URL, and raw incoming body chunks.
 *     2. res (http.ServerResponse): A writable stream used to construct and send the
 *        HTTP response back to the client.
 *
 * LINE 12: console.log(`[${new Date().toLocaleTimeString()}] Received request for URL: ${req.url}`);
 * -----------------------------------------------------------------------------
 * • What it does: Logs every incoming request's timestamp and requested URL path.
 * • Note: When a browser visits a page, it often makes TWO requests: one for the
 *   page URL (e.g., '/') and another automatically for '/favicon.ico'.
 *
 * LINE 15: res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
 * -----------------------------------------------------------------------------
 * • What it does: Sends HTTP response status code and headers to the client.
 * • Status Code 200: Tells the browser "OK - Request was successful".
 * • Header 'Content-Type': 'text/html': Informs the browser that the incoming body
 *   contains HTML, so the browser should render it as a visual webpage instead of
 *   plain text or raw download.
 * • 'charset=utf-8': Ensures international characters and emojis (🚀) render correctly.
 *
 * LINE 18-26: res.end(`...`);
 * -----------------------------------------------------------------------------
 * • What it does: Sends the response body content (HTML string) and signals to the
 *   server that all headers and body have been sent; the message is complete!
 * • ⚠️ Critical Rule: In native Node http, you MUST call res.end() to finish the response.
 *   If you don't, the client browser will keep waiting forever.
 *
 * LINE 30-35: server.listen(PORT, () => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Starts the server and begins listening for incoming connections
 *   on the designated port (3000).
 * • Callback: Executes once the operating system assigns the port and the server is
 *   live and ready to accept traffic.
 * =============================================================================
 */

