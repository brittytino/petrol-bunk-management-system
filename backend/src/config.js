import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(backendDir, '..');

dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

// Business dates, slots and reports all follow the bunk's local clock, so the
// time zone has to be fixed before anything creates a Date.
process.env.TZ = process.env.TZ || 'Asia/Kolkata';

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

const dataDir = path.resolve(rootDir, process.env.DATA_DIR || 'data');

function trustProxy(value) {
  if (!value || value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value; // e.g. "loopback" or a subnet
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  host: process.env.HOST || '0.0.0.0',
  port: int(process.env.PORT, 5000),
  timezone: process.env.TZ,
  dataDir,
  dbPath: process.env.DB_PATH || path.join(dataDir, 'bunk.db'),
  backupDir: path.resolve(rootDir, process.env.BACKUP_DIR || path.join(dataDir, 'backups')),
  backupKeep: int(process.env.BACKUP_KEEP, 14),
  webDir: path.join(rootDir, 'dist'),
  trustProxy: trustProxy(process.env.TRUST_PROXY),
  notifyWebhookUrl: process.env.NOTIFY_WEBHOOK_URL || '',
  notifyWebhookSecret: process.env.NOTIFY_WEBHOOK_SECRET || '',
};
