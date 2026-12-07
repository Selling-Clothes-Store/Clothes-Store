const Category = require('../models/Category');
const Product = require('../models/Product');
const httpError = require('../utils/httpError');

async function listCategories(request, response) {
  const categories = await Category.find().sort({ name: 1 });
  response.json({ data: categories });
}

async function createCategory(request, response) {
  const category = await Category.create({
    name: request.body.name,
    description: request.body.description
  });
  response.status(201).json({ data: category });
}

async function updateCategory(request, response) {
  const updates = {};
  for (const field of ['name', 'description']) {
    if (Object.prototype.hasOwnProperty.call(request.body, field)) {
      updates[field] = request.body[field];
    }
  }
  if (Object.keys(updates).length === 0) {
    throw httpError(400, 'Provide a category name or description to update.');
  }

  const category = await Category.findByIdAndUpdate(request.params.id, updates, {
    new: true,
    runValidators: true
  });
  if (!category) throw httpError(404, 'Category not found.');
  response.json({ data: category });
}

async function deleteCategory(request, response) {
  const category = await Category.findById(request.params.id);
  if (!category) throw httpError(404, 'Category not found.');

  if (await Product.exists({ category: category.id })) {
    throw httpError(409, 'Move or delete this category’s products before deleting the category.');
  }

  await category.deleteOne();
  response.json({ message: 'Category deleted.' });
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };
