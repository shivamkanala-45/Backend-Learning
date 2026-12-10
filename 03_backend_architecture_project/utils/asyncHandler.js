/**
 * Higher-order function that wraps asynchronous Express route handlers.
 * Automatically catches any rejected Promises and forwards the error to next().
 * 
 * @param {Function} requestHandler - Async controller function (req, res, next)
 * @returns {Function} Express middleware handler
 */
const asyncHandler = (requestHandler) => {
  return (req, res, next) => {
    Promise.resolve(requestHandler(req, res, next)).catch((err) => next(err));
  };
};

module.exports = asyncHandler;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 8-12: const asyncHandler = (requestHandler) => { ... }
 * -----------------------------------------------------------------------------
 * • What it is: A Higher-Order Function (a function that takes a function and returns a new function).
 * • The Problem it Solves: In Express, if an async route handler throws an error
 *   or rejects a promise (e.g. database disconnect), Express cannot automatically
 *   catch it unless you wrap EVERY controller in a repetitive try/catch block.
 * • How it Works:
 *     1. It returns an Express middleware signature: (req, res, next).
 *     2. Promise.resolve(requestHandler(req, res, next)): Executes the async controller.
 *     3. .catch((err) => next(err)): If ANY error occurs inside the controller,
 *        it automatically catches it and passes it to next(err), routing it straight
 *        into your global centralized errorMiddleware!
 * • Result: Clean, elegant controllers completely free of boilerplate try/catch blocks!
 * =============================================================================
 */

