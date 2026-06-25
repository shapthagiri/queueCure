/**
 * QueueCure 2026 — Server Entry Point
 *
 * Express + Socket.IO server for real-time clinic queue management.
 * All queue state changes are broadcast to every connected client
 * via Socket.IO for instant, refresh-free updates.
 *
 * Layers:
 *   Transport  →  Routes (REST) + Socket.IO (real-time)
 *   Controller →  queueController, predictionController
 *   Service    →  predictionService, voiceService, qrService
 *   Data       →  queueState (in-memory singleton)
 */

require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const apiRoutes = require('./routes/api');
const errorHandler = require('./middleware/errorHandler');
const { httpRateLimiter } = require('./middleware/rateLimiter');
const registerSocketHandlers = require('./socket/socketHandler');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const NODE_ENV = process.env.NODE_ENV || 'development';

// ─── Express App ─────────────────────────────────────────────
const app = express();

// Global middleware
app.use(cors());
app.use(express.json());
app.use(httpRateLimiter);

// REST routes
app.use('/api', apiRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    error: {
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
    },
  });
});

// Error handling (must be last)
app.use(errorHandler);

// ─── HTTP + Socket.IO Server ─────────────────────────────────
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// Share io instance with Express routes (for REST → Socket.IO broadcast)
app.set('io', io);

// Register Socket.IO handlers for each new connection
io.on('connection', (socket) => {
  registerSocketHandlers(io, socket);
});

// ─── Start Server ────────────────────────────────────────────
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(
      'Server',
      `Port ${PORT} is already in use. Stop the process using that port or set a different PORT in your environment.`
    );
    process.exit(1);
  }

  logger.error('Server', `Unexpected server error: ${err.message}`);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log('');
  console.log('==============================');
  console.log(' QueueCure 2026 Server Running');
  console.log('==============================');
  console.log(`Port: ${PORT}`);
  console.log(`Client: ${CLIENT_URL}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  console.log('Socket: ws://localhost:' + PORT);
  console.log('==============================');
});

// ─── Graceful Shutdown ───────────────────────────────────────
function gracefulShutdown(signal) {
  logger.warn('Server', `${signal} received — shutting down gracefully`);

  io.emit('server-shutdown', {
    message: 'Server is restarting. Please wait...',
  });

  io.close(() => {
    logger.info('Server', 'All Socket.IO connections closed');
  });

  server.close(() => {
    logger.info('Server', 'HTTP server closed');
    process.exit(0);
  });

  // Force exit after 10 seconds
  setTimeout(() => {
    logger.error('Server', 'Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
