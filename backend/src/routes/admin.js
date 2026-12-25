import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router } from 'express';
import { all, one, run, tx, value } from '../db.js';
import { config } from '../config.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { endAllSessions, hashPassword, isAtLeast, requireRole } from '../lib/auth.js';
import { clientCount, toEveryone } from '../lib/events.js';
import { now } from '../lib/time.js';
import { id, milli, paise, parse, phone, required, z } from '../lib/validate.js';
import { backupPath, createBackup, listBackups } from '../services/backup.js';
import { bunkSchema, getSetting, preorderSchema, saveSetting } from '../services/settings.js';
import { addFuel, addTank } from '../services/setup.js';
import { changePrice, openRowsForFuel } from '../services/shifts.js';

// People, prices, equipment, settings and the server itself.
export const router = Router();
const manager = requireRole('manager');
const owner = requireRole('owner');

const uniqueName = (what, write) => {
  try {
    return write();
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') throw conflict(`${what} with this name already exists.`);
    throw err;
  }
};

/* People */

const temporaryPassword = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes: read out loud at the counter
  return Array.from({ length: 10 }, () => letters[crypto.randomInt(letters.length)]).join('');
};

/** Managers look after attendants and customers. Only the owner touches managers and owners. */
function editable(actor, userId) {
  const user = one('SELECT * FROM users WHERE id = ?', userId);
  if (!user) throw notFound('Person');
  if (isAtLeast(user, 'manager') && actor.role !== 'owner') throw forbidden('Only the owner can change this account.');
  return user;
}

router.get('/users', manager, (req, res) => {
  const q = parse(z.object({ type: z.enum(['staff', 'customer']), search: z.string().trim().max(60).default('') }), req.query);
  const like = `%${q.search}%`;
  res.json(all(
    `SELECT u.id, u.role, u.name, u.phone, u.email, u.active, u.must_change_password, u.credit_account_id, u.created_at, u.last_login_at, a.name AS credit_account_name,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.status = 'completed') AS completed_orders,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.status = 'expired') AS missed_orders
       FROM users u LEFT JOIN credit_accounts a ON a.id = u.credit_account_id
      WHERE (u.role = 'customer') = ? AND (u.name LIKE ? OR u.phone LIKE ?)
      ORDER BY u.active DESC, u.name LIMIT 300`, q.type === 'customer' ? 1 : 0, like, like));
});

router.post('/users', manager, async (req, res) => {
  const input = parse(z.object({ name: required('Name', 80), phone, role: z.enum(['attendant', 'manager', 'owner']) }), req.body);
  if (input.role !== 'attendant' && req.user.role !== 'owner') throw forbidden('Only the owner can add managers.');
  if (one('SELECT id FROM users WHERE phone = ?', input.phone)) throw conflict('This mobile number already has an account.');
  const password = temporaryPassword();
  const { lastInsertRowid } = run(
    'INSERT INTO users (role, name, phone, password_hash, must_change_password, created_at) VALUES (?,?,?,?,1,?)',
    input.role, input.name, input.phone, await hashPassword(password), now());
  audit(req.user, 'staff.add', { name: input.name, role: input.role });
  res.status(201).json({ id: Number(lastInsertRowid), temporaryPassword: password });
});

router.patch('/users/:id', manager, (req, res) => {
  const user = editable(req.user, parse(id, req.params.id));
  const input = parse(z.object({
    name: required('Name', 80).optional(), active: z.boolean().optional(),
    role: z.enum(['attendant', 'manager', 'owner']).optional(), creditAccountId: id.nullable().optional(),
  }), req.body);
  if (user.id === req.user.id && (input.active === false || (input.role && input.role !== user.role))) {
    throw badRequest('You cannot disable or change the role of your own account.');
  }
  if (input.role && input.role !== user.role) {
    if (req.user.role !== 'owner') throw forbidden('Only the owner can change roles.');
    if (user.role === 'customer') throw badRequest('A customer account cannot become a staff account. Add the person as staff with another number.');
  }
  if (input.creditAccountId !== undefined && user.role !== 'customer') throw badRequest('Only customers can be linked to a credit account.');
  if (input.creditAccountId && !one('SELECT id FROM credit_accounts WHERE id = ?', input.creditAccountId)) throw notFound('Credit account');
  if (input.active === false && one("SELECT id FROM shifts WHERE user_id = ? AND status = 'open'", user.id)) {
    throw conflict(`Close ${user.name}'s shift first.`);
  }
  const next = { ...user, ...input };
  run('UPDATE users SET name = ?, active = ?, role = ?, credit_account_id = ? WHERE id = ?', next.name, next.active ? 1 : 0, next.role, next.creditAccountId, user.id);
  if (input.active === false) endAllSessions(user.id);
  audit(req.user, 'user.edit', { name: user.name, ...input });
  res.json({ ok: true });
});

