/**
 * Standardized API Response payload wrapper.
 * Ensures consistent JSON responses across all controllers.
 */
class ApiResponse {
  /**
   * @param {number} statusCode - HTTP status code
   * @param {any} data - Response payload (object, array, null)
   * @param {string} message - Success message
   * @param {object} meta - Optional metadata (pagination info, stats, etc.)
   */
  constructor(statusCode, data, message = 'Success', meta = null) {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
    if (meta) {
      this.meta = meta;
    }
  }
}

module.exports = ApiResponse;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: class ApiResponse { ... }
 * -----------------------------------------------------------------------------
 * • Purpose: Standardizes the JSON envelope structure across every route in the API.
 * • Why standardized responses matter: Frontend developers (React, Vue, mobile apps)
 *   can rely on consistent response shapes everywhere (always checking response.data.success,
 *   response.data.data, response.data.message) instead of random varied response keys.
 *
 * LINE 14: this.success = statusCode < 400;
 * -----------------------------------------------------------------------------
 * • Any HTTP status code below 400 (200, 201, 204) is automatically flagged as success: true.
 *
 * LINES 16-19: Data & Meta:
 * -----------------------------------------------------------------------------
 * • this.data = data: Contains the actual payload (user array, task object, etc.).
 * • this.meta = meta: Optional metadata container for page numbers, total counts, or execution stats.
 * =============================================================================
 */

