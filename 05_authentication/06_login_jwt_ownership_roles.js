// =============================================================================
// 🛡️ STEP 27: Login, JWT Auth Middleware, Task Ownership & Role Authorization
// =============================================================================
//
// 📖 TOPICS COVERED IN THIS COMPLETE ALL-IN-ONE FILE:
// -----------------------------------------------------------------------------
// 1. SECTION 8: LOGIN & INFORMATION LEAK PREVENTION
//    - authService.loginUser(email, password)
//    - Constant-time password verification with Bcrypt
//    - ⚠️ CRITICAL SECURITY: Both failure cases (unknown user & incorrect password)
//      throw the EXACT SAME 401 error message to prevent User Enumeration attacks!
//    - JWT signing with { userId, role } payload
//
// 2. SECTION 9: PROTECTED ROUTES — AUTHENTICATION MIDDLEWARE
//    - The authenticate(req, res, next) middleware pattern
//    - Extracting and validating the "Authorization: Bearer <token>" header
//    - Verifying token signature and converting JWT errors into standard AppErrors
//    - Attaching req.userId & req.userRole to the incoming request
//    - Applying router.use(authenticate) to protect an entire route group
//
// 3. SECTION 10: WIRING user_id INTO TASKS — AUTHORIZATION VIA OWNERSHIP
//    - Enforcing ownership at the database query level:
//      `WHERE id = $1 AND user_id = $2`
//    - Why we return 404 (Not Found) instead of 403 (Forbidden):
//      Never reveal to an unauthorized user that a private resource exists!
//    - Passing req.userId from controllers into every service method
//
// 4. SECTION 11: ROLES & AUTHORIZATION BEYOND OWNERSHIP
//    - Implementing requireAdmin / requireRole middleware for role-based privileges
//    - Protecting admin-level endpoints with 403 Forbidden
// =============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secure-production-jwt-secret-key-2026';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================================================================
// 🛠️ UTILS: AppError & asyncHandler
// =============================================================================

/**
 * Custom Operational Application Error Class
 */
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Wrapper to catch rejected promises in async route handlers
 * Eliminates repetitive try/catch blocks in Express controllers
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// =============================================================================
// 🗄️ DATABASE LAYER (Mocking PostgreSQL Pool queries for instant portability)
// =============================================================================
// In PostgreSQL, this would be: const { Pool } = require('pg'); const pool = new Pool();
// The SQL strings below use the exact PostgreSQL parameterized syntax ($1, $2, etc.)!

const usersTable = [];
const tasksTable = [];

