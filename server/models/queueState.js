/**
 * QueueCure 2026 — In-Memory Queue State Model
 *
 * Centralized state store for the clinic queue system.
 * Singleton module — the single source of truth for all queue data.
 *
 * Responsibilities:
 *   - Patient CRUD (add, remove, advance)
 *   - Position and wait-time recalculation
 *   - Activity logging
 *   - Stats aggregation
 *   - Consultation history tracking for EMA prediction
 *
 * Can be swapped for a Redis/DB-backed store in production.
 */

const logger = require('../utils/logger');
const crypto = require('crypto');

class QueueState {
  constructor() {
    this.patients = [];
    this.currentToken = null;
    this.nextTokenNumber = 1;
    this.avgConsultationTime = 10; // minutes — default
    this.doctorStatus = 'available'; // 'available' | 'busy' | 'break'
    this.activityLog = [];

    // Historical consultation durations (ms) for EMA prediction
    this.consultationHistory = [];

    this.stats = {
      servedToday: 0,
      totalWaitTime: 0,     // cumulative minutes patients waited
      startTime: Date.now(),
      hourlyLoad: new Array(24).fill(0), // patients added per hour
    };
  }

  // ─── PATIENT OPERATIONS ────────────────────────────────────────

  /**
   * Add a new patient to the queue
   * @param {string} name - Patient name
   * @param {string} [priority='normal'] - 'normal' | 'urgent' | 'elderly'
   * @returns {object} The newly added patient record
   */
  addPatient(name, priority = 'normal') {
    const token = this.nextTokenNumber++;
    const waitingCount = this.getWaitingPatients().length;

    // Generate a URL-safe QR token for /track/:qrToken
    const qrToken = crypto.randomBytes(6).toString('hex');

    const patient = {
      id: `P-${Date.now()}-${token}`,
      token,
      name: name.trim(),
      status: 'waiting', // 'waiting' | 'in-progress' | 'completed' | 'no-show'
      priority,
      estimatedWait: waitingCount * this.avgConsultationTime,
      position: waitingCount + 1,
      qrToken,
      addedAt: Date.now(),
      calledAt: null,
      completedAt: null,
    };

    this.patients.push(patient);

    // Track hourly load for prediction
    const hour = new Date().getHours();
    this.stats.hourlyLoad[hour]++;

    this._addActivity(
      'patient-added',
      `Patient "${patient.name}" added — Token #${token}`
    );
    this._recalculatePositions();

    logger.info('Queue', `Patient added: Token #${token} — ${patient.name}`);
    return patient;
  }

  /**
   * Remove a patient from the queue by token number
   * @param {number} token - Token number to remove
   * @returns {object|null} Removed patient, or null if not found
   */
  removePatient(token) {
    const index = this.patients.findIndex((p) => p.token === token);
    if (index === -1) return null;

    const patient = this.patients[index];

    // If removing the currently in-progress patient, clear current token
    if (patient.status === 'in-progress' && this.currentToken === token) {
      this.currentToken = null;
    }

    this.patients.splice(index, 1);
    this._recalculatePositions();
    this._addActivity(
      'patient-removed',
      `Patient "${patient.name}" (Token #${token}) removed`
    );

    logger.info('Queue', `Patient removed: Token #${token} — ${patient.name}`);
    return patient;
  }

  /**
   * Call the next patient in the queue
   * @returns {object|null} The called patient, or null if queue is empty
   */
  callNext() {
    // Mark current in-progress patient as completed
    if (this.currentToken) {
      const current = this.patients.find(
        (p) => p.token === this.currentToken && p.status === 'in-progress'
      );
      if (current) {
        current.status = 'completed';
        current.completedAt = Date.now();
        this.stats.servedToday++;

        // Track actual consultation duration for EMA
        if (current.calledAt) {
          const durationMs = current.completedAt - current.calledAt;
          this.consultationHistory.push(durationMs);
          // Keep only last 50 records
          if (this.consultationHistory.length > 50) {
            this.consultationHistory = this.consultationHistory.slice(-50);
          }

          const waitMinutes = (current.calledAt - current.addedAt) / 60000;
          this.stats.totalWaitTime += waitMinutes;
        }
      }
    }

    // Find next waiting patient (respects insertion order — FIFO)
    const nextPatient = this.patients.find((p) => p.status === 'waiting');

    if (nextPatient) {
      nextPatient.status = 'in-progress';
      nextPatient.calledAt = Date.now();
      nextPatient.position = 0;
      nextPatient.estimatedWait = 0;
      this.currentToken = nextPatient.token;

      this._addActivity(
        'token-called',
        `Token #${nextPatient.token} called — ${nextPatient.name}`
      );

      logger.info(
        'Queue',
        `Token #${nextPatient.token} called — ${nextPatient.name}`
      );
    } else {
      this.currentToken = null;
      this._addActivity('queue-empty', 'All patients have been served');
      logger.info('Queue', 'All patients served — queue is empty');
    }

    this._recalculatePositions();
    return nextPatient || null;
  }

