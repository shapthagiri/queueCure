/**
 * QueueCure 2026 — Error Handling Middleware
 *
 * Catches all unhandled errors from Express routes
 * and returns a consistent JSON error response.
 * Includes stack traces in development mode only.
 */

const logger = require('../utils/logger');

/**
 * Express error-handling middleware (4-arg signature required)
 */
function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal server error';
  const code = err.code || 'INTERNAL_ERROR';

  logger.error('HTTP', `${status} ${req.method} ${req.originalUrl} — ${message}`);

  res.status(status).json({
    error: {
      message,
      code,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  });
}

module.exports = errorHandler;
