const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.route('/')
  .get(asyncHandler(categoryController.listCategories))
  .post(asyncHandler(categoryController.createCategory));
router.route('/:id')
  .put(asyncHandler(categoryController.updateCategory))
  .delete(asyncHandler(categoryController.deleteCategory));

module.exports = router;
