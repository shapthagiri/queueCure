/**
 * QueueCure 2026 — REST API Routes
 *
 * Provides HTTP endpoints for health checks, queue operations,
 * QR code generation, patient tracking, doctor status, and
 * smart predictions. All queue-mutation endpoints also serve
 * as REST fallbacks for environments where Socket.IO may not
 * be available.
 */

const express = require('express');
const router = express.Router();

const queueController = require('../controllers/queueController');
const predictionController = require('../controllers/predictionController');
const qrService = require('../services/qrService');
const logger = require('../utils/logger');

// ─── HEALTH ──────────────────────────────────────────────────

/**
 * GET /api/health
 * Health check / uptime endpoint
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'QueueCure 2026 Server',
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
  });
});

// ─── QUEUE — READ ────────────────────────────────────────────

/**
 * GET /api/queue
 * Returns the full queue state (REST fallback for Socket.IO)
 */
router.get('/queue', (req, res) => {
  const state = queueController.getState();
  res.json(state);
});

// ─── QUEUE — ADD PATIENT ─────────────────────────────────────

/**
 * POST /api/queue/add
 * Body: { name: string, priority?: 'normal'|'urgent'|'elderly' }
 */
router.post('/queue/add', (req, res) => {
  const { name, priority } = req.body;
  const result = queueController.addPatient(name, priority);

  if (!result.success) {
    return res.status(400).json({
      error: { message: result.error, code: 'VALIDATION_ERROR' },
    });
  }

  // If Socket.IO is attached, broadcast to all clients
  const io = req.app.get('io');
  if (io) {
    io.emit('queue-updated', queueController.getState());
    io.emit('patient-added', result.patient);
    io.emit('activity-added', {
      type: 'patient-added',
      message: `Patient "${result.patient.name}" added — Token #${result.patient.token}`,
      timestamp: Date.now(),
    });
    io.emit('prediction-updated', predictionController.getPrediction());
  }

  logger.info('API', `POST /queue/add — Token #${result.patient.token}`);
  res.status(201).json(result);
});

// ─── QUEUE — REMOVE PATIENT ──────────────────────────────────

/**
 * DELETE /api/queue/remove/:token
 */
router.delete('/queue/remove/:token', (req, res) => {
  const { token } = req.params;
  const result = queueController.removePatient(token);

  if (!result.success) {
    return res.status(404).json({
      error: { message: result.error, code: 'NOT_FOUND' },
    });
  }

  const io = req.app.get('io');
  if (io) {
    io.emit('queue-updated', queueController.getState());
    io.emit('patient-removed', result.patient);
    io.emit('activity-added', {
      type: 'patient-removed',
      message: `Patient "${result.patient.name}" (Token #${result.patient.token}) removed`,
      timestamp: Date.now(),
    });
    io.emit('prediction-updated', predictionController.getPrediction());
  }

  logger.info('API', `DELETE /queue/remove/${token}`);
  res.json(result);
});

// ─── QUEUE — CALL NEXT ───────────────────────────────────────

/**
 * POST /api/queue/next
 * Calls the next waiting patient
 */
router.post('/queue/next', (req, res) => {
  const result = queueController.callNext();

  if (!result.success) {
    return res.status(400).json({
      error: { message: result.message, code: 'QUEUE_EMPTY' },
    });
  }

  const io = req.app.get('io');
  if (io) {
    const state = queueController.getState();
    io.emit('queue-updated', state);
    io.emit('token-called', {
      token: result.patient?.token || null,
      name: result.patient?.name || null,
    });
    io.emit('activity-added', {
      type: 'token-called',
      message: result.message,
      timestamp: Date.now(),
    });
    io.emit('prediction-updated', predictionController.getPrediction());
  }

  logger.info('API', `POST /queue/next — ${result.message}`);
  res.json(result);
});

// ─── CONSULTATION TIME ───────────────────────────────────────

