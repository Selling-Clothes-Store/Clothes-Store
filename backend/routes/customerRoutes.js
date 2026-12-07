const express = require('express');
const customerController = require('../controllers/customerController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.route('/')
  .get(asyncHandler(customerController.listCustomers))
  .post(asyncHandler(customerController.createCustomer));
router.route('/:id')
  .get(asyncHandler(customerController.getCustomer))
  .put(asyncHandler(customerController.updateCustomer))
  .delete(asyncHandler(customerController.deleteCustomer));

module.exports = router;
