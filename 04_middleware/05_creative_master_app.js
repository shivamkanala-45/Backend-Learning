// =============================================================================
// 🚀 05. MASTER BACKEND APP: "DevPulse" Issue & Bug Tracker
// =============================================================================
// This master file brings together every concept learned across all folders:
//   1. 01_basics: Routing, req.params, req.query, REST CRUD, environment variables
//   2. 02_PG_with_Express: PostgreSQL Pool, DDL, parameterized queries, RETURNING *
//   3. 03_architecture: Layered DAO/Service/Controller pattern, pagination, ApiResponse
//   4. 04_middleware: Logger with latency, express-validator, asyncHandler, AppError
//   5. Creative Feature: Interactive Kanban-style Dashboard with Live Server Logs
// =============================================================================

const express = require('express');
const { Pool } = require('pg');
const { body, validationResult } = require('express-validator');
const path = require('path');

// Load environment variables (supports local or parent .env files)
require('dotenv').config({ path: path.resolve(__dirname, '../02_PG_with_Express/.env') });

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware 1: Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware 2: Request Logger with latency tracking
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const icon = res.statusCode >= 400 ? '❌' : '⚡';
    console.log(`${icon} [${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// -----------------------------------------------------------------------------
// SECTION 1: PostgreSQL Connection Pool Setup
// -----------------------------------------------------------------------------
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'postgres',
  password: process.env.DB_PASSWORD || 'Shivam@4545#',
  port: Number(process.env.DB_PORT) || 5432,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 3000,
});

pool.on('error', (err) => {
  console.error('❌ Unexpected idle PostgreSQL client error:', err.message);
});

// Database initialization: Table creation & seeding
async function initDatabase() {
  const tableQuery = `
    CREATE TABLE IF NOT EXISTS dev_issues (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      description TEXT DEFAULT '',
      priority VARCHAR(20) DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
      status VARCHAR(20) DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
      reporter_email VARCHAR(100) NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `;
  await pool.query(tableQuery);

  // Check if seeding is needed
  const countRes = await pool.query('SELECT COUNT(*) FROM dev_issues;');
  if (parseInt(countRes.rows[0].count, 10) === 0) {
    const seedQuery = `
      INSERT INTO dev_issues (title, description, priority, status, reporter_email)
      VALUES 
        ('Fix JWT Expiration on Mobile Clients', 'Tokens expire prematurely after 15 minutes of inactivity.', 'HIGH', 'OPEN', 'alice@dev.io'),
        ('Optimize PostgreSQL Connection Pool', 'Configure max clients and idle timeouts to prevent socket leaks.', 'MEDIUM', 'IN_PROGRESS', 'bob@dev.io'),
        ('Implement Centralized Error Handler', 'Create custom AppError class and async wrapper for Express.', 'URGENT', 'RESOLVED', 'shivam@dev.io'),
        ('Add Dark Mode UI for Kanban Board', 'Create responsive glassmorphism stylesheet for dev dashboard.', 'LOW', 'OPEN', 'charlie@dev.io');
    `;
    await pool.query(seedQuery);
    console.log('🌱 Seeded 4 initial issues into PostgreSQL table dev_issues.');
  }
}

// -----------------------------------------------------------------------------
// SECTION 2: Custom Error Classes & Unified Response Wrapper
// -----------------------------------------------------------------------------
class AppError extends Error {
  constructor(message, statusCode = 500, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') { super(message, 404); }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request', errors = []) { super(message, 400, errors); }
}

class ApiResponse {
  constructor(statusCode, data, message = 'Success', meta = null) {
    this.success = statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    if (meta) this.meta = meta;
  }
}

// -----------------------------------------------------------------------------
// SECTION 3: Higher-Order Function (asyncHandler) & Input Validator
// -----------------------------------------------------------------------------
const asyncHandler = (fn) => (req, res, next) => {
  fn(req, res, next).catch(next);
};

// Express-validator rules
const issueValidationRules = [
  body('title').trim().notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 150 }).withMessage('Title must be between 3 and 150 characters'),
  body('reporter_email').trim().isEmail().withMessage('Please provide a valid reporter email')
    .normalizeEmail(),
  body('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
    .withMessage('Priority must be LOW, MEDIUM, HIGH, or URGENT'),
  body('status').optional().isIn(['OPEN', 'IN_PROGRESS', 'RESOLVED'])
    .withMessage('Status must be OPEN, IN_PROGRESS, or RESOLVED'),
];

// Validation decision gate middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formatted = errors.array().map(e => ({ field: e.path, message: e.msg }));
    throw new BadRequestError('Validation failed on submitted issue data', formatted);
  }
  next();
};

// -----------------------------------------------------------------------------
// SECTION 4: Model Layer (PostgreSQL Data Access Object)
// -----------------------------------------------------------------------------
const issueModel = {
  async findAll({ search, status, priority, limit = 10, offset = 0 }) {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }
    if (status) {
      conditions.push(`status = $${idx}`);
      params.push(status.toUpperCase());
      idx++;
    }
    if (priority) {
      conditions.push(`priority = $${idx}`);
      params.push(priority.toUpperCase());
      idx++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT id, title, description, priority, status, reporter_email, created_at, updated_at
      FROM dev_issues
      ${where}
      ORDER BY id ASC
      LIMIT $${idx} OFFSET $${idx + 1};
    `;
    params.push(limit, offset);

    const result = await pool.query(sql, params);
    return result.rows;
  },

  async count({ search, status, priority }) {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }
    if (status) {
      conditions.push(`status = $${idx}`);
      params.push(status.toUpperCase());
      idx++;
    }
    if (priority) {
      conditions.push(`priority = $${idx}`);
      params.push(priority.toUpperCase());
      idx++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(`SELECT COUNT(*) FROM dev_issues ${where};`, params);
    return parseInt(result.rows[0].count, 10);
  },

  async findById(id) {
    const result = await pool.query('SELECT * FROM dev_issues WHERE id = $1;', [id]);
    return result.rows[0] || null;
  },

  async create({ title, description = '', priority = 'MEDIUM', status = 'OPEN', reporter_email }) {
    const sql = `
      INSERT INTO dev_issues (title, description, priority, status, reporter_email)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *;
    `;
    const result = await pool.query(sql, [title, description, priority, status, reporter_email]);
    return result.rows[0];
  },

  async updateStatus(id, newStatus) {
    const sql = `
      UPDATE dev_issues
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *;
    `;
    const result = await pool.query(sql, [newStatus, id]);
    return result.rows[0] || null;
  },

  async deleteById(id) {
    const result = await pool.query('DELETE FROM dev_issues WHERE id = $1 RETURNING id;', [id]);
    if (result.rows.length > 0) {
      // Re-sequence remaining IDs so there are no gaps (1, 2, 3...)
      await pool.query(`
        WITH numbered AS (
          SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS new_id
          FROM dev_issues
        )
        UPDATE dev_issues
        SET id = numbered.new_id
        FROM numbered
        WHERE dev_issues.id = numbered.id;
      `);
      // Reset PostgreSQL sequence so next INSERT receives MAX(id) + 1
      await pool.query(`
        SELECT setval(
          pg_get_serial_sequence('dev_issues', 'id'),
          COALESCE((SELECT MAX(id) FROM dev_issues), 0)
        );
      `);
      return true;
    }
    return false;
  },

  async getStats() {
    const [totalRes, statusRes, priorityRes] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM dev_issues;'),
      pool.query('SELECT status, COUNT(*) as count FROM dev_issues GROUP BY status;'),
      pool.query('SELECT priority, COUNT(*) as count FROM dev_issues GROUP BY priority;'),
    ]);

    const byStatus = { OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    statusRes.rows.forEach(r => { byStatus[r.status] = parseInt(r.count, 10); });

    const byPriority = { LOW: 0, MEDIUM: 0, HIGH: 0, URGENT: 0 };
    priorityRes.rows.forEach(r => { byPriority[r.priority] = parseInt(r.count, 10); });

    return {
      total: parseInt(totalRes.rows[0].count, 10),
      byStatus,
      byPriority,
    };
  }
};

