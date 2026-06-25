/**
 * QueueCure 2026 — Rate Limiter Middleware
 *
 * Provides two limiters:
 *   1. HTTP rate limiter — limits REST API requests per IP
 *   2. Socket rate limiter — limits Socket.IO events per socket
 *
 * Uses a simple in-memory sliding-window approach.
 * No external dependencies (no express-rate-limit needed).
 */

const logger = require('../utils/logger');

// ─── Configuration ───────────────────────────────────────────
const HTTP_WINDOW_MS = 60 * 1000; // 1 minute window
const HTTP_MAX_REQUESTS = 100;     // max 100 requests per minute per IP

const SOCKET_WINDOW_MS = 10 * 1000; // 10-second window
const SOCKET_MAX_EVENTS = 20;       // max 20 events per 10 seconds per socket

// ─── In-memory stores ────────────────────────────────────────
const httpStore = new Map();  // IP → { count, resetAt }
const socketStore = new Map(); // socketId → { count, resetAt }

// Periodic cleanup to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of httpStore) {
    if (now > entry.resetAt) httpStore.delete(key);
  }
  for (const [key, entry] of socketStore) {
    if (now > entry.resetAt) socketStore.delete(key);
  }
}, 60000); // clean up every 60 seconds

// ─── HTTP Rate Limiter (Express middleware) ──────────────────

/**
 * Express middleware that limits requests per IP.
 * Returns 429 Too Many Requests when exceeded.
 */
function httpRateLimiter(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  let entry = httpStore.get(ip);

  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + HTTP_WINDOW_MS };
    httpStore.set(ip, entry);
  }

  entry.count++;

  // Set rate-limit headers
  res.setHeader('X-RateLimit-Limit', HTTP_MAX_REQUESTS);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, HTTP_MAX_REQUESTS - entry.count));
  res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

  if (entry.count > HTTP_MAX_REQUESTS) {
    logger.warn('RateLimit', `HTTP rate limit exceeded for IP: ${ip}`);
    return res.status(429).json({
      error: {
        message: 'Too many requests. Please slow down.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.ceil((entry.resetAt - now) / 1000),
      },
    });
  }

  next();
}

// ─── Socket Rate Limiter ─────────────────────────────────────

/**
 * Check if a socket event should be rate-limited.
 * Returns true if the event is ALLOWED, false if it should be blocked.
 *
 * @param {string} socketId - The socket's unique ID
 * @returns {boolean} true if allowed, false if rate-limited
 */
function checkSocketRate(socketId) {
  const now = Date.now();

  let entry = socketStore.get(socketId);

  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + SOCKET_WINDOW_MS };
    socketStore.set(socketId, entry);
  }

  entry.count++;

  if (entry.count > SOCKET_MAX_EVENTS) {
    logger.warn('RateLimit', `Socket rate limit exceeded: ${socketId}`);
    return false;
  }

  return true;
}

/**
 * Clean up a socket's rate limit entry on disconnect.
 * @param {string} socketId
 */
function cleanupSocket(socketId) {
  socketStore.delete(socketId);
}

module.exports = {
  httpRateLimiter,
  checkSocketRate,
  cleanupSocket,
};
