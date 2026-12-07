function notFound(request, response, next) {
  const error = new Error(`Route not found: ${request.method} ${request.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

function errorHandler(error, request, response, next) {
  let statusCode = error.statusCode || 500;
  let message = statusCode === 500 ? 'An unexpected server error occurred.' : error.message;

  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = error.message;
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'A supplied ID or value has an invalid format.';
  } else if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with that unique value already exists.';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body must contain valid JSON.';
  }

  if (statusCode === 500) {
    console.error(error);
  }

  response.status(statusCode).json({ message });
}

module.exports = { notFound, errorHandler };
