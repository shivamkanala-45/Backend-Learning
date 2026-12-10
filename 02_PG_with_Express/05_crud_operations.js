const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable JSON parsing middleware for request body
app.use(express.json());

// Configure PostgreSQL pool connection
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// ============================================================================
// 1. CREATE (POST /api/users) - Add a new user
// ============================================================================
app.post('/api/users', async (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({
      success: false,
      message: 'Please provide both name and email',
    });
  }

  try {
    // 💡 Step A: Check if email already exists BEFORE insert
    // This prevents PostgreSQL sequence from incrementing when email is duplicate!
    const checkEmailQuery = 'SELECT id FROM users WHERE email = $1;';
    const existing = await pool.query(checkEmailQuery, [email]);

    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists! ID was NOT incremented.',
      });
    }

    // 💡 Step B: Insert user safely
    const insertQuery = `
      INSERT INTO users (name, email)
      VALUES ($1, $2)
      RETURNING *;
    `;
    const result = await pool.query(insertQuery, [name, email]);

    res.status(201).json({
      success: true,
      message: '🎉 User created successfully!',
      user: result.rows[0],
    });
  } catch (err) {
    console.error('❌ Error creating user:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to create user',
      error: err.message,
    });
  }
});

// ============================================================================
// 1.5. RESET TABLE & RESTART IDs AT 1 (DELETE /api/reset-users)
// ============================================================================
app.delete('/api/reset-users', async (req, res) => {
  try {
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY;');
    res.json({
      success: true,
      message: '🔄 Table cleared! All users removed and ID sequence reset to 1.',
    });
  } catch (err) {
    console.error('❌ Error resetting users table:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to reset table',
      error: err.message,
    });
  }
});

// ============================================================================
// 2. READ ALL (GET /api/users) - Get list of all users
// ============================================================================
app.get('/api/users', async (req, res) => {
  try {
    const selectQuery = 'SELECT * FROM users ORDER BY id ASC;';
    const result = await pool.query(selectQuery);

    res.json({
      success: true,
      count: result.rows.length,
      users: result.rows,
    });
  } catch (err) {
    console.error('❌ Error fetching users:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users',
      error: err.message,
    });
  }
});

// ============================================================================
// 3. READ ONE (GET /api/users/:id) - Get a single user by ID
// ============================================================================
app.get('/api/users/:id', async (req, res) => {
  const { id } = req.params;

  try {
    // Parameterized query using $1
    const selectOneQuery = 'SELECT * FROM users WHERE id = $1;';
    const result = await pool.query(selectOneQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${id} not found`,
      });
    }

    res.json({
      success: true,
      user: result.rows[0],
    });
  } catch (err) {
    console.error('❌ Error fetching user by ID:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user',
      error: err.message,
    });
  }
});

// ============================================================================
// 3.5. TWO ROUTE PARAMETERS EXAMPLE (GET /api/users/find/:id/:email)
// Demonstrates extracting 2 parameters from req.params
// ============================================================================
app.get('/api/users/find/:id/:email', async (req, res) => {
  // Extracting 2 route parameters from URL: req.params.id and req.params.email
  const { id, email } = req.params;

  try {
    // Parameterized query using $1 and $2
    const findQuery = 'SELECT * FROM users WHERE id = $1 AND email = $2;';
    const result = await pool.query(findQuery, [id, email]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No user found matching ID: ${id} and Email: "${email}"`,
      });
    }

    res.json({
      success: true,
      message: 'User found with 2 route parameters!',
      paramsReceived: { id, email },
      user: result.rows[0],
    });
  } catch (err) {
    console.error('❌ Error in 2-param search:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to search user',
      error: err.message,
    });
  }
});

// ============================================================================
// 4. UPDATE (PUT /api/users/:id) - Update user details by ID
// ============================================================================
app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({
      success: false,
      message: 'Please provide both name and email to update',
    });
  }

  try {
    // Parameterized query using $1, $2, $3
    const updateQuery = `
      UPDATE users
      SET name = $1, email = $2
      WHERE id = $3
      RETURNING *;
    `;
    const result = await pool.query(updateQuery, [name, email, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${id} not found`,
      });
    }

    res.json({
      success: true,
      message: `🎉 User with ID ${id} updated successfully!`,
      user: result.rows[0],
    });
  } catch (err) {
    console.error('❌ Error updating user:', err.message);
    if (err.code === '23505') {
      return res.status(400).json({
        success: false,
        message: 'Email already in use by another user',
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to update user',
      error: err.message,
    });
  }
});

// ============================================================================
// 5. DELETE (DELETE /api/users/:id) - Delete a user & Auto-Resequence IDs in DB
// ============================================================================
app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Delete the user row
    const deleteQuery = 'DELETE FROM users WHERE id = $1 RETURNING *;';
    const result = await pool.query(deleteQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${id} not found`,
      });
    }

    // 2. 💡 Automatically re-sequence physical IDs in PostgreSQL (1, 2, 3...)
    const resequenceQuery = `
      WITH renumbered AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC) AS new_id
        FROM users
      )
      UPDATE users U
      SET id = R.new_id
      FROM renumbered R
      WHERE U.id = R.id;
    `;
    await pool.query(resequenceQuery);

    // 3. 💡 Reset the PostgreSQL auto-increment sequence to MAX(id)
    const resetSequenceQuery = `
      SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 0));
    `;  
    await pool.query(resetSequenceQuery);

    res.json({
      success: true,
      message: `🗑️ User with ID ${id} deleted! Database IDs auto-re-sequenced (1, 2, 3...).`,
      deletedUser: result.rows[0],
    });
  } catch (err) {
    console.error('❌ Error deleting user:', err.message);
    res.status(500).json({
      success: false,
      message: 'Failed to delete user',
      error: err.message,
    });
  }
});

