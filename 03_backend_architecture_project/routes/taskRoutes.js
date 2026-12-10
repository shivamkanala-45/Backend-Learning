const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const {
  validateTaskPayload,
  validateStatusPayload,
} = require('../middlewares/validateMiddleware');

/**
 * Task REST API Routes
 * Base URL: /api/v1/tasks
 */

// GET all tasks & POST create new task
router
  .route('/')
  .get(taskController.getTasks)
  .post(validateTaskPayload, taskController.createTask);

// GET task by id, PUT update task, DELETE task
router
  .route('/:id')
  .get(taskController.getTaskById)
  .put(validateTaskPayload, taskController.updateTask)
  .delete(taskController.deleteTask);

// PATCH update status only
router
  .route('/:id/status')
  .patch(validateStatusPayload, taskController.updateTaskStatus);

module.exports = router;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-7: Router setup & Middleware imports
 * -----------------------------------------------------------------------------
 * • express.Router(): Creates an isolated, modular mini-Express router instance.
 * • validateTaskPayload & validateStatusPayload: Route-level middleware to validate bodies.
 *
 * LINES 15-18: router.route('/')
 * -----------------------------------------------------------------------------
 * • Method Chaining: router.route('/') allows defining multiple HTTP methods (GET, POST)
 *   on the same URL path without repeating the path string.
 * • .get(taskController.getTasks): Fetches tasks with filters & pagination.
 * • .post(validateTaskPayload, taskController.createTask):
 *   Notice the middleware order! 'validateTaskPayload' executes FIRST; if valid,
 *   calls next() to enter 'taskController.createTask'.
 *
 * LINES 21-25: router.route('/:id')
 * -----------------------------------------------------------------------------
 * • Chained GET (fetch single), PUT (full update with validation), and DELETE.
 *
 * LINES 28-30: router.route('/:id/status')
 * -----------------------------------------------------------------------------
 * • .patch(validateStatusPayload, taskController.updateTaskStatus):
 *   Specialized endpoint for lightweight status toggles.
 * =============================================================================
 */

