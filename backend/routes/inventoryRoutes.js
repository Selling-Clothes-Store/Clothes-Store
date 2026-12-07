const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('admin', 'staff'));

router.get('/', asyncHandler(inventoryController.getInventory));
router.put('/:id', asyncHandler(inventoryController.updateInventory));

module.exports = router;
