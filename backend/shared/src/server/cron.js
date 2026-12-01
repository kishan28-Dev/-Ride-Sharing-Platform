/**
 * Small wrapper around node-cron so every scheduled job:
 *  - logs when it runs and how long it took,
 *  - never crashes the service if it throws,
 *  - is NOT started during tests (tests call the job function directly).
 *
 *   scheduleJob({ name: 'document-expiry', schedule: '0 6 * * *', task: runExpiryCheck, logger })
 *
 * Cron format: minute hour day-of-month month day-of-week
 *   '0 6 * * *' = every day at 06:00     '*\/15 * * * *' = every 15 minutes
 */
const cron = require('node-cron');
const { isTest, getEnv } = require('../config/env');

const tasks = [];

function scheduleJob({ name, schedule, task, logger }) {
  if (isTest) return null;

  let running = false; // never run the same job twice at the same time
  const job = cron.schedule(
    schedule,
    async () => {
      if (running) {
        logger.warn(`[cron] ${name} skipped: the previous run is still going`);
        return;
      }
      running = true;
      const started = Date.now();
      try {
        const result = await task(new Date());
        logger.info(`[cron] ${name} finished in ${Date.now() - started} ms ${result ? JSON.stringify(result) : ''}`);
      } catch (err) {
        logger.error(`[cron] ${name} failed: ${err.stack || err.message}`);
      } finally {
        running = false;
      }
    },
    { timezone: getEnv('TIMEZONE', 'Asia/Kolkata'), name }
  );
  tasks.push(job);
  logger.info(`[cron] scheduled "${name}" (${schedule})`);
  return job;
}

function stopAllJobs() {
  tasks.forEach((job) => job.stop());
  tasks.length = 0;
}

module.exports = { scheduleJob, stopAllJobs };