router.post('/users/:id/reset-password', manager, async (req, res) => {
  const user = editable(req.user, parse(id, req.params.id));
  if (user.id === req.user.id) throw badRequest('Change your own password from your account page.');
  const password = temporaryPassword();
  run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', await hashPassword(password), user.id);
  endAllSessions(user.id);
  audit(req.user, 'password.reset', { name: user.name });
  res.json({ temporaryPassword: password });
});

/* Fuels and prices */

const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Choose a colour.');

router.get('/equipment', manager, (_req, res) => res.json({
  fuels: all('SELECT * FROM fuels ORDER BY active DESC, sort'),
  tanks: all('SELECT t.*, f.name AS fuel_name, f.unit FROM tanks t JOIN fuels f ON f.id = t.fuel_id ORDER BY t.active DESC, t.name'),
  nozzles: all(
    `SELECT n.*, t.name AS tank_name, f.name AS fuel_name, f.unit,
            EXISTS (SELECT 1 FROM shift_nozzles sn WHERE sn.nozzle_id = n.id AND sn.closing IS NULL) AS in_use
       FROM nozzles n JOIN tanks t ON t.id = n.tank_id JOIN fuels f ON f.id = t.fuel_id ORDER BY n.active DESC, n.name`).map((n) => ({ ...n, inUse: Boolean(n.inUse) })),
}));

router.post('/fuels', owner, (req, res) => {
  const f = parse(z.object({ name: required('Fuel name', 40), unit: z.enum(['L', 'kg']), price: paise.min(1, 'Enter a price.'), commission: paise.default(0), color }), req.body);
  const fuelId = uniqueName('A fuel', () => tx(() => {
    const newId = addFuel(f, req.user.id);
    audit(req.user, 'fuel.add', { name: f.name, price: f.price });
    return newId;
  }));
  toEveryone({ type: 'shop' });
  res.status(201).json({ id: fuelId });
});

router.put('/fuels/:id', owner, (req, res) => {
  const f = parse(z.object({ name: required('Fuel name', 40), commission: paise, color, active: z.boolean() }), req.body);
  const fuelId = parse(id, req.params.id);
  if (!f.active && openRowsForFuel(fuelId).length) throw conflict('Close the shifts selling this fuel first.');
  const { changes } = uniqueName('A fuel', () => run('UPDATE fuels SET name = ?, commission = ?, color = ?, active = ? WHERE id = ?', f.name, f.commission, f.color, f.active ? 1 : 0, fuelId));
  if (!changes) throw notFound('Fuel');
  audit(req.user, 'fuel.edit', f);
  toEveryone({ type: 'shop' });
  res.json({ ok: true });
});

router.get('/fuels/:id/price', manager, (req, res) => {
  const fuelId = parse(id, req.params.id);
  res.json({
    openNozzles: openRowsForFuel(fuelId).map((r) => ({ nozzleId: r.nozzleId, nozzleName: r.nozzleName, userName: r.userName, opening: r.opening, unit: r.unit })),
    history: all('SELECT h.*, u.name AS user_name FROM price_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.fuel_id = ? ORDER BY h.id DESC LIMIT 60', fuelId),
  });
});

router.post('/fuels/:id/price', manager, (req, res) => {
  changePrice(req.user, parse(id, req.params.id), parse(z.object({
    price: paise.min(1, 'Enter a price.').max(100_000, 'That price looks wrong. Enter rupees per litre.'),
    readings: z.array(z.object({ nozzleId: id, reading: milli })).default([]),
  }), req.body));
  toEveryone({ type: 'shop' });
  res.json({ ok: true });
});

/* Tanks and nozzles */

const tankSchema = z.object({ name: required('Tank name', 40), capacity: milli.min(1, 'Enter the capacity.'), deadStock: milli, lowLevel: milli, active: z.boolean().default(true) })
  .refine((t) => t.deadStock < t.capacity && t.lowLevel <= t.capacity, 'Dead stock and low level must be below the capacity.');

router.post('/tanks', owner, (req, res) => {
  const t = parse(tankSchema, req.body);
  const extra = parse(z.object({ fuelId: id, stock: milli.default(0) }), req.body);
  if (!one('SELECT id FROM fuels WHERE id = ? AND active = 1', extra.fuelId)) throw badRequest('Choose a fuel.');
  const tankId = uniqueName('A tank', () => tx(() => {
    const newId = addTank({ ...t, ...extra });
    audit(req.user, 'tank.add', { name: t.name, stock: extra.stock });
    return newId;
  }));
  res.status(201).json({ id: tankId });
});