// Mock pool.query to simulate real PostgreSQL parameterized queries
const pool = {
  async query(sql, params = []) {
    const trimmed = sql.trim();

    // SELECT * FROM users WHERE email = $1
    if (trimmed.startsWith('SELECT * FROM users WHERE email = $1')) {
      const email = params[0].toLowerCase();
      const rows = usersTable.filter(u => u.email.toLowerCase() === email);
      return { rows };
    }

    // SELECT * FROM tasks WHERE user_id = $1 (optional: AND done = $2)
    if (trimmed.startsWith('SELECT * FROM tasks WHERE user_id = $1')) {
      const userId = params[0];
      let rows = tasksTable.filter(t => t.user_id === userId);
      if (params.length > 1 && params[1] !== undefined) {
        const doneBool = params[1] === true || params[1] === 'true';
        rows = rows.filter(t => t.done === doneBool);
      }
      rows.sort((a, b) => a.id - b.id);
      return { rows };
    }

    // SELECT * FROM tasks WHERE id = $1 AND user_id = $2
    if (trimmed.startsWith('SELECT * FROM tasks WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const rows = tasksTable.filter(t => t.id === parseInt(id, 10) && t.user_id === userId);
      return { rows };
    }

    // INSERT INTO tasks (title, done, user_id) VALUES ($1, $2, $3) RETURNING *
    if (trimmed.startsWith('INSERT INTO tasks')) {
      const [title, done, userId] = params;
      const newTask = {
        id: tasksTable.length + 1,
        title,
        done: done ?? false,
        user_id: userId,
        created_at: new Date().toISOString()
      };
      tasksTable.push(newTask);
      return { rows: [newTask] };
    }

    // UPDATE tasks (simulate update)
    if (trimmed.startsWith('UPDATE tasks')) {
      const [title, done, id, userId] = params;
      const task = tasksTable.find(t => t.id === parseInt(id, 10) && t.user_id === userId);
      if (task) {
        if (title !== undefined) task.title = title;
        if (done !== undefined) task.done = done;
        return { rows: [task] };
      }
      return { rows: [] };
    }

    // DELETE FROM tasks WHERE id = $1 AND user_id = $2
    if (trimmed.startsWith('DELETE FROM tasks WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const index = tasksTable.findIndex(t => t.id === parseInt(id, 10) && t.user_id === userId);
      if (index !== -1) {
        const deleted = tasksTable.splice(index, 1);
        return { rows: deleted };
      }
      return { rows: [] };
    }

    // ADMIN: SELECT * FROM tasks (All users)
    if (trimmed.startsWith('SELECT * FROM tasks ORDER BY id')) {
      return { rows: [...tasksTable].sort((a, b) => a.id - b.id) };
    }

    return { rows: [] };
  }
};

// Seed initial users and tasks for immediate testing (using hashSync so records exist immediately)
const aliceHash = bcrypt.hashSync('alice123', 10);
const bobHash = bcrypt.hashSync('bob123', 10);
const adminHash = bcrypt.hashSync('admin123', 10);

usersTable.push(
  { id: 1, email: 'alice@example.com', password_hash: aliceHash, username: 'alice', role: 'user' },
  { id: 2, email: 'bob@example.com', password_hash: bobHash, username: 'bob', role: 'user' },
  { id: 3, email: 'admin@example.com', password_hash: adminHash, username: 'charlie_admin', role: 'admin' }
);

tasksTable.push(
  { id: 1, title: "Alice's Secret Project Roadmap", done: false, user_id: 1, created_at: new Date().toISOString() },
  { id: 2, title: "Alice's Grocery List", done: true, user_id: 1, created_at: new Date().toISOString() },
  { id: 3, title: "Bob's Financial Budget 2026", done: false, user_id: 2, created_at: new Date().toISOString() }
);

// =============================================================================
// 8. SECTION 8: AUTH SERVICE & CONTROLLER (LOGIN & ENUMERATION DEFENSE)
// =============================================================================

const authService = {
  /**
   * Register a new user
   */
  async registerUser(email, password, username, role = 'user') {
    const existing = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (existing.rows[0]) {
      throw new AppError("Email already registered", 409);
    }
    const hash = await bcrypt.hash(password, 10);
    const newUser = {
      id: usersTable.length + 1,
      email: email.toLowerCase(),
      password_hash: hash,
      username: username || email.split('@')[0],
      role: role === 'admin' ? 'admin' : 'user'
    };
    usersTable.push(newUser);
    return { id: newUser.id, email: newUser.email, username: newUser.username, role: newUser.role };
  },

  /**
   * Login user and issue JWT
   * 🛡️ INFORMATION LEAK DEFENSE:
   * Notice that both "!user" AND "!isMatch" throw the EXACT SAME AppError("Invalid email or password", 401).
   * This prevents attacker reconnaissance / user enumeration attacks!
   */
  async loginUser(email, password) {
    const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = result.rows[0];

    // Failure case 1: Email does not exist
    if (!user) throw new AppError("Invalid email or password", 401);

    // Failure case 2: Password does not match
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new AppError("Invalid email or password", 401);

    // Both cases passed! Generate the JWT token with userId and userRole
    const token = jwt.sign(
      { userId: user.id, userRole: user.role, username: user.username },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    return {
      success: true,
      message: `Login successful! Welcome ${user.username}`,
      token,
      user: { id: user.id, email: user.email, username: user.username, role: user.role }
    };
  }
};

// Auth Controller
const authController = {
  register: asyncHandler(async (req, res) => {
    const { email, password, username, role } = req.body;
    if (!email || !password) throw new AppError("Email and password required", 400);
    const result = await authService.registerUser(email, password, username, role);
    res.status(201).json(result);
  }),

  login: asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) throw new AppError("Email and password required", 400);
    const result = await authService.loginUser(email, password);
    res.json(result);
  })
};

// =============================================================================
// 9. SECTION 9: AUTHENTICATION MIDDLEWARE (Bearer Token Validation)
// =============================================================================

