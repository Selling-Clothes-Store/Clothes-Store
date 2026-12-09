const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const PaymentIntent = require('../models/PaymentIntent');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const salesController = require('./salesController');
const bakongService = require('../services/bakongService');
const httpError = require('../utils/httpError');

const sizes = ['S', 'M', 'L', 'XL', 'XXL'];
const reservationGraceMs = 60 * 1000;

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw httpError(400, 'Add between 1 and 50 items to your bag.');
  }
  return items.map((item) => {
    if (!item || !mongoose.isValidObjectId(item.product)) {
      throw httpError(400, 'Every item must have a valid product ID.');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw httpError(400, 'Each quantity must be a whole number greater than zero.');
    }
    if (!sizes.includes(item.size)) {
      throw httpError(400, 'Each item must have a supported size.');
    }
    return { product: String(item.product), size: item.size, quantity: item.quantity };
  });
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function createPayment(request, response) {
  if (!request.user.customer) throw httpError(403, 'This account does not have a customer profile.');
  const requestedItems = normalizeItems(request.body.items);
  const session = await mongoose.startSession();
  let createdPayment;
  let qrImage;
  try {
    await session.withTransaction(async () => {
      if (!(await Customer.exists({ _id: request.user.customer }).session(session))) {
        throw httpError(404, 'Customer profile not found.');
      }
      const productIds = [...new Set(requestedItems.map((item) => item.product))];
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productById = new Map(products.map((product) => [product.id, product]));
      if (products.length !== productIds.length) {
        throw httpError(404, 'One or more products were not found.');
      }

      const quantities = new Map();
      const saleItems = requestedItems.map((item) => {
        const product = productById.get(item.product);
        if (!product.sizes.includes(item.size)) {
          throw httpError(400, `${product.name} is not available in size ${item.size}.`);
        }
        quantities.set(item.product, (quantities.get(item.product) || 0) + item.quantity);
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

      for (const [productId, quantity] of quantities) {
        const product = productById.get(productId);
        if (product.stock < quantity) {
          throw httpError(409, `Not enough stock for ${product.name}.`);
        }
      }

      const total = roundMoney(saleItems.reduce((sum, item) => sum + item.lineTotal, 0));
      if (total <= 0) throw httpError(400, 'The order total must be greater than zero.');

      const config = bakongService.getConfig();
      const expiresAt = new Date(Date.now() + config.expiresMinutes * 60 * 1000);
      const paymentId = new mongoose.Types.ObjectId();
      const generated = await bakongService.generatePaymentQr({
        amount: total,
        billNumber: paymentId.toString(),
        expiresAt
      });
      qrImage = generated.qrImage;

      for (const [productId, quantity] of quantities) {
        const product = productById.get(productId);
        const reserved = await Product.findOneAndUpdate(
          { _id: productId, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { new: true, session, runValidators: true }
        );
        if (!reserved) throw httpError(409, `Not enough stock for ${product.name}.`);
      }

      [createdPayment] = await PaymentIntent.create(
        [{
          _id: paymentId,
          customer: request.user.customer,
          items: saleItems,
          total,
          currency: 'USD',
          qr: generated.qr,
          md5: generated.md5,
          expiresAt
        }],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  response.status(201).json({
    data: {
      id: createdPayment.id,
      total: createdPayment.total,
      currency: createdPayment.currency,
      qrImage,
      expiresAt: createdPayment.expiresAt,
      items: createdPayment.items.map((item) => ({
        name: item.productName,
        size: item.size,
        quantity: item.quantity
      }))
    }
  });
}

async function releaseReservation(payment, session) {
  const quantities = new Map();
  payment.items.forEach((item) => {
    const productId = String(item.product);
    quantities.set(productId, (quantities.get(productId) || 0) + item.quantity);
  });
  for (const [productId, quantity] of quantities) {
    await Product.updateOne({ _id: productId }, { $inc: { stock: quantity } }, { session });
  }
}

async function confirmPayment(paymentId, customerId, transaction, config) {
  const paymentSnapshot = await PaymentIntent.findOne({ _id: paymentId, customer: customerId });
  if (!paymentSnapshot) throw httpError(404, 'Payment was not found.');
  if (!bakongService.matchesPayment(transaction, paymentSnapshot, config)) {
    throw httpError(409, 'Bakong found a transaction, but its account, amount, or currency did not match this order.');
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const payment = await PaymentIntent.findOne({
        _id: paymentId,
        customer: customerId
      }).session(session);
      if (!payment) throw httpError(404, 'Payment was not found.');
      if (payment.status === 'paid') return;
      if (payment.status !== 'pending') {
        throw httpError(409, 'This payment is no longer active.');
      }

      const sale = await salesController.createPaidSaleInSession(payment, session);
      payment.status = 'paid';
      payment.sale = sale._id;
      await payment.save({ session });
    });
  } finally {
    await session.endSession();
  }
}

async function expirePayment(paymentId) {
  const expiryDeadline = new Date(Date.now() - reservationGraceMs);
  const paymentSnapshot = await PaymentIntent.findOne({
    _id: paymentId,
    status: 'pending',
    expiresAt: { $lte: expiryDeadline }
  });
  if (!paymentSnapshot) return;

  const config = bakongService.getConfig();
  const transaction = await bakongService.checkTransaction(paymentSnapshot.md5, config);
  if (transaction) {
    if (bakongService.matchesPayment(transaction, paymentSnapshot, config)) {
      await confirmPayment(paymentSnapshot._id, paymentSnapshot.customer, transaction, config);
    } else {
      console.error(`Bakong payment details did not match expired payment ${paymentSnapshot.id}.`);
    }
    return;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const payment = await PaymentIntent.findOne({
        _id: paymentId,
        status: 'pending',
        expiresAt: { $lte: expiryDeadline }
      }).session(session);
      if (!payment) return;
      payment.status = 'expired';
      await payment.save({ session });
      await releaseReservation(payment, session);
    });
  } finally {
    await session.endSession();
  }
}

async function expirePendingPayments() {
  const expired = await PaymentIntent.find({
    status: 'pending',
    expiresAt: { $lte: new Date(Date.now() - reservationGraceMs) }
  }).select('_id').limit(100).lean();
  for (const payment of expired) {
    try {
      await expirePayment(payment._id);
    } catch (error) {
      console.error(`Unable to reconcile expired payment ${payment._id}: ${error.message}`);
    }
  }
}

async function getPaymentStatus(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) throw httpError(400, 'Payment ID is invalid.');
  const customerId = request.user.customer;
  if (!customerId) throw httpError(403, 'This account does not have a customer profile.');
  let payment = await PaymentIntent.findOne({ _id: request.params.id, customer: customerId });
  if (!payment) throw httpError(404, 'Payment was not found.');

  if (payment.status === 'pending' &&
    payment.expiresAt.getTime() + reservationGraceMs <= Date.now()) {
    await expirePayment(payment._id);
    payment = await PaymentIntent.findById(payment._id);
  }
  if (payment.status === 'paid') {
    response.json({ data: { status: 'paid', saleId: payment.sale } });
    return;
  }
  if (payment.status !== 'pending') {
    response.json({ data: { status: payment.status } });
    return;
  }

  const config = bakongService.getConfig();
  const transaction = await bakongService.checkTransaction(payment.md5, config);
  if (!transaction) {
    response.json({ data: { status: 'pending' } });
    return;
  }
  await confirmPayment(payment._id, customerId, transaction, config);

  const paidPayment = await PaymentIntent.findById(request.params.id);
  response.json({ data: { status: 'paid', saleId: paidPayment.sale } });
}

module.exports = { createPayment, getPaymentStatus, expirePendingPayments };
