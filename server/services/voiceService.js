/**
 * QueueCure 2026 — Voice Announcement Service
 *
 * Builds structured speech payloads for the frontend's
 * Web Speech API (SpeechSynthesis). The server does NOT
 * generate audio — it provides the text, language, rate,
 * and pitch settings that the client uses to speak aloud.
 */

const logger = require('../utils/logger');

const voiceService = {
  /**
   * Build an announcement payload for a called token.
   * @param {object} patient - Patient record
   * @param {number} patient.token - Token number
   * @param {string} patient.name - Patient name
   * @returns {object} Voice announcement payload
   */
  buildTokenCallAnnouncement(patient) {
    if (!patient || !patient.token) {
      return null;
    }

    const text = `Token number ${patient.token}, ${patient.name}, please proceed to the consultation room.`;

    const payload = {
      type: 'token-call',
      text,
      token: patient.token,
      name: patient.name,
      speech: {
        lang: 'en-IN',
        rate: 0.9,
        pitch: 1.0,
        volume: 1.0,
      },
      chime: true, // frontend should play chime before speaking
      timestamp: Date.now(),
    };

    logger.debug('Voice', `Announcement built: "${text}"`);
    return payload;
  },

  /**
   * Build a queue-empty announcement.
   * @returns {object} Voice announcement payload
   */
  buildQueueEmptyAnnouncement() {
    return {
      type: 'queue-empty',
      text: 'All patients have been served. Thank you for your patience.',
      speech: {
        lang: 'en-IN',
        rate: 0.9,
        pitch: 1.0,
        volume: 1.0,
      },
      chime: false,
      timestamp: Date.now(),
    };
  },

  /**
   * Build a doctor-status announcement.
   * @param {string} status - 'available' | 'busy' | 'break'
   * @returns {object} Voice announcement payload
   */
  buildDoctorStatusAnnouncement(status) {
    const messages = {
      available: 'The doctor is now available. Consultations will resume shortly.',
      busy: 'The doctor is currently busy. Please wait for your token to be called.',
      break: 'The doctor is on a short break. Consultations will resume soon.',
    };

    const text = messages[status] || messages.available;

    return {
      type: 'doctor-status',
      text,
      status,
      speech: {
        lang: 'en-IN',
        rate: 0.9,
        pitch: 1.0,
        volume: 0.8,
      },
      chime: false,
      timestamp: Date.now(),
    };
  },

  /**
   * Build a custom announcement.
   * @param {string} message - Custom text
   * @returns {object} Voice announcement payload
   */
  buildCustomAnnouncement(message) {
    return {
      type: 'custom',
      text: message,
      speech: {
        lang: 'en-IN',
        rate: 0.9,
        pitch: 1.0,
        volume: 1.0,
      },
      chime: false,
      timestamp: Date.now(),
    };
  },
};

module.exports = voiceService;
