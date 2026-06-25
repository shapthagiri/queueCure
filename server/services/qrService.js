/**
 * QueueCure 2026 — QR Code Service
 *
 * Generates QR codes that link to the patient tracking page.
 * Extracted from routes/api.js for clean separation of concerns.
 */

const QRCode = require('qrcode');
const logger = require('../utils/logger');

const QR_OPTIONS = {
  width: 300,
  margin: 2,
  color: {
    dark: '#14B8A6',  // teal-500
    light: '#0B1020', // dark background
  },
  errorCorrectionLevel: 'M',
};

const qrService = {
  /**
   * Generate a QR code data URL for a patient tracking page.
   * @param {string} clientUrl - Base URL of the frontend client
   * @param {string} qrToken - The patient's QR token string
   * @returns {Promise<{qr: string, url: string}>}
   */
  async generatePatientQR(clientUrl, qrToken) {
    const trackUrl = `${clientUrl}/track/${qrToken}`;

    try {
      const qrDataUrl = await QRCode.toDataURL(trackUrl, QR_OPTIONS);
      logger.debug('QR', `Generated QR for: ${trackUrl}`);
      return { qr: qrDataUrl, url: trackUrl };
    } catch (error) {
      logger.error('QR', 'Failed to generate QR code', { error: error.message });
      throw new Error('QR code generation failed');
    }
  },

  /**
   * Generate a QR code data URL for the waiting-room display page.
   * @param {string} clientUrl - Base URL of the frontend client
   * @returns {Promise<{qr: string, url: string}>}
   */
  async generateDisplayQR(clientUrl) {
    const displayUrl = `${clientUrl}/display`;

    try {
      const qrDataUrl = await QRCode.toDataURL(displayUrl, QR_OPTIONS);
      logger.debug('QR', `Generated display QR for: ${displayUrl}`);
      return { qr: qrDataUrl, url: displayUrl };
    } catch (error) {
      logger.error('QR', 'Failed to generate display QR', {
        error: error.message,
      });
      throw new Error('QR code generation failed');
    }
  },
};

module.exports = qrService;