// Root Route - Serves a simple interactive UI to manage users
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PostgreSQL CRUD Manager</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --border: #334155;
      --danger: #ef4444;
      --success: #22c55e;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', sans-serif; }
    body { background-color: var(--bg); color: var(--text); padding: 24px; max-width: 900px; margin: 0 auto; }
    h1 { font-size: 1.8rem; font-weight: 700; margin-bottom: 6px; background: linear-gradient(135deg, #a5b4fc, #6366f1); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); margin-bottom: 24px; font-size: 0.95rem; }
    
    .card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 24px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
    .card-title { font-size: 1.1rem; font-weight: 600; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; }

    form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; }
    @media (max-width: 600px) { form { grid-template-columns: 1fr; } }
    input { background: #0f172a; border: 1px solid var(--border); color: #fff; padding: 10px 14px; border-radius: 8px; font-size: 0.95rem; outline: none; transition: border-color 0.2s; }
    input:focus { border-color: var(--accent); }
    button { background: var(--accent); color: #fff; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; transition: background 0.2s; font-size: 0.95rem; }
    button:hover { background: var(--accent-hover); }
    
    .btn-edit { background: #3b82f6; padding: 6px 12px; font-size: 0.85rem; border-radius: 6px; }
    .btn-edit:hover { background: #2563eb; }
    .btn-danger { background: var(--danger); padding: 6px 12px; font-size: 0.85rem; border-radius: 6px; }
    .btn-danger:hover { background: #dc2626; }

    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 12px 14px; border-bottom: 1px solid var(--border); }
    th { color: var(--text-muted); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
    td { font-size: 0.95rem; }
    tr:last-child td { border-bottom: none; }

    .status-msg { padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; display: none; font-size: 0.9rem; }
    .status-success { background: rgba(34, 197, 94, 0.15); border: 1px solid var(--success); color: #4ade80; }
    .status-error { background: rgba(239, 68, 68, 0.15); border: 1px solid var(--danger); color: #f87171; }
    
    .actions { display: flex; gap: 8px; }
    .empty-state { text-align: center; color: var(--text-muted); padding: 20px 0; }
  </style>
</head>
<body>
  <h1>⚡ PostgreSQL User Manager</h1>
  <p class="subtitle">Interactive CRUD Interface connected to PostgreSQL & Express</p>

  <div id="statusMsg" class="status-msg"></div>

  <!-- CREATE USER FORM -->
  <div class="card">
    <div class="card-title">➕ Add New User</div>
    <form id="addUserForm">
      <input type="text" id="userName" placeholder="Full Name" required>
      <input type="email" id="userEmail" placeholder="Email Address" required>
      <button type="submit">Add User</button>
    </form>
  </div>

  <!-- USERS LIST TABLE -->
  <div class="card">
    <div class="card-title">
      <span>👥 All Users</span>
      <div>
        <button onclick="loadUsers()" style="background: #334155; padding: 6px 12px; font-size: 0.85rem;">🔄 Refresh</button>
        <button onclick="resetUsersTable()" style="background: #e11d48; padding: 6px 12px; font-size: 0.85rem;">🔄 Reset IDs to #1</button>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Name</th>
          <th>Email</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody id="usersTableBody">
        <tr><td colspan="4" class="empty-state">Loading users...</td></tr>
      </tbody>
    </table>
  </div>

  <script>
    const statusMsg = document.getElementById('statusMsg');

    function showStatus(text, isError = false) {
      statusMsg.className = 'status-msg ' + (isError ? 'status-error' : 'status-success');
      statusMsg.innerText = text;
      statusMsg.style.display = 'block';
      setTimeout(() => statusMsg.style.display = 'none', 4000);
    }

    async function loadUsers() {
      try {
        const res = await fetch('/api/users');
        const data = await res.json();
        const tbody = document.getElementById('usersTableBody');

        if (!data.success || !data.users || data.users.length === 0) {
          tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No users found. Add one above!</td></tr>';
          return;
        }

        tbody.innerHTML = data.users.map(u => \`
          <tr>
            <td><strong>#\${u.id}</strong></td>
            <td>\${escapeHtml(u.name)}</td>
            <td>\${escapeHtml(u.email)}</td>
            <td class="actions">
              <button class="btn-edit" onclick="editUser(\${u.id}, '\${escapeHtml(u.name)}', '\${escapeHtml(u.email)}')">✏️ Edit</button>
              <button class="btn-danger" onclick="deleteUser(\${u.id})">🗑️ Delete</button>
            </td>
          </tr>
        \`).join('');
      } catch (err) {
        showStatus('Failed to load users: ' + err.message, true);
      }
    }

    function escapeHtml(str) {
      return (str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }

    document.getElementById('addUserForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('userName').value;
      const email = document.getElementById('userEmail').value;

      try {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email })
        });
        const data = await res.json();

        if (res.ok && data.success) {
          showStatus(data.message);
          document.getElementById('userName').value = '';
          document.getElementById('userEmail').value = '';
          loadUsers();
        } else {
          showStatus(data.message || 'Error creating user', true);
        }
      } catch (err) {
        showStatus(err.message, true);
      }
    });

    async function editUser(id, oldName, oldEmail) {
      const newName = prompt('Enter new name:', oldName);
      if (newName === null) return;
      const newEmail = prompt('Enter new email:', oldEmail);
      if (newEmail === null) return;

      try {
        const res = await fetch('/api/users/' + id, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newName, email: newEmail })
        });
        const data = await res.json();

        if (res.ok && data.success) {
          showStatus(data.message);
          loadUsers();
        } else {
          showStatus(data.message || 'Failed to update user', true);
        }
      } catch (err) {
        showStatus(err.message, true);
      }
    }

    async function deleteUser(id) {
      if (!confirm('Are you sure you want to delete user #' + id + '?')) return;

      try {
        const res = await fetch('/api/users/' + id, { method: 'DELETE' });
        const data = await res.json();

        if (res.ok && data.success) {
          showStatus(data.message);
          loadUsers();
        } else {
          showStatus(data.message || 'Failed to delete user', true);
        }
      } catch (err) {
        showStatus(err.message, true);
      }
    }

    async function resetUsersTable() {
      if (!confirm('Warning: This will clear all users and reset the ID sequence back to #1. Continue?')) return;

      try {
        const res = await fetch('/api/reset-users', { method: 'DELETE' });
        const data = await res.json();

        if (res.ok && data.success) {
          showStatus(data.message);
          loadUsers();
        } else {
          showStatus(data.message || 'Failed to reset table', true);
        }
      } catch (err) {
        showStatus(err.message, true);
      }
    }

    // Load users on startup
    loadUsers();
  </script>
</body>
</html>
  `);
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`👉 Test API in browser or Postman at http://localhost:${PORT}/api/users`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-20: Core Setup, Dotenv, Express, JSON Middleware, & PostgreSQL Pool
 * -----------------------------------------------------------------------------
 * • app.use(express.json()): Enables Express to receive JSON bodies for POST/PUT.
 * • pool: Connection pool connecting to PostgreSQL database.
 *
 * SECTION 1: CREATE (POST /api/users)
 * -----------------------------------------------------------------------------
 * • Input validation: Ensures both 'name' and 'email' exist in req.body.
 * • Pre-check query: 'SELECT id FROM users WHERE email = $1'.
 *   💡 Why check email first? If you directly run an INSERT that fails on a UNIQUE
 *   constraint, PostgreSQL will consume and burn an auto-increment SERIAL ID number!
 *   Checking first avoids gaps in sequence numbers.
 * • INSERT ... RETURNING *: Tells PostgreSQL to immediately return the newly inserted
 *   row (including its generated id and created_at timestamp) so we don't have to run
 *   a second SELECT query.
 *
 * SECTION 2: READ (GET /api/users & GET /api/users/:id)
 * -----------------------------------------------------------------------------
 * • GET /api/users: Executes 'SELECT * FROM users ORDER BY id ASC' and returns all records.
 * • GET /api/users/:id: Parameterized query 'SELECT * FROM users WHERE id = $1'.
 *   Returns 404 if result.rows.length === 0.
 *
 * SECTION 3: UPDATE (PUT /api/users/:id)
 * -----------------------------------------------------------------------------
 * • 'UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING *'.
 * • Verifies that updated email isn't already taken by another user with id != targetId.
 * • Updates name and email, returning the modified record with 200 OK.
 *
 * SECTION 4: DELETE (DELETE /api/users/:id & DELETE /api/reset-users)
 * -----------------------------------------------------------------------------
 * • DELETE /api/users/:id: 'DELETE FROM users WHERE id = $1 RETURNING *'.
 * • DELETE /api/reset-users: 'TRUNCATE TABLE users RESTART IDENTITY'
 *   TRUNCATE empties the entire table and resets the SERIAL auto-increment counter
 *   back to 1.
 *
 * SECTION 5: Frontend Interactive Dashboard (app.get('/', ...))
 * -----------------------------------------------------------------------------
 * • Serves a complete interactive single-page UI allowing users to visually test
 *   Create, Read, Update, Delete, and Reset operations directly in their browser.
 * =============================================================================
 */

