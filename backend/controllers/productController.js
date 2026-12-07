const Category = require('../models/Category');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const escapeRegex = require('../utils/escapeRegex');
const httpError = require('../utils/httpError');

const productFields = [
  'name', 'description', 'category', 'price', 'sizes',
  'colors', 'stock', 'lowStockThreshold', 'image'
];

async function validateCategory(categoryId) {
  if (!categoryId) return;
  if (!(await Category.exists({ _id: categoryId }))) {
    throw httpError(400, 'The selected category does not exist.');
  }
}

async function listProducts(request, response) {
  const filter = {};
  if (request.query.category) filter.category = request.query.category;
  if (request.query.search) {
    const search = new RegExp(escapeRegex(String(request.query.search).trim()), 'i');
    filter.$or = [{ name: search }, { description: search }];
  }
  if (request.query.lowStock === 'true') {
    filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
  }

  const products = await Product.find(filter).populate('category', 'name').sort({ name: 1 });
  response.json({ data: products });
}

async function getProduct(request, response) {
  const product = await Product.findById(request.params.id).populate('category', 'name');
  if (!product) throw httpError(404, 'Product not found.');
  response.json({ data: product });
}

async function createProduct(request, response) {
  const productData = {};
  for (const field of productFields) {
    if (Object.prototype.hasOwnProperty.call(request.body, field)) {
      productData[field] = request.body[field];
    }
  }
  await validateCategory(productData.category);
  const product = await Product.create(productData);
  await product.populate('category', 'name');
  response.status(201).json({ data: product });
}

async function updateProduct(request, response) {
  const updates = {};
  for (const field of productFields) {
    if (Object.prototype.hasOwnProperty.call(request.body, field)) {
      updates[field] = request.body[field];
    }
  }
  if (Object.keys(updates).length === 0) {
    throw httpError(400, 'Provide at least one product field to update.');
  }
  if (updates.category) await validateCategory(updates.category);

  const product = await Product.findByIdAndUpdate(request.params.id, updates, {
    new: true,
    runValidators: true
  }).populate('category', 'name');
  if (!product) throw httpError(404, 'Product not found.');
  response.json({ data: product });
}

async function deleteProduct(request, response) {
  const product = await Product.findByIdAndDelete(request.params.id);
  if (!product) throw httpError(404, 'Product not found.');
  await Customer.updateMany(
    { wishlist: product._id },
    { $pull: { wishlist: product._id } }
  );
  response.json({ message: 'Product deleted.' });
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct };
