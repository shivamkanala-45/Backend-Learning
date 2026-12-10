const db = require('../config/db');

/**
 * Task Model / Data Access Object (DAO)
 * Handles all PostgreSQL direct queries safely using parameterized queries ($1, $2).
 */
const taskModel = {
  /**
   * Fetch tasks with dynamic filtering, searching, and pagination.
   */
  async findAll({ search, priority, status, limit = 10, offset = 0 }) {
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (search) {
      conditions.push(`(title ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (priority) {
      conditions.push(`priority = $${paramIndex}`);
      params.push(priority.toUpperCase());
      paramIndex++;
    }

    if (status) {
      conditions.push(`status = $${paramIndex}`);
      params.push(status.toUpperCase());
      paramIndex++;
    }

    let whereClause = '';
    if (conditions.length > 0) {
      whereClause = `WHERE ${conditions.join(' AND ')}`;
    }

    const queryText = `
      SELECT id, title, description, priority, status, created_at, updated_at
      FROM tasks
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1};
    `;

    params.push(limit, offset);

    const result = await db.query(queryText, params);
    return result.rows;
  },

  /**
   * Count total tasks matching criteria (for pagination metadata).
   */
  async countAll({ search, priority, status }) {
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (search) {
      conditions.push(`(title ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (priority) {
      conditions.push(`priority = $${paramIndex}`);
      params.push(priority.toUpperCase());
      paramIndex++;
    }

    if (status) {
      conditions.push(`status = $${paramIndex}`);
      params.push(status.toUpperCase());
      paramIndex++;
    }

    let whereClause = '';
    if (conditions.length > 0) {
      whereClause = `WHERE ${conditions.join(' AND ')}`;
    }

    const queryText = `SELECT COUNT(*) FROM tasks ${whereClause};`;
    const result = await db.query(queryText, params);
    return parseInt(result.rows[0].count, 10);
  },

  /**
   * Find single task by ID.
   */
  async findById(id) {
    const queryText = `
      SELECT id, title, description, priority, status, created_at, updated_at
      FROM tasks
      WHERE id = $1;
    `;
    const result = await db.query(queryText, [id]);
    return result.rows[0] || null;
  },

  /**
   * Insert new task.
   */
  async create({ title, description = '', priority = 'MEDIUM', status = 'PENDING' }) {
    const queryText = `
      INSERT INTO tasks (title, description, priority, status)
      VALUES ($1, $2, $3, $4)
      RETURNING id, title, description, priority, status, created_at, updated_at;
    `;
    const values = [title.trim(), description.trim(), priority.toUpperCase(), status.toUpperCase()];
    const result = await db.query(queryText, values);
    return result.rows[0];
  },

  /**
   * Full update of task details.
   */
  async update(id, { title, description, priority, status }) {
    const queryText = `
      UPDATE tasks
      SET title = COALESCE($1, title),
          description = COALESCE($2, description),
          priority = COALESCE($3, priority),
          status = COALESCE($4, status),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING id, title, description, priority, status, created_at, updated_at;
    `;
    const values = [
      title ? title.trim() : null,
      description !== undefined ? description.trim() : null,
      priority ? priority.toUpperCase() : null,
      status ? status.toUpperCase() : null,
      id,
    ];
    const result = await db.query(queryText, values);
    return result.rows[0] || null;
  },

  /**
   * Partial update: update status only.
   */
  async updateStatus(id, status) {
    const queryText = `
      UPDATE tasks
      SET status = $1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, title, description, priority, status, created_at, updated_at;
    `;
    const result = await db.query(queryText, [status.toUpperCase(), id]);
    return result.rows[0] || null;
  },

  /**
   * Delete task by ID.
   */
  async deleteById(id) {
    const queryText = `
      DELETE FROM tasks
      WHERE id = $1
      RETURNING id;
    `;
    const result = await db.query(queryText, [id]);
    return result.rows.length > 0;
  },

  /**
   * Fetch aggregate task statistics.
   */
  async getStats() {
    const totalQuery = `SELECT COUNT(*) FROM tasks;`;
    const statusQuery = `
      SELECT status, COUNT(*) as count
      FROM tasks
      GROUP BY status;
    `;
    const priorityQuery = `
      SELECT priority, COUNT(*) as count
      FROM tasks
      GROUP BY priority;
    `;

    const [totalRes, statusRes, priorityRes] = await Promise.all([
      db.query(totalQuery),
      db.query(statusQuery),
      db.query(priorityQuery),
    ]);

    const total = parseInt(totalRes.rows[0].count, 10);
    const byStatus = { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0 };
    statusRes.rows.forEach((row) => {
      byStatus[row.status] = parseInt(row.count, 10);
    });

    const byPriority = { LOW: 0, MEDIUM: 0, HIGH: 0, URGENT: 0 };
    priorityRes.rows.forEach((row) => {
      byPriority[row.priority] = parseInt(row.count, 10);
    });

    return { total, byStatus, byPriority };
  },
};

module.exports = taskModel;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINES 7-51: async findAll({ search, priority, status, limit, offset })
 * -----------------------------------------------------------------------------
 * • Dynamic SQL Query Builder:
 *     - Builds a parameterized query on-the-fly based on which filters are supplied.
 *     - paramIndex ($1, $2, etc.): Dynamically tracks index of parameters to prevent SQL injection.
 *     - ILIKE: PostgreSQL's case-insensitive pattern matching keyword for full-text search.
 *     - LIMIT $n OFFSET $m: Implements standard pagination (e.g. limit 10, offset 20 = page 3).
 *
 * LINES 56-87: async countAll(...)
 * -----------------------------------------------------------------------------
 * • Runs SELECT COUNT(*) with the exact same WHERE conditions as findAll.
 *   This gives the frontend total matching item counts so it can render page numbers.
 *
 * LINES 92-100: async findById(id)
 * -----------------------------------------------------------------------------
 * • Fetches single record by primary key id using parameterized query [$1].
 *
 * LINES 105-114: async create({ title, description, priority, status })
 * -----------------------------------------------------------------------------
 * • Inserts a new task and uses 'RETURNING *' to fetch the generated id and timestamps.
 *
 * LINES 119-139: async update(id, { title, description, priority, status })
 * -----------------------------------------------------------------------------
 * • COALESCE($1, title): Powerful SQL function! If $1 is NULL, it preserves the existing
 *   column value. This allows updating only the fields that changed.
 *
 * LINES 172-203: async getStats()
 * -----------------------------------------------------------------------------
 * • Promise.all([...]): Executes three SQL aggregation queries (total, group by status,
 *   group by priority) CONCURRENTLY in parallel for maximum database performance.
 * • Aggregates rows into a clean JavaScript summary object for analytics dashboards.
 * =============================================================================
 */