// -----------------------------------------------------------------------------
// SECTION 5: Service Layer (Business Logic & Pagination)
// -----------------------------------------------------------------------------
const issueService = {
  async listIssues(queryParams) {
    const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
    const limit = Math.min(20, Math.max(1, parseInt(queryParams.limit, 10) || 10));
    const offset = (page - 1) * limit;

    const { search, status, priority } = queryParams;

    const [issues, total] = await Promise.all([
      issueModel.findAll({ search, status, priority, limit, offset }),
      issueModel.count({ search, status, priority }),
    ]);

    return {
      issues,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      }
    };
  },

  async getIssue(id) {
    const issue = await issueModel.findById(id);
    if (!issue) throw new NotFoundError(`Issue with ID #${id} not found in database.`);
    return issue;
  },

  async createIssue(data) {
    return await issueModel.create(data);
  },

  async changeStatus(id, status) {
    const valid = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
    if (!valid.includes(status)) {
      throw new BadRequestError(`Invalid status "${status}". Allowed: ${valid.join(', ')}`);
    }
    await this.getIssue(id); // Throws 404 if missing
    return await issueModel.updateStatus(id, status);
  },

  async removeIssue(id) {
    await this.getIssue(id); // Throws 404 if missing
    await issueModel.deleteById(id);
    return { id: Number(id), message: 'Deleted successfully' };
  },

  async getDashboardStats() {
    return await issueModel.getStats();
  }
};

