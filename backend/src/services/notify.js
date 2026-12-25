import crypto from 'node:crypto';
import { all, one, run } from '../db.js';
import { config } from '../config.js';
import { now } from '../lib/time.js';
import { toUser } from '../lib/events.js';
import { getSetting } from './settings.js';

/**
 * Optional hand-off to an SMS or WhatsApp gateway. The bunk points
 * NOTIFY_WEBHOOK_URL at its provider (or a small relay) and gets one signed
 * JSON POST per customer message. A failure never blocks the counter.
 */
async function sendWebhook(user, message) {
  if (!config.notifyWebhookUrl) return;
  const body = JSON.stringify({
    to: { name: user.name, phone: `+91${user.phone}` },
    title: message.title,
    message: message.body,
    bunk: getSetting('bunk').name,
    sentAt: now(),
  });
  const headers = { 'Content-Type': 'application/json' };
  if (config.notifyWebhookSecret) {
    headers['X-Signature'] = crypto.createHmac('sha256', config.notifyWebhookSecret).update(body).digest('hex');
  }
  try {
    const res = await fetch(config.notifyWebhookUrl, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) console.error(`Notification webhook answered ${res.status}`);
  } catch (err) {
    console.error(`Notification webhook failed: ${err.message}`);
  }
}

/** Call after the transaction commits, so nobody hears about a rolled-back change. */
export function notifyUser(userId, message) {
  run(
    'INSERT INTO notifications (user_id, title, body, link, created_at) VALUES (?,?,?,?,?)',
    userId, message.title, message.body, message.link ?? null, now(),
  );
  toUser(userId, { type: 'notification', title: message.title, body: message.body });
  const user = one('SELECT name, phone, role FROM users WHERE id = ?', userId);
  if (user?.role === 'customer') sendWebhook(user, message);
}

export function notifyManagers(message) {
  for (const { id } of all("SELECT id FROM users WHERE role IN ('owner','manager') AND active = 1")) {
    notifyUser(id, message);
  }
}