/**
 * PUT /api/queue/consultation-time
 * Body: { time: number } (1–60 minutes)
 */
router.put('/queue/consultation-time', (req, res) => {
  const { time } = req.body;
  const result = queueController.updateConsultationTime(time);

  if (!result.success) {
    return res.status(400).json({
      error: { message: result.error, code: 'VALIDATION_ERROR' },
    });
  }

  const io = req.app.get('io');
  if (io) {
    io.emit('queue-updated', queueController.getState());
    io.emit('consultation-time-updated', {
      avgConsultationTime: result.avgConsultationTime,
    });
    io.emit('activity-added', {
      type: 'consultation-time-changed',
      message: `Consultation time updated to ${result.avgConsultationTime} minutes`,
      timestamp: Date.now(),
    });
    io.emit('prediction-updated', predictionController.getPrediction());
  }

  logger.info('API', `PUT /consultation-time — ${result.avgConsultationTime} min`);
  res.json(result);
});

// ─── DOCTOR STATUS ───────────────────────────────────────────

/**
 * PUT /api/doctor/status
 * Body: { status: 'available'|'busy'|'break' }
 */
router.put('/doctor/status', (req, res) => {
  const { status } = req.body;
  const result = queueController.updateDoctorStatus(status);

  if (!result.success) {
    return res.status(400).json({
      error: { message: result.error, code: 'VALIDATION_ERROR' },
    });
  }

  const io = req.app.get('io');
  if (io) {
    io.emit('queue-updated', queueController.getState());
    io.emit('doctor-status-updated', { doctorStatus: status });
    io.emit('activity-added', {
      type: 'doctor-status-changed',
      message: `Doctor is now ${status === 'break' ? 'on break' : status}`,
      timestamp: Date.now(),
    });
  }

  logger.info('API', `PUT /doctor/status — ${status}`);
  res.json(result);
});

// ─── PREDICTION ──────────────────────────────────────────────

/**
 * GET /api/prediction
 * Returns full smart prediction payload
 */
router.get('/prediction', (req, res) => {
  const prediction = predictionController.getPrediction();
  res.json(prediction);
});

// ─── QR CODE ─────────────────────────────────────────────────

/**
 * GET /api/qr/:token
 * Generates a QR code for a specific patient's tracking page
 */
router.get('/qr/:token', async (req, res, next) => {
  try {
    const { token } = req.params;
    const result = queueController.getPatientByToken(token);

    if (!result.success) {
      return res.status(404).json({
        error: { message: result.error, code: 'NOT_FOUND' },
      });
    }

    const clientUrl =
      req.query.url || process.env.CLIENT_URL || 'http://localhost:5173';
    const qrResult = await qrService.generatePatientQR(
      clientUrl,
      result.patient.qrToken
    );

    res.json({
      ...qrResult,
      token: result.patient.token,
      name: result.patient.name,
    });
  } catch (error) {
    next(error);
  }
});

// ─── PATIENT TRACKING ────────────────────────────────────────

/**
 * GET /api/track/:token
 * Returns a single patient's live status by QR token or token number
 */
router.get('/track/:token', (req, res) => {
  const { token } = req.params;

  // Try QR token first (hex string), then numeric token
  let result = queueController.getPatientByQrToken(token);
  if (!result.success) {
    result = queueController.getPatientByToken(token);
  }

  if (!result.success) {
    return res.status(404).json({
      error: {
        message: 'Patient not found. The token may have expired.',
        code: 'NOT_FOUND',
      },
    });
  }

  const patient = result.patient;
  res.json({
    token: patient.token,
    name: patient.name,
    status: patient.status,
    position: patient.position,
    estimatedWait: patient.estimatedWait,
    qrToken: patient.qrToken,
  });
});
router.get("/prediction", (req, res) => {
  const prediction = predictionController.getPrediction();
  res.json({ predictions: prediction });
});

module.exports = router;
