const express = require('express');
const salesController = require('../controllers/salesController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.route('/')
  .get(asyncHandler(salesController.listSales))
  .post(asyncHandler(salesController.createSale));
router.get('/:id', asyncHandler(salesController.getSale));

module.exports = router;