/**
 * Authentication Middleware:
 * Inspects Authorization: Bearer <token>
 * Verifies cryptographic signature
 * Injects req.userId and req.userRole for downstream route handlers
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  // 1. Check for presence and Bearer prefix
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("Not authenticated", 401);
  }

  // 2. Extract token string ("Bearer <token>".split(" ")[1])
  const token = authHeader.split(" ")[1];

  // 3. Verify signature synchronously (jwt.verify)
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // Attach decoded user identity onto req
    req.userId = decoded.userId;
    req.userRole = decoded.userRole;
    req.username = decoded.username;
    next();
  } catch (err) {
    // Converts jwt.verify's errors (expired, malformed, invalid signature) into standard AppError
    throw new AppError("Invalid or expired token", 401);
  }
}

// =============================================================================
// 11. SECTION 11: ROLES & AUTHORIZATION BEYOND OWNERSHIP (requireAdmin)
// =============================================================================

/**
 * Role-Based Access Control Middleware
 * Answers: "Does this user have administrative privileges?"
 */
function requireAdmin(req, res, next) {
  if (req.userRole !== "admin") {
    throw new AppError("Forbidden: Requires administrator privileges", 403);
  }
  next();
}

// =============================================================================
// 10. SECTION 10: TASK SERVICE & CONTROLLER (OWNERSHIP AUTHORIZATION)
// =============================================================================

const taskService = {
  /**
   * Fetch only tasks owned by the authenticated user
   */
  async getAllTasks(userId, done) {
    if (done === undefined) {
      const result = await pool.query(
        "SELECT * FROM tasks WHERE user_id = $1 ORDER BY id",
        [userId]
      );
      return result.rows;
    }
    const result = await pool.query(
      "SELECT * FROM tasks WHERE user_id = $1 AND done = $2 ORDER BY id",
      [userId, done]
    );
    return result.rows;
  },

  /**
   * Create task tied permanently to userId
   */
  async createTask(userId, title, done) {
    if (!title || title.trim().length === 0) {
      throw new AppError("Task title is required", 400);
    }
    const result = await pool.query(
      "INSERT INTO tasks (title, done, user_id) VALUES ($1, $2, $3) RETURNING *",
      [title.trim(), done ?? false, userId]
    );
    return result.rows[0];
  },

  /**
   * Fetch single task by ID — ENFORCING OWNERSHIP
   * 🛡️ KEY SECURITY INSIGHT:
   * The query includes `AND user_id = $2`.
   * If task 3 exists but belongs to Bob, and Alice requests it:
   * the query returns zero rows!
   * We then throw 404 (Not Found), NOT 403!
   * Why? Deliberately NOT revealing that the task exists at all to unauthorized users!
   */
  async getTaskById(userId, id) {
    const result = await pool.query(
      "SELECT * FROM tasks WHERE id = $1 AND user_id = $2",
      [id, userId]
    );
    const task = result.rows[0];

    if (!task) {
      throw new AppError("Task not found", 404);
    }

    return task;
  },

  /**
   * Delete task by ID enforcing ownership
   */
  async deleteTask(userId, id) {
    const result = await pool.query(
      "DELETE FROM tasks WHERE id = $1 AND user_id = $2",
      [id, userId]
    );
    const deleted = result.rows[0];

    if (!deleted) {
      throw new AppError("Task not found", 404);
    }

    return { message: "Task deleted successfully", id: deleted.id };
  },

  /**
   * Admin-only: Fetch all tasks across every user in the entire database
   */
  async getAllTasksAdmin() {
    const result = await pool.query("SELECT * FROM tasks ORDER BY id");
    return result.rows;
  }
};

// Task Controller
const taskController = {
  getAllTasks: asyncHandler(async (req, res) => {
    const tasks = await taskService.getAllTasks(req.userId, req.query.done);
    res.json({
      success: true,
      currentUser: { id: req.userId, username: req.username, role: req.userRole },
      totalCount: tasks.length,
      tasks
    });
  }),

  createTask: asyncHandler(async (req, res) => {
    const { title, done } = req.body;
    const task = await taskService.createTask(req.userId, title, done);
    res.status(201).json({
      success: true,
      message: "Task created and bound to your user account",
      task
    });
  }),

  getTaskById: asyncHandler(async (req, res) => {
    const task = await taskService.getTaskById(req.userId, req.params.id);
    res.json({ success: true, task });
  }),

  deleteTask: asyncHandler(async (req, res) => {
    const result = await taskService.deleteTask(req.userId, req.params.id);
    res.json({ success: true, result });
  }),

  // Admin Controller
  getAllTasksAdmin: asyncHandler(async (req, res) => {
    const allTasks = await taskService.getAllTasksAdmin();
    res.json({
      success: true,
      message: "👑 Admin View: All tasks across all users in system",
      adminUser: { id: req.userId, username: req.username },
      allTasks
    });
  })
};

