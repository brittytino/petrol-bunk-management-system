import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from './config.js';
import { migrations } from './schema.js';

if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
// FULL, not NORMAL: bunks lose power without warning, and a committed bill has
// to survive that.
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

const applied = db.pragma('user_version', { simple: true });
if (applied > migrations.length) {
  throw new Error(
    `This database was created by a newer version of the software (schema ${applied}, this build knows ${migrations.length}). Update the software before starting it.`,
  );
}
migrations.slice(applied).forEach((sql, i) => {
  db.transaction(() => {
    db.exec(sql);
    db.pragma(`user_version = ${applied + i + 1}`);
  })();
});

const cache = new Map();
/** Prepared statement, cached by its SQL text. */
export function sql(text) {
  let stmt = cache.get(text);
  if (!stmt) {
    stmt = db.prepare(text);
    cache.set(text, stmt);
  }
  return stmt;
}

/** Runs fn in a write transaction. Nested calls join the outer one. */
export function tx(fn) {
  return db.transaction(fn).immediate();
}

const camelKeys = new Map();
const camelKey = (key) => {
  let out = camelKeys.get(key);
  if (!out) {
    out = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    camelKeys.set(key, out);
  }
  return out;
};

const BOOLEANS = new Set(['active', 'must_change_password', 'review_hidden', 'adjusted']);
const JSON_COLUMNS = new Set(['vehicles', 'denominations', 'detail']);

/** snake_case row to the camelCase object the API returns. */
export function toApi(row) {
  if (!row) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (BOOLEANS.has(key)) out[camelKey(key)] = Boolean(value);
    else if (JSON_COLUMNS.has(key) && typeof value === 'string') out[camelKey(key)] = JSON.parse(value);
    else out[camelKey(key)] = value;
  }
  return out;
}

export const one = (text, ...params) => toApi(sql(text).get(...params));
export const all = (text, ...params) => sql(text).all(...params).map(toApi);
export const run = (text, ...params) => sql(text).run(...params);
export const value = (text, ...params) => {
  const row = sql(text).get(...params);
  return row ? Object.values(row)[0] : undefined;
};
