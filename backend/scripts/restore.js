// Usage: npm run restore -- <backup file>
// Replaces the live database with a backup. The server must be stopped. The
// current database is kept next to the backups as before-restore-*.db.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from '../src/config.js';
import { migrations } from '../src/schema.js';

function fail(message) {
  console.error(message);
  process.exit(1);
}

const arg = process.argv[2];
if (!arg) fail('Usage: npm run restore -- <backup file>');
const source = [path.resolve(process.env.INIT_CWD || '.', arg), path.join(config.backupDir, arg)].find((f) => fs.existsSync(f));
if (!source) fail(`Cannot find ${arg}, here or in ${config.backupDir}.`);

try {
  const backup = new Database(source, { readonly: true });
  const version = backup.pragma('user_version', { simple: true });
  const healthy = backup.pragma('integrity_check', { simple: true }) === 'ok' && version > 0 && backup.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0;
  backup.close();
  if (!healthy) throw new Error('failed its checks');
  if (version > migrations.length) fail('This backup is from a newer version of the software. Update first, then restore.');
} catch (err) {
  fail(`${source} is not a backup of this software (${err.message}).`);
}

if (fs.existsSync(config.dbPath)) {
  try {
    const live = new Database(config.dbPath, { timeout: 500 });
    // Leaving WAL mode needs sole access, so this fails if the server is up. It
    // also folds the -wal file into the main one, ready to be copied.
    live.pragma('journal_mode = DELETE');
    live.close();
  } catch {
    fail('The database is in use. Stop the server, then run this again.');
  }
  fs.mkdirSync(config.backupDir, { recursive: true });
  const kept = path.join(config.backupDir, `before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  fs.copyFileSync(config.dbPath, kept);
  console.log(`Current data kept as ${kept}`);
}
fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
fs.copyFileSync(source, `${config.dbPath}.new`);
fs.renameSync(`${config.dbPath}.new`, config.dbPath);
console.log(`Restored ${source}. Start the server again.`);
