import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { db } from '../db.js';
import { config } from '../config.js';
import { dateKey } from '../lib/time.js';

const NAME = /^bunk-\d{8}-\d{6}\.db$/;

const stamp = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateKey(d).replaceAll('-', '')}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
};

export function listBackups() {
  if (!fs.existsSync(config.backupDir)) return [];
  return fs.readdirSync(config.backupDir)
    .filter((name) => NAME.test(name))
    .sort()
    .reverse()
    .map((name) => {
      const { size, mtime } = fs.statSync(path.join(config.backupDir, name));
      return { name, size, createdAt: mtime.toISOString() };
    });
}

/** Consistent copy of the live database, then drops copies beyond BACKUP_KEEP. */
export async function createBackup() {
  fs.mkdirSync(config.backupDir, { recursive: true });
  const name = `bunk-${stamp()}.db`;
  const target = path.join(config.backupDir, name);
  // Written under a temporary name so a half-finished copy never looks like a backup.
  await db.backup(`${target}.part`);
  const copy = new Database(`${target}.part`);
  try {
    // Out of WAL mode the backup is a single file, safe to copy to a USB stick.
    copy.pragma('journal_mode = DELETE');
    const check = copy.pragma('quick_check', { simple: true });
    if (check !== 'ok') throw new Error(`The backup failed its check: ${check}`);
  } finally {
    copy.close();
  }
  fs.renameSync(`${target}.part`, target);
  for (const old of listBackups().slice(Math.max(1, config.backupKeep))) fs.rmSync(path.join(config.backupDir, old.name));
  return name;
}

export async function backupIfDue() {
  const today = `bunk-${dateKey().replaceAll('-', '')}`;
  if (!listBackups().some((b) => b.name.startsWith(today))) return createBackup();
  return null;
}

export function backupPath(name) {
  if (!NAME.test(name)) return null;
  const file = path.join(config.backupDir, name);
  return fs.existsSync(file) ? file : null;
}
