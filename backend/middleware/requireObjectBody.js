const httpError = require('../utils/httpError');

function requireObjectBody(request, response, next) {
  const writeMethod = ['POST', 'PUT', 'PATCH'].includes(request.method);
  const bodyIsObject = request.body !== null
    && typeof request.body === 'object'
    && !Array.isArray(request.body);

  if (writeMethod && !bodyIsObject) {
    return next(httpError(400, 'Request body must be a JSON object.'));
  }

  next();
}

module.exports = requireObjectBody;
