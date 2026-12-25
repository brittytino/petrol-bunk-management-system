import { Router } from 'express';
import { all, one, run } from '../db.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { requireCustomer, requireUser } from '../lib/auth.js';
import { now } from '../lib/time.js';
import { dateString, id, milli, optionalText, paise, parse, payMode, regNo, z } from '../lib/validate.js';
import { cancelOrder, createOrder, getOrder, listCustomerOrders, listSlots, markArrived, rateOrder } from '../services/orders.js';
import { getSale } from '../services/sales.js';

export const router = Router();
router.use(requireUser, requireCustomer);

const vehicleSchema = z.object({
  regNo,
  type: z.enum(['car', 'bike', 'auto', 'van', 'truck', 'bus', 'tractor', 'other']),
  label: optionalText(60),
  fuelId: id,
  tankCapacity: milli.min(1).max(2_000_000).nullish(),
});

const myVehicles = (user) => all('SELECT * FROM vehicles WHERE user_id = ? AND active = 1 ORDER BY id', user.id);

function saveVehicle(write) {
  try {
    return write();
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') throw conflict('You have already added this vehicle.');
    throw err;
  }
}

function checkFuel(fuelId) {
  if (!one('SELECT id FROM fuels WHERE id = ? AND active = 1', fuelId)) throw badRequest('Choose a fuel.');
}

router.get('/vehicles', (req, res) => res.json(myVehicles(req.user)));

router.post('/vehicles', (req, res) => {
  const v = parse(vehicleSchema, req.body);
  checkFuel(v.fuelId);
  if (myVehicles(req.user).length >= 20) throw conflict('You can save up to 20 vehicles.');
  const { lastInsertRowid } = saveVehicle(() => run(
    'INSERT INTO vehicles (user_id, reg_no, type, label, fuel_id, tank_capacity, created_at) VALUES (?,?,?,?,?,?,?)',
    req.user.id, v.regNo, v.type, v.label, v.fuelId, v.tankCapacity ?? null, now()));
  res.status(201).json({ id: Number(lastInsertRowid) });
});

router.put('/vehicles/:id', (req, res) => {
  const v = parse(vehicleSchema, req.body);
  checkFuel(v.fuelId);
  const { changes } = saveVehicle(() => run(
    'UPDATE vehicles SET reg_no = ?, type = ?, label = ?, fuel_id = ?, tank_capacity = ? WHERE id = ? AND user_id = ? AND active = 1',
    v.regNo, v.type, v.label, v.fuelId, v.tankCapacity ?? null, parse(id, req.params.id), req.user.id));
  if (!changes) throw notFound('Vehicle');
  res.json({ ok: true });
});

router.delete('/vehicles/:id', (req, res) => {
  const { changes } = run('UPDATE vehicles SET active = 0 WHERE id = ? AND user_id = ?', parse(id, req.params.id), req.user.id);
  if (!changes) throw notFound('Vehicle');
  res.json({ ok: true });
});

router.get('/slots', (req, res) => res.json(listSlots(parse(dateString, req.query.date))));

router.get('/orders', (req, res) => {
  const { before } = parse(z.object({ before: id.optional() }), req.query);
  res.json(listCustomerOrders(req.user, { limit: 20, before }));
});

const orderSchema = z.object({
  vehicleId: id,
  fuelId: id,
  qty: milli.min(1).optional(),
  amount: paise.min(1).optional(),
  slotStart: z.iso.datetime('Choose a pickup time.'),
  payMode,
  notes: optionalText(200),
}).refine((v) => (v.qty === undefined) !== (v.amount === undefined), 'Enter either a quantity or an amount.');

router.post('/orders', (req, res) => {
  const orderId = createOrder(req.user, parse(orderSchema, req.body));
  res.status(201).json(getOrder(req.user, orderId));
});

router.get('/orders/:id', (req, res) => res.json(getOrder(req.user, parse(id, req.params.id))));

router.get('/orders/:id/bill', (req, res) => {
  const { saleId } = getOrder(req.user, parse(id, req.params.id));
  if (!saleId) throw notFound('Bill');
  res.json(getSale(saleId));
});

router.post('/orders/:id/cancel', (req, res) => {
  cancelOrder(req.user, parse(id, req.params.id));
  res.json({ ok: true });
});

router.post('/orders/:id/arrive', (req, res) => {
  markArrived(req.user, parse(id, req.params.id));
  res.json({ ok: true });
});

router.post('/orders/:id/rating', (req, res) => {
  const input = parse(z.object({ rating: z.number().int().min(1).max(5), review: optionalText(500) }), req.body);
  rateOrder(req.user, parse(id, req.params.id), input);
  res.json({ ok: true });
});

router.get('/khata', (req, res) => {
  if (!req.user.creditAccountId) return res.json(null);
  const account = one('SELECT id, name, credit_limit, balance, active FROM credit_accounts WHERE id = ?', req.user.creditAccountId);
  account.entries = all(
    'SELECT id, kind, amount, balance_after, pay_mode, note, business_date, created_at FROM ledger_entries WHERE credit_account_id = ? ORDER BY id DESC LIMIT 100', account.id);
  res.json(account);
});
