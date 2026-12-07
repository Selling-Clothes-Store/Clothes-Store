const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const User = require('../models/User');
const escapeRegex = require('../utils/escapeRegex');
const httpError = require('../utils/httpError');

function customerId(request) {
  if (!request.user.customer) {
    throw httpError(403, 'This account does not have a customer profile.');
  }
  return request.user.customer;
}

async function listProducts(request, response) {
  const filter = {};
  if (request.query.search) {
    const search = new RegExp(escapeRegex(String(request.query.search).trim()), 'i');
    filter.$or = [{ name: search }, { description: search }];
  }
  const products = await Product.find(filter)
    .populate('category', 'name')
    .sort({ createdAt: -1 });
  response.json({ data: products });
}

async function getWishlist(request, response) {
  const customer = await Customer.findById(customerId(request))
    .populate({ path: 'wishlist', select: 'name price sizes colors stock image category', populate: { path: 'category', select: 'name' } });
  if (!customer) throw httpError(404, 'Customer profile not found.');
  response.json({ data: customer.wishlist.filter(Boolean) });
}

async function updateWishlist(request, response) {
  const { productIds } = request.body;
  if (!Array.isArray(productIds) || productIds.length > 100) {
    throw httpError(400, 'Wishlist must be a list of up to 100 product IDs.');
  }
  if (productIds.some((id) => !mongoose.isValidObjectId(id))) {
    throw httpError(400, 'Every wishlist item must have a valid product ID.');
  }

  const uniqueIds = [...new Set(productIds.map(String))];
  if (uniqueIds.length !== productIds.length) {
    throw httpError(400, 'Wishlist product IDs must not contain duplicates.');
  }
  const existingCount = await Product.countDocuments({ _id: { $in: uniqueIds } });
  if (existingCount !== uniqueIds.length) {
    throw httpError(404, 'One or more wishlist products were not found.');
  }

  const customer = await Customer.findByIdAndUpdate(
    customerId(request),
    { wishlist: uniqueIds },
    { new: true, runValidators: true }
  ).populate({ path: 'wishlist', select: 'name price sizes colors stock image category', populate: { path: 'category', select: 'name' } });
  if (!customer) throw httpError(404, 'Customer profile not found.');
  response.json({ data: customer.wishlist.filter(Boolean) });
}

async function getProfile(request, response) {
  const customer = await Customer.findById(customerId(request)).select('name phone email address');
  if (!customer) throw httpError(404, 'Customer profile not found.');
  response.json({ data: customer });
}

async function updateProfile(request, response) {
  const customerKey = customerId(request);
  const session = await mongoose.startSession();
  let customer;
  try {
    await session.withTransaction(async () => {
      customer = await Customer.findById(customerKey).session(session);
      if (!customer) throw httpError(404, 'Customer profile not found.');

      for (const field of ['name', 'phone', 'address']) {
        if (Object.prototype.hasOwnProperty.call(request.body, field)) {
          customer[field] = request.body[field];
        }
      }
      await customer.save({ session });

      const user = await User.findById(customer.user).session(session);
      if (!user) throw httpError(404, 'Customer login account not found.');
      user.name = customer.name;
      await user.save({ session });
    });
  } finally {
    await session.endSession();
  }

  response.json({ data: { name: customer.name, phone: customer.phone, email: customer.email, address: customer.address } });
}

async function listOrders(request, response) {
  const sales = await Sale.find({ customer: customerId(request) })
    .populate('items.product', 'name image')
    .sort({ saleDate: -1 })
    .limit(50);
  response.json({ data: sales });
}

async function getOrder(request, response) {
  const sale = await Sale.findOne({ _id: request.params.id, customer: customerId(request) })
    .populate('items.product', 'name image');
  if (!sale) throw httpError(404, 'Order not found.');
  response.json({ data: sale });
}

module.exports = {
  listProducts,
  getWishlist,
  updateWishlist,
  getProfile,
  updateProfile,
  listOrders,
  getOrder
};
