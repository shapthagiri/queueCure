/**
 * QueueCure 2026 — Queue Controller
 */

const queueState = require('../models/queueState');
const logger = require('../utils/logger');

const VALID_PRIORITIES = ['normal', 'urgent', 'elderly'];
const VALID_DOCTOR_STATUSES = ['available', 'busy', 'break'];

const queueController = {

  addPatient(name, priority = 'normal') {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return { success: false, error: 'Patient name is required' };
    }

    if (name.trim().length > 100) {
      return { success: false, error: 'Patient name must be under 100 characters' };
    }

    if (!VALID_PRIORITIES.includes(priority)) {
      priority = 'normal';
    }

    const patient = queueState.addPatient(name, priority);
    return { success: true, patient };
  },

  removePatient(token) {
    const tokenNum = Number(token);

    if (!token || isNaN(tokenNum) || tokenNum < 1) {
      return { success: false, error: 'A valid token number is required' };
    }

    const patient = queueState.getPatientByToken(tokenNum);

    if (!patient) {
      return { success: false, error: `Patient with token #${tokenNum} not found` };
    }

    if (patient.status === 'completed') {
      return {
        success: false,
        error: `Token #${tokenNum} has already been completed`,
      };
    }

    const removed = queueState.removePatient(tokenNum);
    return { success: true, patient: removed };
  },

  callNext() {
    const waiting = queueState.getWaitingPatients();

    if (waiting.length === 0 && !queueState.currentToken) {
      return { success: false, message: 'No patients in queue' };
    }

    const patient = queueState.callNext();

    return {
      success: true,
      patient,
      message: patient
        ? `Token #${patient.token} called — ${patient.name}`
        : 'All patients have been served',
    };
  },

  updateConsultationTime(time) {
    const minutes = Number(time);

    if (isNaN(minutes) || minutes < 1 || minutes > 60) {
      return {
        success: false,
        error: 'Consultation time must be between 1 and 60 minutes',
      };
    }

    queueState.updateConsultationTime(minutes);

    return {
      success: true,
      avgConsultationTime: queueState.avgConsultationTime,
    };
  },

  updateDoctorStatus(status) {
    if (!VALID_DOCTOR_STATUSES.includes(status)) {
      return {
        success: false,
        error: `Invalid doctor status. Must be one of: ${VALID_DOCTOR_STATUSES.join(', ')}`,
      };
    }

    queueState.setDoctorStatus(status);
    return { success: true, doctorStatus: status };
  },

  // ✅ FIXED + CLEAN STATE FORMAT
  getState() {
    const state = queueState.getState();

    return {
      queue: state.patients,
      currentToken: state.currentToken,
      avgConsultationTime: state.avgConsultationTime,
      doctorStatus: state.doctorStatus,
    };
  },

  getPatientByToken(token) {
    const tokenNum = Number(token);

    if (!token || isNaN(tokenNum)) {
      return { success: false, error: 'A valid token number is required' };
    }

    const patient = queueState.getPatientByToken(tokenNum);

    if (!patient) {
      return { success: false, error: `Patient with token #${tokenNum} not found` };
    }

    return { success: true, patient };
  },

  getPatientByQrToken(qrToken) {
    if (!qrToken || typeof qrToken !== 'string') {
      return { success: false, error: 'A valid QR token is required' };
    }

    const patient = queueState.getPatientByQrToken(qrToken);

    if (!patient) {
      return { success: false, error: 'Patient not found for this QR code' };
    }

    return { success: true, patient };
  },
};

module.exports = queueController;