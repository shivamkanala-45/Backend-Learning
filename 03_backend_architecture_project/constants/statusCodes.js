/**
 * Standard HTTP Status Codes constants for backend architecture.
 */
const STATUS_CODES = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_SERVER_ERROR: 500,
};

module.exports = STATUS_CODES;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINES 4-16: const STATUS_CODES = { ... };
 * -----------------------------------------------------------------------------
 * • Purpose: Enforces the clean-code principle of "No Magic Numbers" in your codebase.
 * • Why use named constants instead of raw numbers?
 *     Instead of writing res.status(404) or res.status(201) everywhere, writing
 *     res.status(STATUS_CODES.NOT_FOUND) or res.status(STATUS_CODES.CREATED) makes
 *     code self-documenting and eliminates typos.
 * • Common HTTP status categories:
 *     - 2xx: Success (200 OK, 201 Created, 204 No Content)
 *     - 4xx: Client Errors (400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict)
 *     - 5xx: Server Errors (500 Internal Server Error)
 * =============================================================================
 */

