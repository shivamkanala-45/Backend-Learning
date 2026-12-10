const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { pool } = require('../config/db');

async function initDatabase() {
  console.log('🚀 Initializing Database for Backend Architecture Project...');

  try {
    // 1. Create table
    const createTableQuery = `
      CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        priority VARCHAR(20) DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
        status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await pool.query(createTableQuery);
    console.log('✅ Table "tasks" checked/created successfully.');

    // 2. Check if table is empty, if so, seed sample data
    const checkCount = await pool.query('SELECT COUNT(*) FROM tasks;');
    const totalCount = parseInt(checkCount.rows[0].count, 10);

    if (totalCount === 0) {
      console.log('🌱 Seeding initial sample tasks...');
      const seedQuery = `
        INSERT INTO tasks (title, description, priority, status)
        VALUES 
          ('Understand Layered Backend Architecture', 'Learn how Routes, Controllers, Services, and DAO/Models interact.', 'HIGH', 'IN_PROGRESS'),
          ('Master PostgreSQL Pooling with Node.js', 'Practice using pg.Pool with parameterized SQL queries.', 'MEDIUM', 'COMPLETED'),
          ('Implement Centralized Error Handling', 'Use custom ApiError class and asyncHandler higher-order functions.', 'URGENT', 'COMPLETED'),
          ('Build Minimal Visual Test Dashboard', 'Connect HTML/CSS frontend to REST API endpoints.', 'LOW', 'PENDING');
      `;
      await pool.query(seedQuery);
      console.log('✅ Seeded 4 sample tasks successfully.');
    } else {
      console.log(`ℹ️ Table "tasks" already contains ${totalCount} records.`);
    }

    console.log('🎉 Database initialization complete!');
  } catch (error) {
    console.error('❌ Error initializing database:', error.message);
  } finally {
    await pool.end();
  }
}

initDatabase();

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-3: Load env and database pool
 * -----------------------------------------------------------------------------
 * • Connects to the database using credentials configured in .env.
 *
 * LINES 10-20: CREATE TABLE IF NOT EXISTS tasks (...)
 * -----------------------------------------------------------------------------
 * • Database Schema Definition:
 *     - id SERIAL PRIMARY KEY: Auto-incrementing primary key.
 *     - title VARCHAR(255) NOT NULL: Required task title.
 *     - description TEXT DEFAULT '': Optional long text.
 *     - priority ... CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')):
 *       PostgreSQL CHECK Constraint: Enforces database-level data integrity;
 *       rejects any insert with an invalid priority string.
 *     - status ... CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED')):
 *       Enforces allowed workflow states at database level.
 *     - TIMESTAMP WITH TIME ZONE: Preserves UTC offset timestamping.
 *
 * LINES 26-43: Seeding Logic
 * -----------------------------------------------------------------------------
 * • Runs SELECT COUNT(*) first. If the table is brand new (count === 0), it seeds
 *   4 rich sample tasks so the test dashboard has immediate data to display.
 *
 * LINES 48-50: finally { await pool.end(); }
 * -----------------------------------------------------------------------------
 * • ⚠️ Critical for CLI scripts: Node.js will NOT exit and return to terminal prompt
 *   if active database pool connections stay open. 'pool.end()' terminates all socket
 *   connections, allowing the script to finish and exit cleanly.
 * =============================================================================
 */

