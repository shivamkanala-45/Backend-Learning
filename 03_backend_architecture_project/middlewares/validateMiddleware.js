const ApiError = require('../utils/ApiError');
const STATUS_CODES = require('../constants/statusCodes');

/**
 * Validates request payload for creating/updating tasks.
 */
const validateTaskPayload = (req, res, next) => {
  const { title, priority, status } = req.body;
  const errors = [];

  // Check title
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    errors.push('Title is required and must be a non-empty string.');
  } else if (title.trim().length < 3) {
    errors.push('Title must be at least 3 characters long.');
  }

  // Check priority if provided
  const validPriorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
  if (priority && !validPriorities.includes(priority.toUpperCase())) {
    errors.push(`Priority must be one of: ${validPriorities.join(', ')}.`);
  }

  // Check status if provided
  const validStatuses = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];
  if (status && !validStatuses.includes(status.toUpperCase())) {
    errors.push(`Status must be one of: ${validStatuses.join(', ')}.`);
  }

  if (errors.length > 0) {
    throw new ApiError(STATUS_CODES.BAD_REQUEST, 'Validation failed for task data', errors);
  }

  next();
};

/**
 * Validates status update payload.
 */
const validateStatusPayload = (req, res, next) => {
  const { status } = req.body;
  const validStatuses = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];

  if (!status || !validStatuses.includes(status.toUpperCase())) {
    throw new ApiError(
      STATUS_CODES.BAD_REQUEST,
      `Invalid status. Valid values: ${validStatuses.join(', ')}`
    );
  }

  next();
};

module.exports = {
  validateTaskPayload,
  validateStatusPayload,
};

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINES 7-35: const validateTaskPayload = (req, res, next) => { ... }
 * -----------------------------------------------------------------------------
 * • Purpose: Route-level input validation middleware.
 * • Why validate in middleware before the controller?
 *     Keeps controllers clean and focused strictly on application orchestration.
 *     Malformed requests get rejected early before querying the database!
 * • How errors are accumulated:
 *     - Gathers all failed checks into an 'errors' array instead of stopping at the first mistake.
 *     - Validates 'title': Must exist, must be non-empty string, min 3 characters.
 *     - Validates 'priority': Whitelist check against ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].
 *     - Validates 'status': Whitelist check against ['PENDING', 'IN_PROGRESS', 'COMPLETED'].
 * • Throwing ApiError:
 *     If errors.length > 0, throws ApiError(400, ..., errors). Because it is inside Express
 *     middleware, the error is routed to errorMiddleware and formatted for the client.
 * • next(): If all checks pass, passes control to the actual controller.
 *
 * LINES 40-52: const validateStatusPayload = (req, res, next) => { ... }
 * -----------------------------------------------------------------------------
 * • Specialized validator for PATCH /api/v1/tasks/:id/status endpoint.
 * • Ensures only valid state transitions occur.
 * =============================================================================
 */

