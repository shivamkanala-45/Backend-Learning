const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure PostgreSQL connection pool
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// Route to create a new table in PostgreSQL
app.get('/create-table', async (req, res) => {
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(100) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  try {
    await pool.query(createTableQuery);
    res.json({
      success: true,
      message: '✅ Table "users" created successfully (or already exists)!',
    });
  } catch (err) {
    console.error('❌ Error creating table:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to create table',
      error: err.message,
    });
  }
});

// Root route
app.get('/', (req, res) => {
  res.send('🚀 Express PostgreSQL Table Creator. Visit http://localhost:3000/create-table to create the "users" table.');
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`👉 Visit http://localhost:${PORT}/create-table to create table`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-17: Dotenv configuration, Express setup, and PostgreSQL Pool initialization.
 *
 * LINE 20: app.get('/create-table', async (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Defines an HTTP GET endpoint that executes a DDL (Data Definition
 *   Language) SQL query to create a relational table in PostgreSQL.
 *
 * LINES 21-28: const createTableQuery = `...`;
 * -----------------------------------------------------------------------------
 * • SQL Syntax Breakdown:
 *     - CREATE TABLE IF NOT EXISTS users: Creates table named 'users' only if it
 *       doesn't exist yet, preventing errors when running the endpoint multiple times.
 *     - id SERIAL PRIMARY KEY:
 *         • SERIAL: Auto-incrementing integer (1, 2, 3...) managed by PostgreSQL.
 *         • PRIMARY KEY: Unique identifier for each row; creates an index automatically.
 *     - name VARCHAR(100) NOT NULL:
 *         • VARCHAR(100): Variable-length text up to 100 characters.
 *         • NOT NULL: Rejects attempts to insert a record without a name.
 *     - email VARCHAR(100) UNIQUE NOT NULL:
 *         • UNIQUE: Enforces that no two rows can have the same email address.
 *     - created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP:
 *         • Automatically populates current date and time when a row is inserted.
 *
 * LINES 30-36: await pool.query(createTableQuery);
 * -----------------------------------------------------------------------------
 * • Sends the DDL string to PostgreSQL engine. If successful, sends status 200 JSON
 *   confirming table creation.
 *
 * LINES 36-43: catch (err) { ... }
 * -----------------------------------------------------------------------------
 * • Error handling: Catches database permission errors, syntax issues, or connectivity
 *   failures and returns HTTP 500.
 * =============================================================================
 */

