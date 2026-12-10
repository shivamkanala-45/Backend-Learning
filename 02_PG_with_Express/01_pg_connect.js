const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure PostgreSQL connection pool from environment variables
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// Helper function to test database connection on server startup
async function connectDB() {
  try {
    const res = await pool.query('SELECT NOW()');
    console.log('✅ Connected to PostgreSQL successfully at:', res.rows[0].now);
  } catch (err) {
    console.error('❌ PostgreSQL connection error:', err.message);
  }
}

// Route 1: Root route (http://localhost:3000/) - Welcome message
app.get('/', (req, res) => {
  res.send('👋 Welcome to the Express & PostgreSQL Backend API!');
});

// Route 2: GET route (http://localhost:3000/get) - Fetch DB connection status & time
app.get('/get', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      success: true,
      message: 'Database is connected!',
      time: result.rows[0].now,
    });
    console.log(result);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Database connection failed',
      error: err.message,
    });
  }
});

// Start Express server and connect to PostgreSQL
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  connectDB();
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-2: Path and Dotenv configuration
 * -----------------------------------------------------------------------------
 * • path.resolve(__dirname, '.env'): Explicitly points to the '.env' file located
 *   inside the current directory (02_PG_with_Express/.env), ensuring configuration
 *   is found regardless of where you execute the node command from.
 *
 * LINE 4-5: Imports
 * -----------------------------------------------------------------------------
 * • express: The HTTP framework.
 * • { Pool } from 'pg': Destructures the Pool class from 'node-postgres' (pg).
 *   Why use a Connection Pool instead of a single Client?
 *   A Pool maintains a re-usable cache of database connections. Multiple incoming
 *   HTTP requests can borrow an active connection concurrently, execute their query,
 *   and return it to the pool, providing high throughput and preventing connection starvation.
 *
 * LINES 11-17: const pool = new Pool({ ... });
 * -----------------------------------------------------------------------------
 * • Initializes the PostgreSQL connection pool with connection credentials:
 *     - user: PostgreSQL username (default 'postgres')
 *     - host: Database server address ('localhost')
 *     - database: Target database name
 *     - password: User's database password from .env
 *     - port: Default PostgreSQL port is 5432
 *
 * LINES 20-27: async function connectDB() { ... }
 * -----------------------------------------------------------------------------
 * • A diagnostic boot function.
 * • pool.query('SELECT NOW()'): Sends a fast built-in SQL query asking the PostgreSQL
 *   engine for its current server timestamp.
 * • try/catch: Gracefully catches and logs connection failures (e.g., incorrect password
 *   or PostgreSQL service not running) without immediately crashing the script.
 *
 * LINES 30-32: app.get('/', ...)
 * -----------------------------------------------------------------------------
 * • Basic healthcheck landing route returning a simple welcome text.
 *
 * LINES 35-50: app.get('/get', async (req, res) => { ... })
 * -----------------------------------------------------------------------------
 * • Notice 'async (req, res)': Database queries are asynchronous operations returning Promises.
 * • await pool.query('SELECT NOW()'): Pauses function execution until PostgreSQL responds.
 * • res.json(...): Sends back JSON with result.rows[0].now (PostgreSQL returns query
 *   results in a 'rows' array).
 * • HTTP 500 Internal Server Error: Returned if the database query fails.
 *
 * LINES 53-56: app.listen(PORT, ...)
 * -----------------------------------------------------------------------------
 * • Starts the Express server and invokes connectDB() to verify database connectivity.
 * =============================================================================
 */

