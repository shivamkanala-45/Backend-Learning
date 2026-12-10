const taskService = require('../services/taskService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const STATUS_CODES = require('../constants/statusCodes');

/**
 * Controller handling task HTTP requests.
 */
const getTasks = asyncHandler(async (req, res) => {
  const { tasks, meta } = await taskService.getAllTasks(req.query);
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, tasks, 'Tasks retrieved successfully', meta));
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.params.id);
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, task, 'Task details retrieved successfully'));
});

const createTask = asyncHandler(async (req, res) => {
  const newTask = await taskService.createTask(req.body);
  res
    .status(STATUS_CODES.CREATED)
    .json(new ApiResponse(STATUS_CODES.CREATED, newTask, 'Task created successfully'));
});

const updateTask = asyncHandler(async (req, res) => {
  const updatedTask = await taskService.updateTask(req.params.id, req.body);
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, updatedTask, 'Task updated successfully'));
});

const updateTaskStatus = asyncHandler(async (req, res) => {
  const updatedTask = await taskService.updateTaskStatus(req.params.id, req.body.status);
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, updatedTask, 'Task status updated successfully'));
});

const deleteTask = asyncHandler(async (req, res) => {
  const deletedData = await taskService.deleteTask(req.params.id);
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, deletedData, 'Task deleted successfully'));
});

module.exports = {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
};

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-4: Imports & Clean Architecture Principles
 * -----------------------------------------------------------------------------
 * • taskService: Injected to perform all business logic operations.
 * • asyncHandler: Wraps async handlers to automatically direct rejections to global error handler.
 * • ApiResponse: Enforces standardized JSON envelope responses.
 * • STATUS_CODES: Named constants for clean semantic status codes (OK, CREATED, etc.).
 *
 * LINES 9-14: const getTasks = asyncHandler(async (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Receives query string parameters (search, status, priority, page, limit).
 * • Forwards req.query to taskService.getAllTasks().
 * • Returns 200 OK along with data array and pagination metadata.
 *
 * LINES 16-21: const getTaskById = asyncHandler(...)
 * -----------------------------------------------------------------------------
 * • Extracts :id from req.params.
 * • Calls service. If task is not found, service throws ApiError(404), which
 *   asyncHandler catches and sends to error middleware automatically!
 *
 * LINES 23-28: const createTask = asyncHandler(...)
 * -----------------------------------------------------------------------------
 * • Extracts validated body from req.body.
 * • Calls service to insert row in DB, returning HTTP 201 Created.
 *
 * LINES 30-49: updateTask, updateTaskStatus, deleteTask
 * -----------------------------------------------------------------------------
 * • Concise, high-level controller endpoints that delegate completely to the service layer.
 * =============================================================================
 */

