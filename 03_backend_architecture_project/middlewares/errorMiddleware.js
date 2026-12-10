const ApiError = require('../utils/ApiError');
const STATUS_CODES = require('../constants/statusCodes');

/**
 * Global Error Handling Middleware.
 * Standardizes error responses across the entire Express backend.
 */
const errorMiddleware = (err, req, res, next) => {
  let error = err;

  // Handle PostgreSQL specific DB errors (e.g. unique constraint violation, invalid syntax)
  if (err.code) {
    if (err.code === '23505') {
      error = new ApiError(STATUS_CODES.CONFLICT, 'Duplicate entry already exists in database.');
    } else if (err.code === '22P02') {
      error = new ApiError(STATUS_CODES.BAD_REQUEST, 'Invalid database data type / syntax.');
    }
  }

  // If error is not an instance of ApiError, wrap it into a 500 Internal Server Error
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || STATUS_CODES.INTERNAL_SERVER_ERROR;
    const message = error.message || 'Internal Server Error';
    error = new ApiError(statusCode, message, [], err.stack);
  }

  // Build clean JSON error response
  const response = {
    success: false,
    statusCode: error.statusCode,
    message: error.message,
    errors: error.errors || [],
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
  };

  res.status(error.statusCode).json(response);
};

/**
 * 404 Route Not Found Middleware.
 */
const notFoundHandler = (req, res, next) => {
  const error = new ApiError(
    STATUS_CODES.NOT_FOUND,
    `Route ${req.originalUrl} not found on this server.`
  );
  next(error);
};

module.exports = {
  errorMiddleware,
  notFoundHandler,
};

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 8: const errorMiddleware = (err, req, res, next) => { ... }
 * -----------------------------------------------------------------------------
 * • ⚠️ The 4-Argument Rule in Express: Express checks fn.length === 4 to distinguish
 *   error-handling middleware from normal middleware. If you omit 'next', Express
 *   treats it as regular middleware and will not route caught errors to it!
 *
 * LINES 12-18: PostgreSQL Error Code Normalization:
 * -----------------------------------------------------------------------------
 * • err.code === '23505': PostgreSQL standard code for 'unique_violation'. Converts
 *   cryptic database errors into a friendly 409 Conflict response.
 * • err.code === '22P02': PostgreSQL code for 'invalid_text_representation' (e.g. passing
 *   text into an integer column). Converts to 400 Bad Request.
 *
 * LINES 20-25: Generic Error Fallback:
 * -----------------------------------------------------------------------------
 * • Catches unexpected runtime crashes (like TypeError: Cannot read property of undefined)
 *   and wraps them into an ApiError with status 500 Internal Server Error.
 *
 * LINES 28-35: Response Payload & Security:
 * -----------------------------------------------------------------------------
 * • Returns standardized JSON error object.
 * • ...(process.env.NODE_ENV === 'development' && { stack: error.stack }):
 *   ⚠️ Critical Security Practice: Stack traces contain sensitive internal server paths
 *   and line numbers. They are only included in development mode, and hidden in production!
 *
 * LINES 42-48: const notFoundHandler = (req, res, next) => { ... }
 * -----------------------------------------------------------------------------
 * • Catches all unregistered URLs and forwards an ApiError(404) via next(error).
 * =============================================================================
 */

