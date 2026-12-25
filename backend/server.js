import { config } from './src/config.js';
import { db, run } from './src/db.js';
import { createApp } from './src/app.js';
import { disconnect } from './src/lib/events.js';
import { now } from './src/lib/time.js';
import { backupIfDue } from './src/services/backup.js';
import { expireOrders } from './src/services/orders.js';
import { isSetUp } from './src/services/settings.js';
import { getSetupCode } from './src/services/setup.js';

const server = createApp().listen(config.port, config.host, (err) => {
  if (err) {
    console.error(`Could not listen on port ${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Bunk server running at http://localhost:${config.port} (${config.env}, ${config.timezone})`);
  console.log(`Database: ${config.dbPath}`);
  if (!isSetUp()) {
    console.log(`\n  First run. Open the address above and enter this setup code: ${getSetupCode()}\n`);
  }
});

const job = (name, fn) => async () => {
  try {
    await fn();
  } catch (err) {
    console.error(`${name} failed: ${err.message}`);
  }
};
const expire = job('Expiring orders', expireOrders);
const daily = job('Daily backup', async () => {
  run('DELETE FROM sessions WHERE expires_at < ?', now());
  if (!isSetUp()) return;
  const name = await backupIfDue();
  if (name) console.log(`Backup saved: ${name}`);
});
expire();
daily();
const timers = [setInterval(expire, 60_000), setInterval(daily, 30 * 60_000)];

function shutDown(signal) {
  console.log(`${signal} received, shutting down`);
  timers.forEach(clearInterval);
  disconnect(() => true); // live-update streams would hold the server open
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutDown('SIGTERM'));
process.on('SIGINT', () => shutDown('SIGINT'));
