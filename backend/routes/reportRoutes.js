const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.get('/daily', (request, response, next) => {
  Promise.resolve(reportController.getSalesReport(request, response, 'daily')).catch(next);
});
router.get('/weekly', (request, response, next) => {
  Promise.resolve(reportController.getSalesReport(request, response, 'weekly')).catch(next);
});
router.get('/monthly', (request, response, next) => {
  Promise.resolve(reportController.getSalesReport(request, response, 'monthly')).catch(next);
});
router.get('/inventory', asyncHandler(reportController.getInventoryReport));

module.exports = router;
