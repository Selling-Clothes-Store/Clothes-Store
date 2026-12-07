const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const escapeRegex = require('../utils/escapeRegex');
const httpError = require('../utils/httpError');

async function listCustomers(request, response) {
  const filter = {};
  if (request.query.search) {
    const search = new RegExp(escapeRegex(String(request.query.search).trim()), 'i');
    filter.$or = [{ name: search }, { phone: search }, { email: search }];
  }
  const customers = await Customer.find(filter).sort({ name: 1 });
  response.json({ data: customers });
}

async function getCustomer(request, response) {
  const customer = await Customer.findById(request.params.id);
  if (!customer) throw httpError(404, 'Customer not found.');

  const purchaseHistory = await Sale.find({ customer: customer.id })
    .populate('items.product', 'name image')
    .sort({ saleDate: -1 });
  response.json({ data: { customer, purchaseHistory } });
}

async function createCustomer(request, response) {
  const customer = await Customer.create({
    name: request.body.name,
    phone: request.body.phone,
    email: request.body.email,
    address: request.body.address
  });
  response.status(201).json({ data: customer });
}

async function updateCustomer(request, response) {
  const allowedFields = ['name', 'phone', 'email', 'address'];
  const updates = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(request.body, field)) {
      updates[field] = request.body[field];
    }
  }
  if (Object.keys(updates).length === 0) {
    throw httpError(400, 'Provide at least one customer field to update.');
  }

  const customer = await Customer.findByIdAndUpdate(request.params.id, updates, {
    new: true,
    runValidators: true
  });
  if (!customer) throw httpError(404, 'Customer not found.');
  response.json({ data: customer });
}

async function deleteCustomer(request, response) {
  const customer = await Customer.findById(request.params.id);
  if (!customer) throw httpError(404, 'Customer not found.');
  if (await Sale.exists({ customer: customer.id })) {
    throw httpError(409, 'A customer with sales history cannot be deleted.');
  }

  await customer.deleteOne();
  response.json({ message: 'Customer deleted.' });
}

module.exports = { listCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };
