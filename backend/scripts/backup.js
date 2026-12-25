// Usage: npm run backup. Safe while the server is running.
import path from 'node:path';
import { config } from '../src/config.js';
import { createBackup } from '../src/services/backup.js';

console.log(`Backup saved: ${path.join(config.backupDir, await createBackup())}`);
