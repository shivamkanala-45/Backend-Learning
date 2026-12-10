const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');

/**
 * Stats REST API Routes
 * Base URL: /api/v1/stats
 */
router.get('/', statsController.getStats);

module.exports = router;

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 1-3: Express Router initialization and controller import.
 *
 * LINE 9: router.get('/', statsController.getStats);
 * -----------------------------------------------------------------------------
 * • Routes GET requests to /api/v1/stats directly to the getStats controller.
 * =============================================================================
 */

