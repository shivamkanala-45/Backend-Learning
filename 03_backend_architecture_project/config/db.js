const { Pool } = require('pg');
const path = require('path');

// Ensure environment variables are loaded
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
  max: 10,                  // Max number of clients in the pool
  idleTimeoutMillis: 30000, // How long a client is allowed to remain idle before being closed
  connectionTimeoutMillis: 2000, // How long to wait before timing out when connecting a new client
});

// Event listener for idle pool errors
pool.on('error', (err) => {
  console.error('❌ Unexpected error on idle PostgreSQL client:', err);
});

/**
 * Health check function to test database connectivity.
 */
const testConnection = async () => {
  try {
    const client = await pool.connect();
    console.log('✅ Connected successfully to PostgreSQL database pool!');
    client.release();
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    return false;
  }
};

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  testConnection,
};

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINES 7-16: Production-Grade Pool Configuration Options:
 * -----------------------------------------------------------------------------
 * • max: 10: Limits active concurrent database connections to 10 to prevent
 *   exhausting PostgreSQL backend server memory.
 * • idleTimeoutMillis: 30000: Closes idle database clients after 30 seconds of inactivity.
 * • connectionTimeoutMillis: 2000: Fails fast (2 seconds) instead of freezing requests
 *   if the database is down or unreachable.
 *
 * LINES 19-21: pool.on('error', (err) => { ... });
 * -----------------------------------------------------------------------------
 * • Catches unexpected network disconnects or background crashes occurring on idle
 *   pooled clients, preventing unhandled exceptions from crashing the Node.js process.
 *
 * LINES 26-36: const testConnection = async () => { ... };
 * -----------------------------------------------------------------------------
 * • Acquires a client from pool with pool.connect().
 * • ⚠️ client.release() is essential: Returns the borrowed connection back into
 *   the pool. If forgotten, connection leaks occur until no connections remain.
 *
 * LINES 38-42: module.exports = { ... };
 * -----------------------------------------------------------------------------
 * • Exports pool, testConnection, and a convenient helper query() method so other
 *   files can simply import and execute queries without managing client lifecycle manually.
 * =============================================================================
 */

