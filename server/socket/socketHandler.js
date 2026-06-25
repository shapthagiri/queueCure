/**
 * QueueCure 2026 — Socket.IO Event Handlers
 *
 * Manages all real-time WebSocket events for the queue system.
 * Every state mutation broadcasts the updated state to ALL
 * connected clients for instant, refresh-free synchronization.
 *
 * Events emitted (Server → Client):
 *   state-sync            — Full state on connect / manual sync
 *   queue-updated         — Full state after any mutation
 *   patient-added         — Single patient record
 *   patient-removed       — Single patient record
 *   token-called          — { token, name } of called patient
 *   consultation-time-updated — { avgConsultationTime }
 *   doctor-status-updated — { doctorStatus }
 *   prediction-updated    — Full prediction payload
 *   activity-added        — Single activity log entry
 *   voice-announcement    — Speech synthesis payload
 *   rate-limited          — Warning when socket is rate-limited
 *
 * Events received (Client → Server):
 *   add-patient           — { name, priority? }
 *   remove-patient        — { token }
 *   call-next             — {}
 *   update-consultation-time — { time }
 *   update-doctor-status  — { status }
 *   request-state         — {}
 */

const queueController = require('../controllers/queueController');
const predictionController = require('../controllers/predictionController');
const voiceService = require('../services/voiceService');
const { checkSocketRate, cleanupSocket } = require('../middleware/rateLimiter');
const logger = require('../utils/logger');

/**
 * Register socket event handlers for a connected client
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {import('socket.io').Socket} socket - Connected client socket
 */
function registerSocketHandlers(io, socket) {
  logger.info('Socket', `Client connected: ${socket.id}`);

  // ── Send full state on connect (handles browser refresh) ──
  socket.emit('state-sync', queueController.getState());
  socket.emit('prediction-updated', predictionController.getPrediction());

  // ── Rate-limit guard ──
  function rateLimitGuard(eventName, callback) {
    if (!checkSocketRate(socket.id)) {
      logger.warn('Socket', `Rate limited: ${socket.id} on "${eventName}"`);
      socket.emit('rate-limited', {
        message: 'Too many requests. Please slow down.',
        event: eventName,
      });
      return false;
    }
    return true;
  }

  // ─── ADD PATIENT ─────────────────────────────────────────
  socket.on('add-patient', (data, callback) => {
    if (!rateLimitGuard('add-patient')) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Rate limited' });
      }
      return;
    }

    const result = queueController.addPatient(data?.name, data?.priority);

    if (result.success) {
      const state = queueController.getState();
      io.emit('queue-updated', state);
      io.emit('patient-added', result.patient);
      io.emit('activity-added', {
        type: 'patient-added',
        message: `Patient "${result.patient.name}" added — Token #${result.patient.token}`,
        timestamp: Date.now(),
      });
      io.emit('prediction-updated', predictionController.getPrediction());
    }

    if (typeof callback === 'function') callback(result);
  });

  // ─── REMOVE PATIENT ──────────────────────────────────────
  socket.on('remove-patient', (data, callback) => {
    if (!rateLimitGuard('remove-patient')) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Rate limited' });
      }
      return;
    }

    const result = queueController.removePatient(data?.token);

    if (result.success) {
      const state = queueController.getState();
      io.emit('queue-updated', state);
      io.emit('patient-removed', result.patient);
      io.emit('activity-added', {
        type: 'patient-removed',
        message: `Patient "${result.patient.name}" (Token #${result.patient.token}) removed`,
        timestamp: Date.now(),
      });
      io.emit('prediction-updated', predictionController.getPrediction());
    }

    if (typeof callback === 'function') callback(result);
  });

  // ─── CALL NEXT TOKEN ─────────────────────────────────────
  socket.on('call-next', (_, callback) => {
    if (!rateLimitGuard('call-next')) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Rate limited' });
      }
      return;
    }

    const result = queueController.callNext();

    if (result.success) {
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

      // Build and broadcast voice announcement
      if (result.patient) {
        const voicePayload = voiceService.buildTokenCallAnnouncement(
          result.patient
        );
        if (voicePayload) {
          io.emit('voice-announcement', voicePayload);
        }
      } else {
        // Queue is now empty
        const emptyPayload = voiceService.buildQueueEmptyAnnouncement();
        io.emit('voice-announcement', emptyPayload);
      }
    }

    if (typeof callback === 'function') callback(result);
  });

  // ─── UPDATE CONSULTATION TIME ────────────────────────────
  socket.on('update-consultation-time', (data, callback) => {
    if (!rateLimitGuard('update-consultation-time')) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Rate limited' });
      }
      return;
    }

    const result = queueController.updateConsultationTime(data?.time);

    if (result.success) {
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

    if (typeof callback === 'function') callback(result);
  });

  // ─── UPDATE DOCTOR STATUS ────────────────────────────────
  socket.on('update-doctor-status', (data, callback) => {
    if (!rateLimitGuard('update-doctor-status')) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Rate limited' });
      }
      return;
    }

    const result = queueController.updateDoctorStatus(data?.status);

    if (result.success) {
      io.emit('queue-updated', queueController.getState());
      io.emit('doctor-status-updated', { doctorStatus: data.status });
      io.emit('activity-added', {
        type: 'doctor-status-changed',
        message: `Doctor is now ${data.status === 'break' ? 'on break' : data.status}`,
        timestamp: Date.now(),
      });

      // Voice announcement for doctor status change
      const voicePayload = voiceService.buildDoctorStatusAnnouncement(
        data.status
      );
      io.emit('voice-announcement', voicePayload);
    }

    if (typeof callback === 'function') callback(result);
  });

  // ─── REQUEST FULL STATE (manual sync) ────────────────────
  socket.on('request-state', (_, callback) => {
    const state = queueController.getState();
    const prediction = predictionController.getPrediction();

    socket.emit('state-sync', state);
    socket.emit('prediction-updated', prediction);

    if (typeof callback === 'function') callback(state);
  });

  // ─── DISCONNECT ──────────────────────────────────────────
  socket.on('disconnect', (reason) => {
    cleanupSocket(socket.id);
    logger.info('Socket', `Client disconnected: ${socket.id} (${reason})`);
  });
}

module.exports = registerSocketHandlers;
