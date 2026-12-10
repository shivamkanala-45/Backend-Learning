const path = require('path');
// Load environment variables before anything else
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { testConnection, pool } = require('./config/db');
const loggerMiddleware = require('./middlewares/loggerMiddleware');
const { errorMiddleware, notFoundHandler } = require('./middlewares/errorMiddleware');

const taskRoutes = require('./routes/taskRoutes');
const statsRoutes = require('./routes/statsRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Application-level Core Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(loggerMiddleware);

// 2. Serve Static Frontend Test Dashboard
app.use(express.static(path.join(__dirname, 'public')));

// 3. API V1 Routers
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/v1/stats', statsRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// 4. Handle 404 Route Not Found
app.use(notFoundHandler);

// 5. Global Centralized Error Handling Middleware
app.use(errorMiddleware);

// 6. Start Server after verifying DB connection
async function startServer() {
  const isDbConnected = await testConnection();

  if (!isDbConnected) {
    console.warn('⚠️ Server is starting, but PostgreSQL DB connection was not established.');
    console.warn('💡 Tip: Make sure PostgreSQL service is running and credentials in .env are correct.');
  }

  const server = app.listen(PORT, () => {
    console.log(`
============================================================
🚀 PRODUCTION BACKEND ARCHITECTURE SERVER STARTED!
============================================================
📡 URL: http://localhost:${PORT}
🖥️ Dashboard: http://localhost:${PORT}
🔍 REST API: http://localhost:${PORT}/api/v1/tasks
📊 Stats API: http://localhost:${PORT}/api/v1/stats
============================================================
    `);
  });

  // Graceful shutdown handling
  const shutdown = async (signal) => {
    console.log(`\n🛑 ${signal} received. Closing HTTP server and PostgreSQL pool...`);
    server.close(async () => {
      console.log('✅ HTTP server closed.');
      await pool.end();
      console.log('✅ PostgreSQL connection pool closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-3: Environment Variable Initialization
 * -----------------------------------------------------------------------------
 * • path.resolve(__dirname, '.env') explicitly resolves the .env configuration file
 *   before any other modules or database connection pools are loaded.
 *
 * LINE 5-11: Module Imports & Sub-systems
 * -----------------------------------------------------------------------------
 * • express: Express web framework.
 * • { testConnection, pool }: Database pool and healthcheck function from config/db.js.
 * • loggerMiddleware: Custom request logging middleware.
 * • { errorMiddleware, notFoundHandler }: Centralized global error and 404 handlers.
 * • taskRoutes & statsRoutes: Modular express.Router() instances grouping resource paths.
 *
 * LINE 17-19: Application-Level Middlewares
 * -----------------------------------------------------------------------------
 * • express.json(): Parses application/json request bodies.
 * • express.urlencoded({ extended: true }): Parses URL-encoded form submissions.
 * • loggerMiddleware: Records HTTP method, URL, and processing time for every request.
 *
 * LINE 22: app.use(express.static(path.join(__dirname, 'public')));
 * -----------------------------------------------------------------------------
 * • Serves static assets (HTML, CSS, JavaScript) from the public/ directory.
 *
 * LINE 25-26: Modular API Routing (/api/v1/...)
 * -----------------------------------------------------------------------------
 * • Mounts taskRoutes at '/api/v1/tasks' and statsRoutes at '/api/v1/stats'.
 *   Versioning routes with /api/v1 allows seamless upgrades in the future.
 *
 * LINE 29-35: app.get('/health', ...)
 * -----------------------------------------------------------------------------
 * • Healthcheck route for monitoring services (Docker, Kubernetes, load balancers).
 *
 * LINE 38-41: 404 & Global Error Handling (Order is Crucial!)
 * -----------------------------------------------------------------------------
 * • notFoundHandler: Catches any request that didn't match an existing route and triggers 404.
 * • errorMiddleware: Registered LAST with (err, req, res, next) signature to catch
 *   any uncaught errors forwarded via next(err).
 *
 * LINE 44-78: async function startServer() & Graceful Shutdown
 * -----------------------------------------------------------------------------
 * • Verifies PostgreSQL connectivity before accepting requests.
 * • Graceful Shutdown: Listens to OS termination signals ('SIGINT', 'SIGTERM').
 *   When the server is stopped (e.g. Ctrl+C), it finishes active HTTP requests,
 *   safely drains the database connection pool (pool.end()), and exits cleanly.
 * =============================================================================
 */

