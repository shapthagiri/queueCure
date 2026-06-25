/**
 * QueueCure 2026 — Smart Queue Prediction Service
 *
 * Provides intelligent queue analytics without ML:
 *   1. Queue Health assessment (Excellent → Critical)
 *   2. Predicted wait time (EMA-based or fallback)
 *   3. Predicted queue length in 30 minutes
 *   4. Clinic efficiency score (0–100)
 *   5. Smart text insights
 *
 * Uses Exponential Moving Average (EMA) on actual consultation
 * durations for adaptive wait-time prediction.
 */

const queueState = require('../models/queueState');
const logger = require('../utils/logger');

// EMA smoothing factor — higher values weight recent data more
const EMA_ALPHA = 0.3;

const predictionService = {
  /**
   * Compute the EMA of consultation duration in minutes.
   * Falls back to the manually-set avgConsultationTime if
   * insufficient history exists.
   * @returns {number} EMA in minutes
   */
  getEMA() {
    const history = queueState.getConsultationHistoryMinutes();
    if (history.length < 2) {
      return queueState.avgConsultationTime;
    }

    let ema = history[0];
    for (let i = 1; i < history.length; i++) {
      ema = EMA_ALPHA * history[i] + (1 - EMA_ALPHA) * ema;
    }
    return Math.round(ema * 100) / 100;
  },

  /**
   * Assess overall queue health.
   * @returns {'Excellent'|'Good'|'Moderate'|'Busy'|'Critical'}
   */
  getQueueHealth() {
    const waitingCount = queueState.getWaitingPatients().length;
    const consultTime = queueState.avgConsultationTime;
    const totalWaitMinutes = waitingCount * consultTime;

    if (waitingCount === 0) return 'Excellent';
    if (totalWaitMinutes <= 15) return 'Good';
    if (totalWaitMinutes <= 40) return 'Moderate';
    if (totalWaitMinutes <= 75) return 'Busy';
    return 'Critical';
  },

  /**
   * Predicted wait time for the last person in the queue.
   * Uses EMA when available, falls back to static avg.
   * @returns {number} Minutes
   */
  getPredictedWaitTime() {
    const waitingCount = queueState.getWaitingPatients().length;
    const ema = this.getEMA();
    const baseWait = waitingCount * ema;

    // Rush-hour multiplier: if current hour load is 1.5× the average
    const hourlyLoad = queueState.stats.hourlyLoad;
    const currentHour = new Date().getHours();
    const totalLoad = hourlyLoad.reduce((a, b) => a + b, 0);
    const activeHours = hourlyLoad.filter((h) => h > 0).length || 1;
    const avgLoad = totalLoad / activeHours;

    let multiplier = 1;
    if (avgLoad > 0 && hourlyLoad[currentHour] > avgLoad * 1.5) {
      multiplier = 1.2; // 20% buffer during peak
    }

    return Math.round(baseWait * multiplier);
  },

  /**
   * Predict queue length 30 minutes from now.
   * Uses recent arrival rate and service rate to project.
   * @returns {number} Estimated queue length
   */
  getPredictedQueueLength30Min() {
    const currentWaiting = queueState.getWaitingPatients().length;
    const consultTime = this.getEMA();

    // Arrival rate: patients added in the last hour
    const hourlyLoad = queueState.stats.hourlyLoad;
    const currentHour = new Date().getHours();
    const prevHour = currentHour > 0 ? currentHour - 1 : 23;
    const recentArrivals = hourlyLoad[currentHour] + hourlyLoad[prevHour];
    const arrivalRate30Min = recentArrivals / 4; // approximate 30-min rate

    // Service rate: patients served in 30 min
    const serviceRate30Min = consultTime > 0 ? 30 / consultTime : 0;

    // Doctor availability factor
    let serviceFactor = 1;
    if (queueState.doctorStatus === 'break') serviceFactor = 0;
    else if (queueState.doctorStatus === 'busy') serviceFactor = 0.5;

    const predicted =
      currentWaiting +
      Math.round(arrivalRate30Min) -
      Math.round(serviceRate30Min * serviceFactor);

    return Math.max(0, Math.round(predicted));
  },

  /**
   * Clinic efficiency score (0–100).
   * Weights: avg wait time, throughput, current queue burden.
   * @returns {number}
   */
  getEfficiencyScore() {
    const stats = queueState.getState().stats;
    const waitingCount = stats.waitingCount;
    const avgWait = stats.avgWaitTime;
    const served = stats.servedToday;

    // ── Wait time score (40% weight) ──
    // Perfect = 0 min wait, 0 points at 60+ min
    const waitScore = Math.max(0, 100 - avgWait * 1.67);

    // ── Throughput score (35% weight) ──
    // Based on patients served — more is better, caps at 30
    const throughputScore = Math.min(100, (served / 30) * 100);

    // ── Queue burden score (25% weight) ──
    // 0 waiting = 100, 15+ waiting = 0
    const burdenScore = Math.max(0, 100 - waitingCount * 6.67);

    const score = Math.round(
      waitScore * 0.4 + throughputScore * 0.35 + burdenScore * 0.25
    );

    return Math.max(0, Math.min(100, score));
  },

  /**
   * Generate human-readable smart insights.
   * @returns {string[]} Array of insight strings
   */
  getSmartInsights() {
    const insights = [];
    const waitingCount = queueState.getWaitingPatients().length;
    const health = this.getQueueHealth();
    const efficiency = this.getEfficiencyScore();
    const served = queueState.stats.servedToday;
    const doctorStatus = queueState.doctorStatus;
    const predicted30 = this.getPredictedQueueLength30Min();

    // Health-based insight
    if (health === 'Excellent' || health === 'Good') {
      insights.push('Clinic operating efficiently. Queue is manageable.');
    } else if (health === 'Moderate') {
      insights.push(
        'Queue is moderate. Consider reducing consultation time to ease flow.'
      );
    } else if (health === 'Busy') {
      insights.push(
        'Queue growing rapidly. Additional staff recommended to reduce wait times.'
      );
    } else {
      insights.push(
        'Critical queue load! Immediate action needed — consider opening a second counter.'
      );
    }

    // Doctor status insight
    if (doctorStatus === 'break' && waitingCount > 0) {
      insights.push(
        `Doctor is on break. ${waitingCount} patient(s) waiting — resume soon to prevent buildup.`
      );
    } else if (doctorStatus === 'busy' && waitingCount > 5) {
      insights.push(
        'Doctor is busy with extended consultation. Queue will grow during this period.'
      );
    }

    // Trend insight
    if (predicted30 > waitingCount + 3) {
      insights.push(
        `Queue projected to grow to ~${predicted30} in the next 30 minutes.`
      );
    } else if (predicted30 < waitingCount && waitingCount > 0) {
      insights.push(
        'Queue is expected to shrink over the next 30 minutes. Good pace.'
      );
    }

    // Throughput insight
    if (served > 0 && efficiency >= 80) {
      insights.push(
        `Strong performance today — ${served} patient(s) served with a ${efficiency}% efficiency score.`
      );
    } else if (served > 10 && efficiency < 50) {
      insights.push(
        `Efficiency is low (${efficiency}%). Average wait time may be too high.`
      );
    }

    // Empty queue insight
    if (waitingCount === 0 && served === 0) {
      insights.push('No patients yet. The clinic is ready to receive patients.');
    } else if (waitingCount === 0 && served > 0) {
      insights.push(
        `All patients served! ${served} consultations completed today.`
      );
    }

    // Peak hour insight
    const hourlyLoad = queueState.stats.hourlyLoad;
    const peakHour = hourlyLoad.indexOf(Math.max(...hourlyLoad));
    const peakCount = hourlyLoad[peakHour];
    if (peakCount > 3) {
      const peakLabel = `${String(peakHour).padStart(2, '0')}:00`;
      insights.push(`Peak hour so far: ${peakLabel} with ${peakCount} arrivals.`);
    }

    return insights;
  },

  /**
   * Identify peak hours from today's load data.
   * @returns {number[]} Array of hour indices (0–23) that are above average
   */
  getPeakHours() {
    const hourlyLoad = queueState.stats.hourlyLoad;
    const total = hourlyLoad.reduce((a, b) => a + b, 0);
    const activeHours = hourlyLoad.filter((h) => h > 0).length || 1;
    const avg = total / activeHours;

    const peaks = [];
    hourlyLoad.forEach((count, hour) => {
      if (count > avg * 1.3 && count > 0) {
        peaks.push(hour);
      }
    });
    return peaks;
  },

  /**
   * Get the full prediction payload for broadcast / API response.
   * @returns {object}
   */
  getFullPrediction() {
    return {
      ema: this.getEMA(),
      queueHealth: this.getQueueHealth(),
      predictedWaitTime: this.getPredictedWaitTime(),
      predictedQueueLength30Min: this.getPredictedQueueLength30Min(),
      efficiencyScore: this.getEfficiencyScore(),
      insights: this.getSmartInsights(),
      peakHours: this.getPeakHours(),
      hourlyLoad: queueState.stats.hourlyLoad,
      confidence:
        queueState.getConsultationHistoryMinutes().length >= 5
          ? 'high'
          : queueState.getConsultationHistoryMinutes().length >= 2
          ? 'medium'
          : 'low',
    };
  },
};

module.exports = predictionService;
