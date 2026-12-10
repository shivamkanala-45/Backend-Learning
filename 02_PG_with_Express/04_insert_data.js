const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure PostgreSQL pool connection
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// Helper: Ensure users table exists
async function initTable() {
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(100) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;
  await pool.query(createTableQuery);
}

// Route 1: Insert sample data into PostgreSQL table AND show all data
app.get('/insert-data', async (req, res) => {
  try {
    await initTable(); // Ensure table exists

    const sampleUsers = [
      { name: 'Shivam Sharma', email: 'shivam@example.com' },
      { name: 'Alice Johnson', email: 'alice@example.com' },
      { name: 'Bob Smith', email: 'bob@example.com' },
      { name: 'Charlie Brown', email: 'charlie@example.com' },
    ];

    // Use parameterized queries ($1, $2) to insert data
    for (const user of sampleUsers) {
      const insertQuery = `
        INSERT INTO users (name, email)
        VALUES ($1, $2)
        ON CONFLICT (email) DO NOTHING;
      `;
      await pool.query(insertQuery, [user.name, user.email]);
    }

    // Fetch all users currently in database to show data
    const allUsersResult = await pool.query('SELECT * FROM users ORDER BY id ASC');

    res.json({
      success: true,
      message: '✅ Data insertion complete! Here is all the data in the table:',
      count: allUsersResult.rows.length,
    });
  } catch (err) {
    console.error('❌ Error inserting data:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to insert data',
      error: err.message,
    });
  }
});

// Route 2: Fetch and display all users from PostgreSQL
app.get('/users', async (req, res) => {
  try {
    await initTable();
    const result = await pool.query('SELECT * FROM users ORDER BY id ASC');
    res.json({
      success: true,
      count: result.rows.length,
      users: result.rows,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users',
      error: err.message,
    });
  }
});

// Root Route
app.get('/', (req, res) => {
  res.send(`
    <h2>🚀 Express & PostgreSQL Data Insertion Demo</h2>
    <p>👉 <a href="/insert-data">Click here to Insert Sample Data (/insert-data)</a></p>
    <p>👉 <a href="/users">Click here to View All Users (/users)</a></p>
  `);
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`👉 Visit http://localhost:${PORT}/insert-data to insert sample users`);
  console.log(`👉 Visit http://localhost:${PORT}/users to view all users`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINES 20-30: async function initTable() { ... }
 * -----------------------------------------------------------------------------
 * • Helper utility executing 'CREATE TABLE IF NOT EXISTS users (...)'.
 * • Guarantees that subsequent INSERT or SELECT statements don't throw a "relation
 *   users does not exist" error.
 *
 * LINES 37-42: const sampleUsers = [...];
 * -----------------------------------------------------------------------------
 * • Seed data: An array of user objects containing names and emails to insert into PostgreSQL.
 *
 * LINES 45-52: for (const user of sampleUsers) { ... pool.query(insertQuery, [...]) }
 * -----------------------------------------------------------------------------
 * • INSERT INTO users (name, email) VALUES ($1, $2):
 *     - Parameterized placeholders $1 and $2 safely escape values and prevent SQL injection.
 * • ON CONFLICT (email) DO NOTHING:
 *     - 'email' has a UNIQUE constraint in the schema.
 *     - If the email already exists in the database, instead of crashing the query with
 *       a unique constraint violation error, PostgreSQL simply skips that row silently.
 *
 * LINE 55: const allUsersResult = await pool.query('SELECT * FROM users ORDER BY id ASC');
 * -----------------------------------------------------------------------------
 * • Fetches all records from the 'users' table sorted in ascending order of their IDs.
 *
 * LINES 73-89: app.get('/users', async (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Query endpoint returning the complete list of users and the total count in JSON.
 * =============================================================================
 */

