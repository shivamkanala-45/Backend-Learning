const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to default 'postgres' database to perform database management operations
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: 'postgres', // Always connect to default DB to create new databases
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// Route to create a new Database
app.get('/create-db', async (req, res) => {
  const dbName = 'practice_db';

  try {
    // Check if database already exists
    const checkDb = await pool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbName]
    );

    if (checkDb.rows.length > 0) {
      return res.json({
        success: true,
        message: `Database "${dbName}" already exists!`,
      });
    }

    // CREATE DATABASE cannot run inside a parameter transaction, so we use string interpolation safely for db identifier
    await pool.query(`CREATE DATABASE ${dbName}`);
    
    res.json({
      success: true,
      message: `🎉 Database "${dbName}" created successfully!`,
      nextStep: `Now update DB_NAME=${dbName} in your .env file!`,
    });
  } catch (err) {
    console.error('❌ Error creating database:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to create database',
      error: err.message,
    });
  }
});

// Root route
app.get('/', (req, res) => {
  res.send('🚀 Express PostgreSQL Database Creator. Visit http://localhost:3000/create-db to create "practice_db".');
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`👉 Visit http://localhost:${PORT}/create-db to create "practice_db"`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 10-17: const pool = new Pool({ ... database: 'postgres' ... });
 * -----------------------------------------------------------------------------
 * • Critical Architectural Concept: You cannot create a database while connected
 *   to that same database. PostgreSQL requires you to connect to an existing default
 *   maintenance database (usually named 'postgres') to issue server-level commands
 *   like CREATE DATABASE or DROP DATABASE.
 *
 * LINE 20: app.get('/create-db', async (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Defines the route handler to check and create a new PostgreSQL database.
 *
 * LINE 21: const dbName = 'practice_db';
 * -----------------------------------------------------------------------------
 * • Hardcodes or configures the desired database name.
 *
 * LINES 25-28: await pool.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
 * -----------------------------------------------------------------------------
 * • Parameterized Query ($1): Prevents SQL injection by treating input as literal data.
 * • pg_database: A built-in PostgreSQL system catalog table that tracks all databases
 *   on the server. If rows.length > 0, the database already exists.
 *
 * LINES 30-35: if (checkDb.rows.length > 0) { ... }
 * -----------------------------------------------------------------------------
 * • Idempotence check: Prevents crashing with "database practice_db already exists" error.
 *
 * LINE 38: await pool.query(`CREATE DATABASE ${dbName}`);
 * -----------------------------------------------------------------------------
 * • Why string template instead of $1 parameter? PostgreSQL SQL parser does NOT allow
 *   identifiers (like table names or database names) to be passed as query parameters ($1).
 *   Only literal data values can be parameterized in SQL.
 *
 * LINES 40-44: res.json({ ... nextStep: ... });
 * -----------------------------------------------------------------------------
 * • Returns success message guiding developer to update DB_NAME in .env.
 * =============================================================================
 */

