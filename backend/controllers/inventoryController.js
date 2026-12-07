const Product = require('../models/Product');
const httpError = require('../utils/httpError');

async function getInventory(request, response) {
  const filter = {};
  if (request.query.lowStock === 'true') {
    filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
  }

  const products = await Product.find(filter).populate('category', 'name').sort({ stock: 1, name: 1 });
  response.json({ data: products });
}

async function updateInventory(request, response) {
  const { stock } = request.body;
  if (!Number.isInteger(stock) || stock < 0) {
    throw httpError(400, 'Stock must be a whole number equal to or greater than zero.');
  }

  const product = await Product.findByIdAndUpdate(
    request.params.id,
    { stock },
    { new: true, runValidators: true }
  ).populate('category', 'name');
  if (!product) throw httpError(404, 'Product not found.');
  response.json({ data: product });
}

module.exports = { getInventory, updateInventory };