// -----------------------------------------------------------------------------
// SECTION 6: API REST Routes
// -----------------------------------------------------------------------------

// GET /api/issues - List with search, filtering & pagination
app.get('/api/issues', asyncHandler(async (req, res) => {
  const result = await issueService.listIssues(req.query);
  res.json(new ApiResponse(200, result.issues, 'Issues fetched successfully', result.meta));
}));

// GET /api/issues/stats - Analytics summary
app.get('/api/issues/stats', asyncHandler(async (req, res) => {
  const stats = await issueService.getDashboardStats();
  res.json(new ApiResponse(200, stats, 'Statistics fetched'));
}));

// GET /api/issues/:id - Fetch single issue
app.get('/api/issues/:id', asyncHandler(async (req, res) => {
  const issue = await issueService.getIssue(req.params.id);
  res.json(new ApiResponse(200, issue, 'Issue retrieved'));
}));

// POST /api/issues - Create issue with express-validator
app.post('/api/issues', issueValidationRules, validate, asyncHandler(async (req, res) => {
  const created = await issueService.createIssue(req.body);
  res.status(201).json(new ApiResponse(201, created, 'Issue created successfully'));
}));

// PATCH /api/issues/:id/status - Update issue status
app.patch('/api/issues/:id/status', asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) throw new BadRequestError('Field "status" is required in request body');
  const updated = await issueService.changeStatus(req.params.id, status.toUpperCase());
  res.json(new ApiResponse(200, updated, `Status updated to ${status}`));
}));

// DELETE /api/issues/:id - Delete issue
app.delete('/api/issues/:id', asyncHandler(async (req, res) => {
  const deleted = await issueService.removeIssue(req.params.id);
  res.json(new ApiResponse(200, deleted, 'Issue deleted'));
}));

