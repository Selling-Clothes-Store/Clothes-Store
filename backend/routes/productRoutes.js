const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.route('/')
  .get(asyncHandler(productController.listProducts))
  .post(asyncHandler(productController.createProduct));
router.route('/:id')
  .get(asyncHandler(productController.getProduct))
  .put(asyncHandler(productController.updateProduct))
  .delete(asyncHandler(productController.deleteProduct));

module.exports = router;
