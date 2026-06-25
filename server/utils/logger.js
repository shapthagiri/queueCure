/**
 * QueueCure 2026 — Structured Logger
 *
 * Provides colored, timestamped logging with severity levels.
 * Keeps console output clean and scannable during development
 * and structured enough for production log aggregation.
 */

const LOG_LEVELS = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
};

const COLORS = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  white: '\x1b[37m',
};

const LEVEL_CONFIG = {
  DEBUG: { color: COLORS.dim, icon: '🔍' },
  INFO: { color: COLORS.cyan, icon: '📋' },
  WARN: { color: COLORS.yellow, icon: '⚠️' },
  ERROR: { color: COLORS.red, icon: '❌' },
};

const currentLevel =
  LOG_LEVELS[
    (process.env.LOG_LEVEL || 'DEBUG').toUpperCase()
  ] ?? LOG_LEVELS.DEBUG;

/**
 * Format a timestamp for log output
 * @returns {string} HH:MM:SS.mmm
 */
function timestamp() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  return `${h}:${m}:${s}.${ms}`;
}

/**
 * Core log function
 * @param {'DEBUG'|'INFO'|'WARN'|'ERROR'} level
 * @param {string} scope - Module or feature name (e.g. 'Socket', 'Queue')
 * @param {string} message
 * @param {object} [data] - Optional structured data to log
 */
function log(level, scope, message, data) {
  if (LOG_LEVELS[level] < currentLevel) return;

  const { color, icon } = LEVEL_CONFIG[level];
  const ts = `${COLORS.dim}${timestamp()}${COLORS.reset}`;
  const tag = `${color}[${scope}]${COLORS.reset}`;
  const lvl = `${color}${level.padEnd(5)}${COLORS.reset}`;

  const parts = [`${ts} ${icon} ${lvl} ${tag} ${message}`];

  if (data !== undefined && data !== null) {
    if (typeof data === 'object') {
      parts.push(`${COLORS.dim}${JSON.stringify(data, null, 2)}${COLORS.reset}`);
    } else {
      parts.push(`${COLORS.dim}${data}${COLORS.reset}`);
    }
  }

  const output = parts.join('\n');

  if (level === 'ERROR') {
    console.error(output);
  } else if (level === 'WARN') {
    console.warn(output);
  } else {
    console.log(output);
  }
}

const logger = {
  debug: (scope, message, data) => log('DEBUG', scope, message, data),
  info: (scope, message, data) => log('INFO', scope, message, data),
  warn: (scope, message, data) => log('WARN', scope, message, data),
  error: (scope, message, data) => log('ERROR', scope, message, data),
};

module.exports = logger;