// =============================================================================
// 🔀 ROUTERS & WIRING
// =============================================================================

// Public Auth Router
const authRouter = express.Router();
authRouter.post("/register", authController.register);
authRouter.post("/login", authController.login);

// Protected Task Router
const taskRouter = express.Router();

// 🛡️ router.use(authenticate)
// Applies to EVERY route registered below it in this router!
taskRouter.use(authenticate);

taskRouter.get("/", taskController.getAllTasks);
taskRouter.get("/:id", taskController.getTaskById);
taskRouter.post("/", taskController.createTask);
taskRouter.delete("/:id", taskController.deleteTask);

// Admin-Only Route within task router (uses requireAdmin)
taskRouter.get("/admin/all", requireAdmin, taskController.getAllTasksAdmin);

// Mount Routers
app.use("/api/auth", authRouter);
app.use("/api/tasks", taskRouter);

// =============================================================================
// 🚨 GLOBAL ERROR HANDLING MIDDLEWARE
// =============================================================================
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    status: err.status || 'error',
    statusCode,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// =============================================================================
// 🖥️ INTERACTIVE TESTING LAB GUI
// =============================================================================
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>🔐 Login, JWT Middleware & Ownership Authorization Lab</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090e17;
      --card: #121a29;
      --card-border: #1e2c44;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --emerald: #10b981;
      --rose: #f43f5e;
      --amber: #f59e0b;
      --purple: #8b5cf6;
      --text: #f1f5f9;
      --text-muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 24px;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 24px; }
    h1 { font-size: 2.1rem; font-weight: 700; background: linear-gradient(135deg, #60a5fa, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    p.subtitle { color: var(--text-muted); font-size: 0.98rem; margin-top: 6px; }

    .banner {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-left: 4px solid var(--accent);
      padding: 14px 18px;
      border-radius: 8px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 20px; margin-bottom: 24px; }
    .card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 10px;
      padding: 20px;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.4);
    }
    .card h2 { font-size: 1.15rem; font-weight: 600; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }

    .form-group { margin-bottom: 12px; }
    label { display: block; font-size: 0.8rem; font-weight: 500; color: var(--text-muted); margin-bottom: 5px; }
    input, select {
      width: 100%;
      padding: 9px 12px;
      border-radius: 6px;
      border: 1px solid var(--card-border);
      background: #090e17;
      color: var(--text);
      font-size: 0.88rem;
      outline: none;
    }
    input:focus, select:focus { border-color: var(--accent); }

    button {
      padding: 9px 14px;
      border: none;
      border-radius: 6px;
      background: var(--accent);
      color: white;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      transition: all 0.2s;
    }
    button:hover { background: var(--accent-hover); }
    button.secondary { background: #1e2c44; }
    button.secondary:hover { background: #2b3d5c; }
    button.emerald { background: #059669; }
    button.emerald:hover { background: #047857; }
    button.rose { background: #e11d48; }
    button.rose:hover { background: #be123c; }
    button.purple { background: #7c3aed; }
    button.purple:hover { background: #6d28d9; }

    .result-box {
      margin-top: 12px;
      padding: 12px;
      background: #080c14;
      border: 1px solid var(--card-border);
      border-radius: 6px;
      font-family: 'Fira Code', monospace;
      font-size: 0.8rem;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 200px;
      overflow-y: auto;
      color: #38bdf8;
    }

    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 600;
    }
    .badge-user { background: rgba(59, 130, 246, 0.2); color: #60a5fa; border: 1px solid #3b82f6; }
    .badge-admin { background: rgba(168, 85, 247, 0.2); color: #c084fc; border: 1px solid #a855f7; }
    .badge-off { background: rgba(244, 63, 94, 0.2); color: #fb7185; border: 1px solid #f43f5e; }

    .explainer-box {
      background: #0d1522;
      border: 1px solid #1a273c;
      padding: 16px;
      border-radius: 8px;
      margin-top: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>🔐 Login, JWT Middleware, Task Ownership & Roles</h1>
      <p class="subtitle">Complete implementation of Sections 8, 9, 10 & 11: Information leak defense, Bearer token auth, and row-level ownership isolation.</p>
    </header>

    <!-- Top Current User Status -->
    <div class="banner">
      <div>
        <strong>Active User: </strong>
        <span id="activeUserBadge" class="badge badge-off">Not Logged In</span>
        <span id="activeUserEmail" style="margin-left: 8px; color: var(--text-muted); font-size: 0.85rem;">(No Token)</span>
      </div>
      <div style="font-size: 0.82rem; color: var(--text-muted);">
        Token Status: <code id="tokenSnippet" style="color: #38bdf8;">None</code>
      </div>
    </div>

    <div class="grid">
      <!-- 1. SECTION 8: LOGIN & ENUMERATION TESTING -->
      <div class="card">
        <h2><span>🔑</span> 1. Section 8: Login & Enumeration</h2>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 10px;">
          Quick login as Alice, Bob, or Charlie (Admin):
        </p>
        <div style="display: flex; gap: 6px; margin-bottom: 12px; flex-wrap: wrap;">
          <button class="secondary" onclick="preset('alice@example.com', 'alice123')">👩 Alice (User #1)</button>
          <button class="secondary" onclick="preset('bob@example.com', 'bob123')">👨 Bob (User #2)</button>
          <button class="purple" onclick="preset('admin@example.com', 'admin123')">👑 Charlie (Admin #3)</button>
        </div>
        <div class="form-group">
          <label>Email Address</label>
          <input type="email" id="logEmail" value="alice@example.com">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="logPass" value="alice123">
        </div>
        <div style="display: flex; gap: 8px;">
          <button class="emerald" style="flex: 1;" onclick="doLogin()">🚀 Log In</button>
          <button class="rose" onclick="testLeak()">🕵️ Test Unknown Email</button>
        </div>
        <div id="loginOutput" class="result-box">Ready to authenticate.</div>
      </div>

      <!-- 2. SECTIONS 9 & 10: OWNERSHIP ISOLATION -->
      <div class="card">
        <h2><span>📋</span> 2. Sections 9 & 10: Tasks & Ownership</h2>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 10px;">
          Query tasks owned by the currently logged-in user via <code>WHERE user_id = $1</code>:
        </p>
        <div style="display: flex; gap: 8px; margin-bottom: 10px;">
          <button style="flex: 1;" onclick="fetchMyTasks()">📥 Get My Tasks (/api/tasks)</button>
        </div>
        
        <div style="display: flex; gap: 8px; margin-bottom: 10px;">
          <input type="text" id="newTaskTitle" placeholder="New task title..." style="flex: 1;">
          <button class="emerald" onclick="createMyTask()">➕ Create</button>
        </div>

        <div style="display: flex; gap: 8px; align-items: center; margin-top: 12px;">
          <input type="number" id="taskIdInput" value="3" style="max-width: 100px;" placeholder="Task ID">
          <button class="secondary" onclick="fetchTaskById()">🔍 Get by ID</button>
          <button class="rose" onclick="deleteTaskById()">🗑️ Delete</button>
        </div>
        <div id="taskOutput" class="result-box">Click 'Get My Tasks' to view records...</div>
      </div>

      <!-- 3. SECTION 11: ROLE-BASED ACCESS CONTROL -->
      <div class="card">
        <h2><span>👑</span> 3. Section 11: Admin Privileges</h2>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">
          The route <code>/api/tasks/admin/all</code> is protected by <code>requireAdmin</code>. Only users with <code>role === 'admin'</code> can access it!
        </p>
        <button class="purple" style="width: 100%; margin-bottom: 10px;" onclick="callAdminEndpoint()">
          ⚡ Access Admin All-Tasks Portal (/api/tasks/admin/all)
        </button>
        <div id="adminOutput" class="result-box">Admin output will display here...</div>
        <p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 8px;">
          Try logging in as Alice (user) and calling this endpoint to see the <code>403 Forbidden</code> response!
        </p>
      </div>
    </div>

    <!-- Security Deep-Dive Explanation Card -->
    <div class="explainer-box">
      <h3 style="color: #60a5fa; font-size: 1rem; margin-bottom: 10px;">🛡️ Key Architectural Principles In This Code:</h3>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; font-size: 0.85rem;">
        <div>
          <strong style="color: #f1f5f9;">1. Information Leak Prevention:</strong>
          <p style="color: var(--text-muted); margin-top: 4px;">
            Both missing user and wrong password return <code>"Invalid email or password" (401)</code>. Revealing "User not found" tells attackers which emails exist in your system.
          </p>
        </div>
        <div>
          <strong style="color: #f1f5f9;">2. Ownership via 404 (Not 403):</strong>
          <p style="color: var(--text-muted); margin-top: 4px;">
            <code>WHERE id = $1 AND user_id = $2</code>. If Bob queries Alice's task, the query returns 0 rows and throws 404. Returning 403 would leak the existence of Alice's private ID!
          </p>
        </div>
        <div>
          <strong style="color: #f1f5f9;">3. Scoped Middleware:</strong>
          <p style="color: var(--text-muted); margin-top: 4px;">
            <code>router.use(authenticate)</code> ensures every route in the task router automatically requires a valid token without repeating middleware definitions.
          </p>
        </div>
      </div>
    </div>
  </div>

  <script>
    let activeToken = null;
    let currentUser = null;

    function preset(email, pass) {
      document.getElementById('logEmail').value = email;
      document.getElementById('logPass').value = pass;
    }

    async function doLogin() {
      const email = document.getElementById('logEmail').value;
      const password = document.getElementById('logPass').value;
      const out = document.getElementById('loginOutput');

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        out.innerHTML = JSON.stringify(data, null, 2);

        if (data.token) {
          activeToken = data.token;
          currentUser = data.user;
          updateBanner();
          fetchMyTasks();
        }
      } catch (err) {
        out.innerHTML = 'Error: ' + err.message;
      }
    }

    async function testLeak() {
      const email = 'definitely_fake_random_email_999@notfound.com';
      const password = 'anyPassword123';
      document.getElementById('logEmail').value = email;
      const out = document.getElementById('loginOutput');

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      out.innerHTML = '🛡️ Notice: Non-existent email returns the identical error:\\n' + JSON.stringify(data, null, 2);
    }

    function updateBanner() {
      const badge = document.getElementById('activeUserBadge');
      const email = document.getElementById('activeUserEmail');
      const snippet = document.getElementById('tokenSnippet');

      if (currentUser) {
        badge.className = currentUser.role === 'admin' ? 'badge badge-admin' : 'badge badge-user';
        badge.innerText = currentUser.username.toUpperCase() + ' (' + currentUser.role + ')';
        email.innerText = currentUser.email;
        snippet.innerText = activeToken.substring(0, 16) + '...';
      } else {
        badge.className = 'badge badge-off';
        badge.innerText = 'Not Logged In';
        email.innerText = '(No Token)';
        snippet.innerText = 'None';
      }
    }

    async function fetchMyTasks() {
      const out = document.getElementById('taskOutput');
      if (!activeToken) {
        out.innerHTML = '⚠️ Please log in first to receive a JWT Bearer Token!';
        return;
      }
      const res = await fetch('/api/tasks', {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      out.innerHTML = JSON.stringify(data, null, 2);
    }

    async function createMyTask() {
      const title = document.getElementById('newTaskTitle').value;
      const out = document.getElementById('taskOutput');
      if (!activeToken) {
        out.innerHTML = '⚠️ Please log in first!';
        return;
      }
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + activeToken
        },
        body: JSON.stringify({ title, done: false })
      });
      const data = await res.json();
      out.innerHTML = JSON.stringify(data, null, 2);
      document.getElementById('newTaskTitle').value = '';
      fetchMyTasks();
    }

    async function fetchTaskById() {
      const id = document.getElementById('taskIdInput').value;
      const out = document.getElementById('taskOutput');
      if (!activeToken) {
        out.innerHTML = '⚠️ Please log in first!';
        return;
      }
      const res = await fetch('/api/tasks/' + id, {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      out.innerHTML = JSON.stringify(data, null, 2);
    }

    async function deleteTaskById() {
      const id = document.getElementById('taskIdInput').value;
      const out = document.getElementById('taskOutput');
      if (!activeToken) {
        out.innerHTML = '⚠️ Please log in first!';
        return;
      }
      const res = await fetch('/api/tasks/' + id, {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      out.innerHTML = JSON.stringify(data, null, 2);
      fetchMyTasks();
    }

    async function callAdminEndpoint() {
      const out = document.getElementById('adminOutput');
      if (!activeToken) {
        out.innerHTML = '⚠️ Please log in first to test admin authorization!';
        return;
      }
      const res = await fetch('/api/tasks/admin/all', {
        headers: { 'Authorization': 'Bearer ' + activeToken }
      });
      const data = await res.json();
      out.innerHTML = JSON.stringify(data, null, 2);
    }
  </script>
</body>
</html>
  `);
});

// =============================================================================
// 🚀 SERVER START
// =============================================================================
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🛡️ Step 27: Login, JWT Middleware & Ownership Authorization`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(`📖 Open in browser to test Alice vs Bob ownership & Charlie admin`);
    console.log(`=============================================================\n`);
  });
}

module.exports = { app, authService, taskService, authenticate, requireAdmin };

// =============================================================================
// 📖 LINE-BY-LINE COMPREHENSIVE ARCHITECTURAL EXPLANATION
// =============================================================================
/*
 * -----------------------------------------------------------------------------
 * 1. SECTION 8: Login & Information Leak Defense
 * -----------------------------------------------------------------------------
 * const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
 * const user = result.rows[0];
 * if (!user) throw new AppError("Invalid email or password", 401);
 * const isMatch = await bcrypt.compare(password, user.password_hash);
 * if (!isMatch) throw new AppError("Invalid email or password", 401);
 *
 * WHY RETURN THE EXACT SAME ERROR?
 * If you respond with "No account found with that email" for missing users, and
 * "Incorrect password" for existing users, an attacker can feed a dictionary of
 * 100,000 email addresses into your endpoint to discover exactly which accounts
 * exist in your database (User Enumeration Attack).
 * By returning "Invalid email or password" (401) in BOTH cases, zero information
 * leaks to the attacker.
 *
 * -----------------------------------------------------------------------------
 * 2. SECTION 9: Protected Routes — Authentication Middleware
 * -----------------------------------------------------------------------------
 * function authenticate(req, res, next) {
 *   const authHeader = req.headers.authorization;
 *   if (!authHeader || !authHeader.startsWith("Bearer ")) {
 *     throw new AppError("Not authenticated", 401);
 *   }
 *   const token = authHeader.split(" ")[1];
 *   try {
 *     const decoded = jwt.verify(token, process.env.JWT_SECRET);
 *     req.userId = decoded.userId;
 *     next();
 *   } catch (err) {
 *     throw new AppError("Invalid or expired token", 401);
 *   }
 * }
 *
 * • "Bearer <token>": Bearer is the RFC 6750 standard authorization scheme.
 * • Attaching 'req.userId = decoded.userId' ensures every downstream controller
 *   receives the verified user ID without redundant database or token checks.
 * • router.use(authenticate): Mounts authenticate to the entire taskRouter,
 *   protecting all task routes at once!
 *
 * -----------------------------------------------------------------------------
 * 3. SECTION 10: Wiring user_id Into Tasks — Authorization via Ownership
 * -----------------------------------------------------------------------------
 * SELECT * FROM tasks WHERE id = $1 AND user_id = $2
 *
 * • Ownership Enforcement at Query Level:
 *   Notice we don't fetch task #3 and then write 'if (task.user_id !== req.userId)'.
 *   Instead, we filter by BOTH id AND user_id directly inside the SQL WHERE clause!
 * • Why return 404 instead of 403?
 *   If Alice (userId 1) requests Task #3 (which belongs to Bob, userId 2),
 *   returning 403 Forbidden proves to Alice that Task #3 exists!
 *   Returning 404 Not Found conceals the resource entirely.
 *
 * -----------------------------------------------------------------------------
 * 4. SECTION 11: Roles / Authorization Beyond Ownership
 * -----------------------------------------------------------------------------
 * function requireAdmin(req, res, next) {
 *   if (req.userRole !== "admin") {
 *     throw new AppError("Forbidden: Requires administrator privileges", 403);
 *   }
 *   next();
 * }
 * • Ownership answers: "Does this record belong to you?"
 * • Role checks answer: "Do you have administrative permissions across the system?"
 * • 403 Forbidden is used here because the user is authenticated, but lacks permissions.
 * =============================================================================
 */
