const express = require('express');
const authController = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.post('/register', authenticate, authorize('admin'), asyncHandler(authController.register));
router.post('/customer/register', asyncHandler(authController.registerCustomer));
router.post('/login', asyncHandler(authController.login));
router.get('/me', authenticate, authController.currentUser);

module.exports = router;
