/**
 * Custom operational error class for consistent backend error handling.
 */
class ApiError extends Error {
  /**
   * @param {number} statusCode - HTTP status code (e.g. 400, 404, 500)
   * @param {string} message - Error description message
   * @param {Array} errors - Optional list of specific validation errors
   * @param {string} stack - Optional custom stack trace
   */
  constructor(statusCode, message = 'Something went wrong', errors = [], stack = '') {
    super(message);
    this.statusCode = statusCode;
    this.data = null;
    this.message = message;
    this.success = false;
    this.errors = errors;
    this.isOperational = true; // Marks expected operational errors vs unexpected crashes

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

module.exports = ApiError;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 4: class ApiError extends Error { ... }
 * -----------------------------------------------------------------------------
 * • What it does: Creates a custom Error subclass extending JavaScript's built-in Error.
 * • Why subclass Error? Standard JavaScript Error objects only have a 'message' and
 *   'stack' trace. They do not store HTTP status codes (400, 404), error payload lists,
 *   or operational flags needed by REST APIs.
 *
 * LINE 12: super(message);
 * -----------------------------------------------------------------------------
 * • Calls the parent Error constructor to ensure the standard message property
 *   and prototype chain are correctly initialized.
 *
 * LINES 13-18: Custom Properties:
 * -----------------------------------------------------------------------------
 * • this.statusCode: The appropriate HTTP response code (e.g. 404).
 * • this.success = false: Standard boolean contract for failed API responses.
 * • this.errors = errors: Useful for sending array of field validation mistakes.
 * • this.isOperational = true: Distinguishes known user/input errors (like invalid password)
 *   from critical system bugs (like programmer syntax errors or null pointer crashes).
 *
 * LINES 20-24: Error.captureStackTrace(this, this.constructor);
 * -----------------------------------------------------------------------------
 * • Generates a clean stack trace pointing directly to where the ApiError was instantiated,
 *   omitting internal constructor clutter.
 * =============================================================================
 */

