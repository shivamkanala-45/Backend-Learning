const taskModel = require('../models/taskModel');
const ApiError = require('../utils/ApiError');
const STATUS_CODES = require('../constants/statusCodes');

/**
 * Task Service Layer.
 * Houses business rules, pagination logic, data transformations, and model calls.
 */
const taskService = {
  /**
   * Fetch all tasks with filtering, search, & pagination.
   */
  async getAllTasks(queryParams) {
    const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(queryParams.limit, 10) || 10));
    const offset = (page - 1) * limit;

    const { search, priority, status } = queryParams;

    const [tasks, totalItems] = await Promise.all([
      taskModel.findAll({ search, priority, status, limit, offset }),
      taskModel.countAll({ search, priority, status }),
    ]);

    const totalPages = Math.ceil(totalItems / limit) || 1;

    return {
      tasks,
      meta: {
        totalItems,
        itemCount: tasks.length,
        itemsPerPage: limit,
        currentPage: page,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  },

  /**
   * Fetch single task by ID or throw 404 ApiError.
   */
  async getTaskById(taskId) {
    const id = parseInt(taskId, 10);
    if (isNaN(id)) {
      throw new ApiError(STATUS_CODES.BAD_REQUEST, 'Task ID must be a valid integer.');
    }

    const task = await taskModel.findById(id);
    if (!task) {
      throw new ApiError(STATUS_CODES.NOT_FOUND, `Task with ID ${id} not found.`);
    }

    return task;
  },

  /**
   * Create a new task.
   */
  async createTask(taskData) {
    return await taskModel.create(taskData);
  },

  /**
   * Update existing task by ID.
   */
  async updateTask(taskId, updateData) {
    const task = await this.getTaskById(taskId);
    return await taskModel.update(task.id, updateData);
  },

  /**
   * Update task status by ID.
   */
  async updateTaskStatus(taskId, status) {
    const task = await this.getTaskById(taskId);
    return await taskModel.updateStatus(task.id, status);
  },

  /**
   * Delete task by ID.
   */
  async deleteTask(taskId) {
    const task = await this.getTaskById(taskId);
    await taskModel.deleteById(task.id);
    return { id: task.id };
  },

  /**
   * Get task analytics / aggregate statistics.
   */
  async getTaskStats() {
    return await taskModel.getStats();
  },
};

module.exports = taskService;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-8: The Service Layer Pattern
 * -----------------------------------------------------------------------------
 * • What is a Service Layer? The layer that contains all CORE BUSINESS LOGIC.
 * • Why separate Controllers and Services?
 *     - Controllers should only care about HTTP (getting req.body, returning res.status).
 *     - Services don't know or care about Express! They receive pure JavaScript parameters,
 *       enforce business constraints, calculate pagination formulas, and coordinate data calls.
 *
 * LINES 13-38: async getAllTasks(queryParams)
 * -----------------------------------------------------------------------------
 * • Pagination Formulas:
 *     - page = Math.max(1, ...): Ensures page cannot be 0 or negative.
 *     - limit = Math.min(50, ...): Caps max results per request at 50 to prevent DDoS.
 *     - offset = (page - 1) * limit: Skips items from preceding pages.
 * • Promise.all([...]): Concurrently fetches matching tasks and total item count.
 * • Rich Meta: Builds full pagination metadata (totalPages, hasNextPage, hasPrevPage)
 *   empowering frontends to build pagination controls.
 *
 * LINES 44-56: async getTaskById(taskId)
 * -----------------------------------------------------------------------------
 * • Validates that ID is numeric.
 * • Throws ApiError(404) if record is missing.
 *
 * LINES 68-88: updateTask, updateTaskStatus, deleteTask
 * -----------------------------------------------------------------------------
 * • Reusable flow: Each method calls 'await this.getTaskById(taskId)' first,
 *   guaranteeing an automatic 404 check before attempting database modifications.
 * =============================================================================
 */