router.put('/tanks/:id', owner, (req, res) => {
  const t = parse(tankSchema, req.body);
  const tankId = parse(id, req.params.id);
  if (!t.active && value('SELECT 1 FROM shift_nozzles WHERE tank_id = ? AND closing IS NULL', tankId)) throw conflict('Close the shifts using this tank first.');
  const { changes } = uniqueName('A tank', () => run(
    'UPDATE tanks SET name = ?, capacity = ?, dead_stock = ?, low_level = ?, active = ? WHERE id = ?', t.name, t.capacity, t.deadStock, t.lowLevel, t.active ? 1 : 0, tankId));
  if (!changes) throw notFound('Tank');
  audit(req.user, 'tank.edit', t);
  res.json({ ok: true });
});

const nozzleSchema = z.object({ name: required('Nozzle name', 40), tankId: id, meter: milli, active: z.boolean().default(true) });

router.post('/nozzles', owner, (req, res) => {
  const n = parse(nozzleSchema, req.body);
  if (!one('SELECT id FROM tanks WHERE id = ? AND active = 1', n.tankId)) throw badRequest('Choose a tank.');
  const { lastInsertRowid } = uniqueName('A nozzle', () => run('INSERT INTO nozzles (name, tank_id, meter) VALUES (?,?,?)', n.name, n.tankId, n.meter));
  audit(req.user, 'nozzle.add', n);
  res.status(201).json({ id: Number(lastInsertRowid) });
});

// Managers may edit nozzles too: correcting a meter is routine after servicing.
router.put('/nozzles/:id', manager, (req, res) => {
  const n = parse(nozzleSchema, req.body);
  const nozzle = one('SELECT * FROM nozzles WHERE id = ?', parse(id, req.params.id));
  if (!nozzle) throw notFound('Nozzle');
  if (!one('SELECT id FROM tanks WHERE id = ?', n.tankId)) throw badRequest('Choose a tank.');
  if (value('SELECT 1 FROM shift_nozzles WHERE nozzle_id = ? AND closing IS NULL', nozzle.id)) throw conflict('This nozzle is in an open shift. Close the shift first.');
  uniqueName('A nozzle', () => run('UPDATE nozzles SET name = ?, tank_id = ?, meter = ?, active = ? WHERE id = ?', n.name, n.tankId, n.meter, n.active ? 1 : 0, nozzle.id));
  audit(req.user, 'nozzle.edit', { ...n, previousMeter: nozzle.meter });
  res.json({ ok: true });
});

/* Settings */

router.get('/settings', owner, (_req, res) => res.json({ bunk: getSetting('bunk'), preorder: getSetting('preorder') }));

for (const [key, schema] of Object.entries({ bunk: bunkSchema, preorder: preorderSchema })) {
  router.put(`/settings/${key}`, owner, (req, res) => {
    const next = parse(schema, req.body);
    saveSetting(key, next);
    audit(req.user, `settings.${key}`, next);
    toEveryone({ type: 'shop' });
    res.json({ ok: true });
  });
}

/* Server */

router.get('/system', owner, (_req, res) => {
  const { bavail, bsize } = fs.statfsSync(config.dataDir);
  res.json({
    uptimeSeconds: Math.round(process.uptime()), nodeVersion: process.version, timezone: config.timezone, liveConnections: clientCount(),
    databaseBytes: config.dbPath === ':memory:' ? 0 : fs.statSync(config.dbPath).size, freeBytes: bavail * bsize,
    backupKeep: config.backupKeep, webhookConfigured: Boolean(config.notifyWebhookUrl), backups: listBackups(),
  });
});

router.post('/system/backups', owner, async (req, res) => {
  const name = await createBackup();
  audit(req.user, 'backup.create', { name });
  res.status(201).json({ name });
});

router.get('/system/backups/:name', owner, (req, res) => {
  const file = backupPath(req.params.name);
  if (!file) throw notFound('Backup');
  audit(req.user, 'backup.download', { name: req.params.name });
  res.download(file, { dotfiles: 'allow' });
});

router.get('/system/audit', owner, (req, res) => {
  const { before } = parse(z.object({ before: id.optional() }), req.query);
  res.json(all('SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE a.id < ? ORDER BY a.id DESC LIMIT 100', before ?? Number.MAX_SAFE_INTEGER));
});
