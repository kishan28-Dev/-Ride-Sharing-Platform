/**
 * Very small logger: prints "time [service] LEVEL: message".
 * Set LOG_LEVEL in .env to one of: silent, error, warn, info, debug.
 */
const LEVELS = { silent: -1, error: 0, warn: 1, info: 2, debug: 3 };

function createLogger(serviceName) {
  function log(level, message, extra) {
    const currentLevel = LEVELS[process.env.LOG_LEVEL] ?? LEVELS.info;
    if (LEVELS[level] > currentLevel) return;

    const line = `${new Date().toISOString()} [${serviceName}] ${level.toUpperCase()}: ${message}`;
    const print = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;

    if (extra !== undefined) print(line, extra);
    else print(line);
  }

  return {
    error: (message, extra) => log('error', message, extra),
    warn: (message, extra) => log('warn', message, extra),
    info: (message, extra) => log('info', message, extra),
    debug: (message, extra) => log('debug', message, extra),
  };
}

module.exports = { createLogger };