  // ─── CONFIGURATION ─────────────────────────────────────────────

  /**
   * Update the average consultation time
   * @param {number} minutes - New average (1–60)
   */
  updateConsultationTime(minutes) {
    const time = Math.max(1, Math.min(60, Number(minutes)));
    this.avgConsultationTime = time;
    this._recalculatePositions();
    this._addActivity(
      'consultation-time-changed',
      `Consultation time updated to ${time} minutes`
    );
    logger.info('Queue', `Consultation time changed to ${time} min`);
  }

  /**
   * Update doctor status
   * @param {string} status - 'available' | 'busy' | 'break'
   */
  setDoctorStatus(status) {
    const validStatuses = ['available', 'busy', 'break'];
    if (!validStatuses.includes(status)) return;
    this.doctorStatus = status;
    this._addActivity(
      'doctor-status-changed',
      `Doctor is now ${status === 'break' ? 'on break' : status}`
    );
    logger.info('Queue', `Doctor status → ${status}`);
  }

  // ─── QUERIES ───────────────────────────────────────────────────

  /** Get all waiting patients */
  getWaitingPatients() {
    return this.patients.filter((p) => p.status === 'waiting');
  }

  /** Get the currently in-progress patient */
  getCurrentPatient() {
    return this.patients.find((p) => p.status === 'in-progress') || null;
  }

  /** Find a patient by token number */
  getPatientByToken(token) {
    return this.patients.find((p) => p.token === Number(token)) || null;
  }

  /** Find a patient by QR token string */
  getPatientByQrToken(qrToken) {
    return this.patients.find((p) => p.qrToken === qrToken) || null;
  }

  /** Get consultation history durations in minutes */
  getConsultationHistoryMinutes() {
    return this.consultationHistory.map((ms) => ms / 60000);
  }

  /**
   * Get the full serializable state for Socket.IO broadcast
   * @returns {object}
   */
  getState() {
    const waiting = this.getWaitingPatients();
    const currentPatient = this.getCurrentPatient();

    return {
      patients: this.patients,
      currentToken: this.currentToken,
      currentPatient: currentPatient,
      avgConsultationTime: this.avgConsultationTime,
      doctorStatus: this.doctorStatus,
      activityLog: this.activityLog.slice(-50), // last 50
      stats: {
        servedToday: this.stats.servedToday,
        totalWaitTime: Math.round(this.stats.totalWaitTime * 100) / 100,
        avgWaitTime:
          this.stats.servedToday > 0
            ? Math.round(this.stats.totalWaitTime / this.stats.servedToday)
            : 0,
        waitingCount: waiting.length,
        totalPatients: this.patients.length,
        queueCompletionTime: waiting.length * this.avgConsultationTime,
        hourlyLoad: this.stats.hourlyLoad,
      },
    };
  }

  // ─── PRIVATE HELPERS ───────────────────────────────────────────

  /**
   * Recalculate positions and estimated wait for all waiting patients
   */
  _recalculatePositions() {
    let position = 1;
    this.patients.forEach((patient) => {
      if (patient.status === 'waiting') {
        patient.position = position;
        patient.estimatedWait = position * this.avgConsultationTime;
        position++;
      } else if (patient.status === 'in-progress') {
        patient.position = 0;
        patient.estimatedWait = 0;
      }
    });
  }

  /**
   * Add an entry to the activity log
   * @param {string} type - Activity type identifier
   * @param {string} message - Human-readable description
   */
  _addActivity(type, message) {
    const entry = {
      id: `A-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      message,
      timestamp: Date.now(),
    };

    this.activityLog.push(entry);

    // Keep log from growing unbounded
    if (this.activityLog.length > 200) {
      this.activityLog = this.activityLog.slice(-100);
    }

    return entry;
  }
}

// ── Singleton export ───────────────────────────────────────────
const queueState = new QueueState();
module.exports = queueState;
