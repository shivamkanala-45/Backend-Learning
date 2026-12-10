const taskService = require('../services/taskService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const STATUS_CODES = require('../constants/statusCodes');

/**
 * Controller handling task statistics & dashboard metrics.
 */
const getStats = asyncHandler(async (req, res) => {
  const stats = await taskService.getTaskStats();
  res
    .status(STATUS_CODES.OK)
    .json(new ApiResponse(STATUS_CODES.OK, stats, 'Task statistics retrieved successfully'));
});

module.exports = {
  getStats,
};

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-4: Imports (Service, asyncHandler wrapper, ApiResponse, and Status Codes).
 *
 * LINES 9-14: const getStats = asyncHandler(async (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Handles HTTP GET /api/v1/stats requests.
 * • Invokes taskService.getTaskStats() to get aggregated metrics (total tasks,
 *   counts grouped by status and priority).
 * • Wraps results into standard ApiResponse with 200 OK.
 * =============================================================================
 */

