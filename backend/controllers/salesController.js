const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const httpError = require('../utils/httpError');

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function listSales(request, response) {
  const filter = {};
  if (request.query.from || request.query.to) {
    filter.saleDate = {};
    if (request.query.from) {
      const from = new Date(request.query.from);
      if (Number.isNaN(from.getTime())) throw httpError(400, 'The from date is invalid.');
      filter.saleDate.$gte = from;
    }
    if (request.query.to) {
      const to = new Date(request.query.to);
      if (Number.isNaN(to.getTime())) throw httpError(400, 'The to date is invalid.');
      filter.saleDate.$lte = to;
    }
  }

  const sales = await Sale.find(filter)
    .populate('customer', 'name phone')
    .sort({ saleDate: -1 });
  response.json({ data: sales });
}

async function getSale(request, response) {
  const sale = await Sale.findById(request.params.id)
    .populate('customer', 'name phone email')
    .populate('items.product', 'name image');
  if (!sale) throw httpError(404, 'Sale not found.');
  response.json({ data: sale });
}

async function createSale(request, response) {
  const { items, customer = null, discount = 0 } = request.body;
  if (!Array.isArray(items) || items.length === 0) {
    throw httpError(400, 'Add at least one product to the sale.');
  }
  if (!Number.isFinite(discount) || discount < 0) {
    throw httpError(400, 'Discount must be a number equal to or greater than zero.');
  }
  if (customer && !mongoose.isValidObjectId(customer)) {
    throw httpError(400, 'Customer ID is invalid.');
  }

  const requestedItems = items.map((item) => {
    if (!item || !mongoose.isValidObjectId(item.product)) {
      throw httpError(400, 'Every sale item must have a valid product ID.');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw httpError(400, 'Each quantity must be a whole number greater than zero.');
    }
    if (!['S', 'M', 'L', 'XL', 'XXL'].includes(item.size)) {
      throw httpError(400, 'Each sale item must have a supported size.');
    }
    return { product: String(item.product), size: item.size, quantity: item.quantity };
  });

  const session = await mongoose.startSession();
  let createdSale;
  try {
    await session.withTransaction(async () => {
      if (customer && !(await Customer.exists({ _id: customer }).session(session))) {
        throw httpError(404, 'Customer not found.');
      }

      const productIds = [...new Set(requestedItems.map((item) => item.product))];
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productById = new Map(products.map((product) => [product.id, product]));
      if (products.length !== productIds.length) {
        throw httpError(404, 'One or more products were not found.');
      }

      const quantitiesByProduct = new Map();
      const saleItems = requestedItems.map((item) => {
        const product = productById.get(item.product);
        if (!product.sizes.includes(item.size)) {
          throw httpError(400, `${product.name} is not available in size ${item.size}.`);
        }

        quantitiesByProduct.set(
          item.product,
          (quantitiesByProduct.get(item.product) || 0) + item.quantity
        );
        const lineTotal = roundMoney(product.price * item.quantity);
        return {
          product: product._id,
          productName: product.name,
          size: item.size,
          quantity: item.quantity,
          unitPrice: product.price,
          lineTotal
        };
      });

      for (const [productId, quantity] of quantitiesByProduct) {
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: productId, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { new: true, session, runValidators: true }
        );
        if (!updatedProduct) {
          const product = productById.get(productId);
          throw httpError(409, `Not enough stock for ${product.name}.`);
        }
      }

      const subtotal = roundMoney(saleItems.reduce((sum, item) => sum + item.lineTotal, 0));
      if (discount > subtotal) {
        throw httpError(400, 'Discount cannot be greater than the sale subtotal.');
      }

      [createdSale] = await Sale.create(
        [{
          customer: customer || null,
          items: saleItems,
          subtotal,
          discount: roundMoney(discount),
          total: roundMoney(subtotal - discount)
        }],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  await createdSale.populate('customer', 'name phone');
  response.status(201).json({ data: createdSale });
}

async function createPaidSaleInSession(payment, session) {
  if (!(await Customer.exists({ _id: payment.customer }).session(session))) {
    throw httpError(404, 'Customer not found.');
  }

  const [sale] = await Sale.create(
    [{
      customer: payment.customer,
      paymentIntent: payment._id,
      items: payment.items.map((item) => ({
        product: item.product,
        productName: item.productName,
        size: item.size,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal
      })),
      subtotal: payment.total,
      discount: 0,
      total: payment.total
    }],
    { session }
  );
  return sale;
}

module.exports = { listSales, getSale, createSale, createPaidSaleInSession };
