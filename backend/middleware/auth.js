const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

const authenticate = asyncHandler(async (request, response, next) => {
  const authorization = request.get('authorization');
  const parts = authorization ? authorization.trim().split(/\s+/) : [];
  const [scheme, token] = parts;

  if (scheme !== 'Bearer' || !token || parts.length !== 2) {
    throw httpError(401, 'A valid Bearer token is required.');
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw httpError(401, 'Your login token is invalid or has expired.');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw httpError(401, 'The account for this token no longer exists.');
  }

  request.user = user;
  next();
});

function authorize(...roles) {
  return function checkRole(request, response, next) {
    if (!request.user || !roles.includes(request.user.role)) {
      return next(httpError(403, 'You do not have permission to perform this action.'));
    }

    next();
  };
}

module.exports = { authenticate, authorize };
