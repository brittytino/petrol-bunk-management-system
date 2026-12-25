import { run } from '../db.js';
import { now } from './time.js';

/** Records who did what. Call inside the same transaction as the change. */
export function audit(actor, action, detail = {}) {
  run(
    'INSERT INTO audit_log (user_id, action, detail, ip, created_at) VALUES (?,?,?,?,?)',
    actor?.id ?? null, action, JSON.stringify(detail), actor?.ip ?? null, now(),
  );
}