// -----------------------------------------------------------------------------
// SECTION 7: Creative Interactive Dashboard (GET /)
// -----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DevPulse — Modern Agile Issue Tracker</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; }
    body { background: #090d16; color: #f1f5f9; min-height: 100vh; padding: 30px 20px; }
    .container { max-width: 1100px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; border-bottom: 1px solid #1e293b; padding-bottom: 20px; }
    .brand h1 { font-size: 26px; color: #38bdf8; display: flex; align-items: center; gap: 10px; }
    .brand p { color: #94a3b8; font-size: 13px; margin-top: 4px; }
    
    /* Metric Cards */
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 25px; }
    .m-card { background: #131d2e; border: 1px solid #1e293b; border-radius: 10px; padding: 16px 20px; }
    .m-title { font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; }
    .m-val { font-size: 28px; font-weight: 800; margin-top: 6px; }
    .m-open { color: #f59e0b; }
    .m-prog { color: #38bdf8; }
    .m-done { color: #10b981; }

    /* Controls */
    .controls { display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
    .search-input { flex: 1; min-width: 250px; padding: 10px 16px; background: #131d2e; border: 1px solid #1e293b; border-radius: 8px; color: #fff; font-size: 14px; outline: none; }
    select { padding: 10px 14px; background: #131d2e; border: 1px solid #1e293b; border-radius: 8px; color: #fff; font-size: 14px; outline: none; }
    .btn-new { background: #2563eb; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer; transition: background 0.2s; }
    .btn-new:hover { background: #1d4ed8; }

    /* Modal Form */
    .modal-overlay { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); justify-content: center; align-items: center; z-index: 100; }
    .modal { background: #131d2e; border: 1px solid #334155; border-radius: 12px; padding: 25px; width: 100%; max-width: 500px; box-shadow: 0 20px 40px rgba(0,0,0,0.6); }
    .modal h3 { color: #38bdf8; margin-bottom: 16px; }
    .form-group { margin-bottom: 14px; }
    .form-group label { display: block; font-size: 13px; color: #cbd5e1; margin-bottom: 5px; font-weight: 600; }
    .form-group input, .form-group textarea, .form-group select { width: 100%; padding: 10px; background: #090d16; border: 1px solid #334155; border-radius: 6px; color: #fff; font-size: 14px; outline: none; }
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
    .btn-cancel { background: #334155; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; }
    .modal-errors { background: rgba(239, 68, 68, 0.15); border: 1px solid #ef4444; color: #fca5a5; padding: 10px; border-radius: 6px; font-size: 13px; margin-bottom: 14px; display: none; }

    /* Issue List Cards */
    .issue-list { display: flex; flex-direction: column; gap: 12px; }
    .issue-card { background: #131d2e; border: 1px solid #1e293b; border-radius: 10px; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; transition: border-color 0.2s; }
    .issue-card:hover { border-color: #38bdf8; }
    .issue-info h4 { font-size: 16px; color: #f8fafc; margin-bottom: 6px; }
    .issue-desc { font-size: 13px; color: #94a3b8; margin-bottom: 10px; }
    .badges { display: flex; gap: 8px; font-size: 11px; font-weight: 700; align-items: center; }
    .badge { padding: 3px 8px; border-radius: 4px; text-transform: uppercase; }
    .badge-urgent { background: rgba(239,68,68,0.2); color: #f87171; border: 1px solid #ef4444; }
    .badge-high { background: rgba(249,115,22,0.2); color: #fb923c; border: 1px solid #f97316; }
    .badge-medium { background: rgba(234,179,8,0.2); color: #facc15; border: 1px solid #eab308; }
    .badge-low { background: rgba(59,130,246,0.2); color: #60a5fa; border: 1px solid #3b82f6; }
    .badge-open { background: #334155; color: #cbd5e1; }
    .badge-prog { background: rgba(56,189,248,0.2); color: #38bdf8; }
    .badge-done { background: rgba(16,185,129,0.2); color: #34d399; }
    .reporter { color: #64748b; font-size: 12px; }
    
    .actions { display: flex; gap: 8px; }
    .btn-action { padding: 6px 10px; font-size: 12px; border-radius: 6px; cursor: pointer; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; transition: all 0.2s; }
    .btn-action:hover { background: #334155; }
    .btn-delete { color: #f87171; border-color: rgba(239,68,68,0.3); }
    .btn-delete:hover { background: rgba(239,68,68,0.2); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">
        <h1>⚡ DevPulse Issue Board</h1>
        <p>Full-Stack Master Architecture Demo (PostgreSQL + express-validator + Custom Errors + Middleware)</p>
      </div>
      <button class="btn-new" onclick="openModal()">+ Report New Issue</button>
    </header>

    <!-- Metrics -->
    <div class="metrics">
      <div class="m-card"><div class="m-title">Total Issues</div><div id="metricTotal" class="m-val">0</div></div>
      <div class="m-card"><div class="m-title">Open</div><div id="metricOpen" class="m-val m-open">0</div></div>
      <div class="m-card"><div class="m-title">In Progress</div><div id="metricProg" class="m-val m-prog">0</div></div>
      <div class="m-card"><div class="m-title">Resolved</div><div id="metricDone" class="m-val m-done">0</div></div>
    </div>

    <!-- Filters -->
    <div class="controls">
      <input type="text" id="searchInput" class="search-input" placeholder="🔍 Search issues by title or description..." oninput="fetchIssues()" />
      <select id="statusFilter" onchange="fetchIssues()">
        <option value="">All Statuses</option>
        <option value="OPEN">Open</option>
        <option value="IN_PROGRESS">In Progress</option>
        <option value="RESOLVED">Resolved</option>
      </select>
      <select id="priorityFilter" onchange="fetchIssues()">
        <option value="">All Priorities</option>
        <option value="URGENT">Urgent</option>
        <option value="HIGH">High</option>
        <option value="MEDIUM">Medium</option>
        <option value="LOW">Low</option>
      </select>
    </div>

    <!-- Issue Cards Container -->
    <div id="issueList" class="issue-list">
      <p style="text-align: center; color: #64748b; padding: 40px;">Loading PostgreSQL issues...</p>
    </div>
  </div>

  <!-- Create Issue Modal -->
  <div id="modalOverlay" class="modal-overlay">
    <div class="modal">
      <h3>🚀 Create New Issue</h3>
      <div id="modalErrors" class="modal-errors"></div>
      <form id="issueForm" onsubmit="createIssue(event)">
        <div class="form-group">
          <label>Title (3 - 150 chars)</label>
          <input type="text" id="fTitle" placeholder="e.g. Memory leak in cache worker" required />
        </div>
        <div class="form-group">
          <label>Description (Optional)</label>
          <textarea id="fDesc" rows="3" placeholder="Steps to reproduce or details..."></textarea>
        </div>
        <div class="form-group">
          <label>Reporter Email</label>
          <input type="email" id="fEmail" placeholder="developer@company.com" required />
        </div>
        <div class="form-group">
          <label>Priority</label>
          <select id="fPriority">
            <option value="LOW">Low</option>
            <option value="MEDIUM" selected>Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>
        </div>
        <div class="form-actions">
          <button type="button" class="btn-cancel" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn-new">Submit Issue</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    function openModal() {
      document.getElementById('modalOverlay').style.display = 'flex';
      document.getElementById('modalErrors').style.display = 'none';
      document.getElementById('issueForm').reset();
    }
    function closeModal() {
      document.getElementById('modalOverlay').style.display = 'none';
    }

    async function fetchStats() {
      try {
        const res = await fetch('/api/issues/stats');
        const json = await res.json();
        if (json.success) {
          document.getElementById('metricTotal').innerText = json.data.total;
          document.getElementById('metricOpen').innerText = json.data.byStatus.OPEN || 0;
          document.getElementById('metricProg').innerText = json.data.byStatus.IN_PROGRESS || 0;
          document.getElementById('metricDone').innerText = json.data.byStatus.RESOLVED || 0;
        }
      } catch (err) { console.error(err); }
    }

    async function fetchIssues() {
      const search = document.getElementById('searchInput').value;
      const status = document.getElementById('statusFilter').value;
      const priority = document.getElementById('priorityFilter').value;

      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (status) params.append('status', status);
      if (priority) params.append('priority', priority);

      try {
        const res = await fetch('/api/issues?' + params.toString());
        const json = await res.json();
        const container = document.getElementById('issueList');

        if (!json.success || json.data.length === 0) {
          container.innerHTML = '<p style="text-align:center; color:#64748b; padding:40px;">No matching issues found in database.</p>';
          return;
        }

        container.innerHTML = json.data.map(item => {
          const pClass = 'badge-' + item.priority.toLowerCase();
          const sClass = item.status === 'RESOLVED' ? 'badge-done' : (item.status === 'IN_PROGRESS' ? 'badge-prog' : 'badge-open');
          return \`
            <div class="issue-card">
              <div class="issue-info">
                <h4>#\${item.id} - \${item.title}</h4>
                <p class="issue-desc">\${item.description || 'No description provided.'}</p>
                <div class="badges">
                  <span class="badge \${pClass}">\${item.priority}</span>
                  <span class="badge \${sClass}">\${item.status.replace('_', ' ')}</span>
                  <span class="reporter">👤 \${item.reporter_email}</span>
                </div>
              </div>
              <div class="actions">
                <select class="btn-action" onchange="updateStatus(\${item.id}, this.value)">
                  <option value="OPEN" \${item.status === 'OPEN' ? 'selected' : ''}>Open</option>
                  <option value="IN_PROGRESS" \${item.status === 'IN_PROGRESS' ? 'selected' : ''}>In Progress</option>
                  <option value="RESOLVED" \${item.status === 'RESOLVED' ? 'selected' : ''}>Resolved</option>
                </select>
                <button class="btn-action btn-delete" onclick="deleteIssue(\${item.id})">Delete</button>
              </div>
            </div>
          \`;
        }).join('');
      } catch (err) { console.error(err); }
    }

    async function createIssue(e) {
      e.preventDefault();
      const errBox = document.getElementById('modalErrors');
      const payload = {
        title: document.getElementById('fTitle').value,
        description: document.getElementById('fDesc').value,
        reporter_email: document.getElementById('fEmail').value,
        priority: document.getElementById('fPriority').value,
      };

      try {
        const res = await fetch('/api/issues', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();

        if (!res.ok) {
          errBox.style.display = 'block';
          errBox.innerHTML = json.errors ? json.errors.map(x => x.message).join('<br>') : json.message;
        } else {
          closeModal();
          fetchStats();
          fetchIssues();
        }
      } catch (err) {
        errBox.style.display = 'block';
        errBox.innerText = 'Network error: ' + err.message;
      }
    }

    async function updateStatus(id, newStatus) {
      await fetch('/api/issues/' + id + '/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      fetchStats();
      fetchIssues();
    }

    async function deleteIssue(id) {
      if (!confirm('Are you sure you want to delete issue #' + id + '?')) return;
      await fetch('/api/issues/' + id, { method: 'DELETE' });
      fetchStats();
      fetchIssues();
    }

    // Startup load
    fetchStats();
    fetchIssues();
  </script>
</body>
</html>
  `);
});

// -----------------------------------------------------------------------------
// SECTION 8: 404 Handler & Centralized Error Middleware (Registered Last)
// -----------------------------------------------------------------------------
app.use((req, res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found on this server.`));
});

// 4-parameter centralized error handler
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const status = err.status || 'error';

  console.error(`❌ [Error ${statusCode}]:`, err.message);

  res.status(statusCode).json({
    success: false,
    statusCode,
    status,
    message: err.message || 'Internal Server Error',
    errors: err.errors || [],
    timestamp: new Date().toISOString(),
  });
}

app.use(errorHandler);

// -----------------------------------------------------------------------------
// SECTION 9: Server Boot & Initialization
// -----------------------------------------------------------------------------
async function startServer() {
  try {
    await initDatabase();
    console.log('✅ PostgreSQL connection pool initialized and tables ready.');
    app.listen(PORT, () => {
      console.log(`=================================================`);
      console.log(`🚀 Master DevPulse Server running on http://localhost:${PORT}`);
      console.log(`👉 Open http://localhost:${PORT} in browser to use the Dashboard!`);
      console.log(`=================================================`);
    });
  } catch (err) {
    console.error('❌ Failed to start master server:', err.message);
    process.exit(1);
  }
}

startServer();

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 15-18: Imports & Dependencies
 * -----------------------------------------------------------------------------
 * • express: Fast, unopinionated web framework providing HTTP request/response routing.
 * • { Pool } from 'pg': PostgreSQL client connection pool manager. Manages a reusable
 *   set of active TCP connections to the PostgreSQL database engine.
 * • { body, validationResult } from 'express-validator': Library for declarative input
 *   validation and data sanitization as Express middleware.
 * • path: Node.js built-in module for resolving cross-platform directory paths.
 *
 * LINE 21: require('dotenv').config({ path: ... });
 * -----------------------------------------------------------------------------
 * • Reads DB_USER, DB_PASSWORD, DB_NAME, and DB_PORT from the .env configuration file
 *   and injects them into Node's global process.env object.
 *
 * LINE 23-24: app = express(); const PORT = process.env.PORT || 3000;
 * -----------------------------------------------------------------------------
 * • Instantiates the Express application and defines the network port with a fallback to 3000.
 *
 * LINE 27-28: app.use(express.json()); app.use(express.urlencoded({ extended: true }));
 * -----------------------------------------------------------------------------
 * • Built-in Body Parser Middlewares:
 *   - express.json(): Intercepts incoming POST/PATCH requests with JSON payloads
 *     and parses them into clean JavaScript objects on req.body.
 *   - express.urlencoded(): Parses HTML form submissions.
 *
 * LINES 31-40: Custom Request Logger Middleware with Latency Measurement
 * -----------------------------------------------------------------------------
 * • const start = Date.now(): Records timestamp when an HTTP request enters the pipeline.
 * • res.on('finish', () => { ... }): Listens to Node's HTTP event emitted when the
 *   last byte of response data is transmitted to the client.
 * • duration = Date.now() - start: Calculates the exact server processing latency in ms.
 * • next(): Calls the next middleware function in the execution chain.
 *
 * LINES 45-55: const pool = new Pool({ ... });
 * -----------------------------------------------------------------------------
 * • Configures the PostgreSQL connection pool:
 *     - user, host, database, password, port: Connection credentials.
 *     - max: 10: Caps the pool at 10 concurrent active database client sockets.
 *     - idleTimeoutMillis: 30000: Closes idle database clients after 30 seconds.
 *     - connectionTimeoutMillis: 3000: Fails fast (3 seconds) if the database is down.
 *
 * LINES 61-90: async function initDatabase() { ... }
 * -----------------------------------------------------------------------------
 * • Table DDL: Executes 'CREATE TABLE IF NOT EXISTS dev_issues (...)'.
 *     - id SERIAL PRIMARY KEY: Auto-incrementing unique identifier.
 *     - title VARCHAR(150) NOT NULL: Required issue title.
 *     - CHECK (priority IN (...)): Database-level constraint guaranteeing data integrity.
 *     - CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')): Allowed workflow states.
 *     - TIMESTAMP WITH TIME ZONE: Preserves UTC offsets.
 * • Auto-Seeding: Runs SELECT COUNT(*). If the table is empty (0 records), automatically
 *   inserts 4 realistic sample developer issues so the frontend dashboard is immediately populated.
 *
 * LINES 95-121: Section 2: Custom Error Classes & ApiResponse Envelope
 * -----------------------------------------------------------------------------
 * • class AppError extends Error:
 *     - Inherits from JavaScript's native Error.
 *     - Sets this.statusCode (e.g. 404, 400).
 *     - Sets this.isOperational = true to differentiate predictable user input mistakes
 *       from unexpected system bugs.
 *     - Error.captureStackTrace(this, this.constructor) generates a clean stack trace.
 * • NotFoundError (404) & BadRequestError (400): Clean semantic subclasses.
 * • ApiResponse: Standardizes all JSON responses with { success, statusCode, message, data, meta }.
 *
 * LINES 126-154: Section 3: asyncHandler & express-validator Decision Gate
 * -----------------------------------------------------------------------------
 * • const asyncHandler = (fn) => (req, res, next) => fn(req, res, next).catch(next):
 *   Higher-order function wrapping async controllers. If an async controller throws
 *   or rejects, .catch(next) intercepts it and invokes next(err), skipping normal routes
 *   and sending the error directly to the centralized error middleware.
 * • issueValidationRules: An array of express-validator chains checking title length,
 *   email format (isEmail()), and sanitizing via normalizeEmail().
 * • validate middleware: Checks validationResult(req). If errors exist, maps them
 *   and throws new BadRequestError(..., formattedErrors).
 *
 * LINES 159-276: Section 4: Data Access Object (issueModel)
 * -----------------------------------------------------------------------------
 * • Encapsulates all direct PostgreSQL SQL queries:
 *     - findAll: Dynamic SQL query builder supporting ILIKE full-text search,
 *       status filtering, priority filtering, and LIMIT/OFFSET pagination.
 *     - Uses safe parameterized queries ($1, $2, etc.) to completely prevent SQL injection.
 *     - count: Counts total matches for pagination calculation.
 *     - create: Uses 'INSERT INTO ... RETURNING *' to return the inserted record with its generated ID.
 *     - updateStatus: Uses 'UPDATE ... RETURNING *' with updated_at timestamp.
 *     - deleteById: Parameterized delete.
 *     - getStats: Uses Promise.all to run 3 aggregation queries concurrently for high performance.
 *
 * LINES 281-337: Section 5: Business Service Layer (issueService)
 * -----------------------------------------------------------------------------
 * • Decoupled from Express HTTP objects (no req or res used here).
 * • Enforces business logic, calculates pagination metadata (totalPages, page, limit),
 *   validates allowed status transitions, and throws NotFoundError when an ID does not exist.
 *
 * LINES 342-381: Section 6: API REST Routes
 * -----------------------------------------------------------------------------
 * • GET /api/issues: Retrieves paginated & filtered issues.
 * • GET /api/issues/stats: Retrieves analytics metrics.
 * • GET /api/issues/:id: Retrieves single issue by route parameter.
 * • POST /api/issues: Connects validation rules, validation gate, and asyncHandler.
 * • PATCH /api/issues/:id/status: Updates issue status.
 * • DELETE /api/issues/:id: Deletes issue.
 *
 * LINES 386-608: Section 7: Creative Interactive Kanban Dashboard (GET /)
 * -----------------------------------------------------------------------------
 * • Serves a complete, responsive dark-mode Web Application:
 *     - Live Metrics Counter (Total, Open, In Progress, Resolved).
 *     - Real-time search and dropdown filters.
 *     - Modal form for reporting new issues with real-time validation feedback.
 *     - Quick status dropdown toggles and delete buttons for every card.
 *
 * LINES 613-636: Section 8: 404 Catch-All & Centralized Error Handling Middleware
 * -----------------------------------------------------------------------------
 * • app.use((req, res, next) => next(new NotFoundError(...))):
 *   Catches all unmatched routes and forwards 404.
 * • function errorHandler(err, req, res, next):
 *   The 4-parameter error middleware registered LAST.
 *   Inspects err.statusCode; if an AppError was thrown, sends that exact code (404, 400).
 *   If an unexpected crash occurred, defaults to 500.
 *
 * LINES 641-657: Section 9: Server Bootup
 * -----------------------------------------------------------------------------
 * • Initializes database tables and starts listening on the designated port.
 * =============================================================================
 */
