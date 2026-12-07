const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.get('/stats', asyncHandler(dashboardController.getStats));
router.get('/recent-sales', asyncHandler(dashboardController.getRecentSales));
router.get('/top-products', asyncHandler(dashboardController.getTopProducts));

module.exports = router;
