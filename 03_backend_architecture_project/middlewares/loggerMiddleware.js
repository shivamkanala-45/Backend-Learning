/**
 * Custom request logging middleware.
 * Tracks HTTP method, route path, status code, and execution duration in milliseconds.
 */
const loggerMiddleware = (req, res, next) => {
  const start = Date.now();
  const { method, originalUrl } = req;

  // Listen to response finish event
  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusCode = res.statusCode;
    const logSymbol = statusCode >= 400 ? '❌' : '⚡';

    console.log(
      `${logSymbol} [${new Date().toISOString()}] ${method} ${originalUrl} ${statusCode} - ${duration}ms`
    );
  });

  next();
};

module.exports = loggerMiddleware;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: const loggerMiddleware = (req, res, next) => { ... };
 * -----------------------------------------------------------------------------
 * • Defines standard Express middleware accepting (req, res, next).
 *
 * LINE 6: const start = Date.now();
 * -----------------------------------------------------------------------------
 * • Captures the exact millisecond timestamp when the HTTP request first arrives at the server.
 *
 * LINE 7: const { method, originalUrl } = req;
 * -----------------------------------------------------------------------------
 * • Extracts the HTTP method (GET, POST, etc.) and original requested URL path.
 *
 * LINE 10-18: res.on('finish', () => { ... });
 * -----------------------------------------------------------------------------
 * • Event Listener: In Express, response headers and status codes aren't finalized
 *   until after the route handler finishes executing.
 * • The 'finish' event is emitted by Node's internal HTTP engine when the last byte
 *   of response data has been sent to the client.
 * • duration: Date.now() - start gives the exact processing latency in milliseconds.
 * • logSymbol: Prints '❌' for errors (status >= 400) and '⚡' for successful responses.
 *
 * LINE 20: next();
 * -----------------------------------------------------------------------------
 * • Continues down the middleware pipeline immediately without blocking the request!
 * =============================================================================
 */

