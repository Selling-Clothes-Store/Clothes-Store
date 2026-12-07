const express = require('express');
const storefrontController = require('../controllers/storefrontController');
const salesController = require('../controllers/salesController');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, authorize('customer'));

router.get('/products', asyncHandler(storefrontController.listProducts));
router.route('/wishlist')
  .get(asyncHandler(storefrontController.getWishlist))
  .put(asyncHandler(storefrontController.updateWishlist));
router.route('/profile')
  .get(asyncHandler(storefrontController.getProfile))
  .put(asyncHandler(storefrontController.updateProfile));
router.route('/orders')
  .get(asyncHandler(storefrontController.listOrders))
  .post(asyncHandler(async (request, response) => {
    request.body.customer = request.user.customer;
    await salesController.createSale(request, response);
  }));
router.get('/orders/:id', asyncHandler(storefrontController.getOrder));

module.exports = router;
