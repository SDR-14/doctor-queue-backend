/**
 * Centralized Global Error Handler Middleware
 */
function errorHandler(err, req, res, next) {
  console.error('[ERROR]', err.stack || err.message);

  const statusCode = err.statusCode || 500;
  const response = {
    error: true,
    message: err.message || 'Internal Server Error',
    timestamp: new Date().toISOString()
  };

  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

module.exports = errorHandler;
