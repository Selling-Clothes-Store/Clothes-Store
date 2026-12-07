const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const User = require('../models/User');
const httpError = require('../utils/httpError');

function makeToken(user) {
  return jwt.sign(
    { sub: user.id },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function userResponse(user) {
  const result = { id: user.id, name: user.name, email: user.email, role: user.role };
  if (user.role === 'customer') result.customerId = String(user.customer);
  return result;
}

async function register(request, response) {
  const { name, email, password, role = 'staff' } = request.body;

  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    throw httpError(400, 'Name, email, and password are required.');
  }
  if (password.length < 8) {
    throw httpError(400, 'Password must be at least 8 characters long.');
  }
  if (!['admin', 'staff'].includes(role)) {
    throw httpError(400, 'Role must be admin or staff.');
  }

  const user = await User.create({ name, email, password, role });
  response.status(201).json({
    data: { id: user.id, name: user.name, email: user.email, role: user.role }
  });
}

async function registerCustomer(request, response) {
  const { name, email, password, phone, address = '' } = request.body;
  if ([name, email, password, phone].some((value) => typeof value !== 'string' || !value.trim())) {
    throw httpError(400, 'Name, email, password, and phone are required.');
  }
  if (password.length < 8) {
    throw httpError(400, 'Password must be at least 8 characters long.');
  }

  const session = await mongoose.startSession();
  let user;
  try {
    await session.withTransaction(async () => {
      const [customer] = await Customer.create(
        [{ name, phone, email, address }],
        { session }
      );
      [user] = await User.create(
        [{
          name,
          email,
          password,
          role: 'customer',
          customer: customer._id
        }],
        { session }
      );
      customer.user = user._id;
      await customer.save({ session });
    });
  } finally {
    await session.endSession();
  }

  response.status(201).json({ data: { token: makeToken(user), user: userResponse(user) } });
}

async function login(request, response) {
  const { email, password } = request.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw httpError(400, 'Email and password are required.');
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw httpError(401, 'Email or password is incorrect.');
  }

  response.json({
    data: {
      token: makeToken(user),
      user: userResponse(user)
    }
  });
}

function currentUser(request, response) {
  const { user } = request;
  response.json({ data: userResponse(user) });
}

module.exports = { register, registerCustomer, login, currentUser };
