import { Router } from 'express';
import { all, one } from '../db.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { isAtLeast, requireRole } from '../lib/auth.js';
import { toStaff } from '../lib/events.js';
import { addDays, dateKey } from '../lib/time.js';
import { dateString, id, milli, optionalRegNo, optionalText, paise, parse, payMode, required, z } from '../lib/validate.js';
import { acceptOrder, cancelBill, completeOrder, getOrder, listOrders, listQueue, rejectOrder, setReviewHidden } from '../services/orders.js';
import { createSale, getSale } from '../services/sales.js';
import { closeShift, getShift, openShift, previewClose } from '../services/shifts.js';
import { shiftList } from '../services/reports.js';

// Everything done at the pump: the order queue, bills and shifts.
export const router = Router();
router.use(requireRole('attendant'));
const manager = requireRole('manager');

/* Orders */

router.get('/orders/queue', (req, res) => res.json(listQueue(req.user)));

router.get('/orders', (req, res) => {
  const q = parse(z.object({
    from: dateString.default(() => addDays(dateKey(), -7)),
    to: dateString.default(() => addDays(dateKey(), 14)),
    status: z.enum(['pending', 'accepted', 'arrived', 'completed', 'rejected', 'cancelled', 'expired']).optional(),
    search: z.string().trim().max(60).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  }), req.query);
  res.json(listOrders(req.user, q));
});

router.get('/orders/by-code/:code', (req, res) => {
  const row = one("SELECT id FROM orders WHERE pickup_code = ? AND status IN ('pending','accepted','arrived')", String(req.params.code));
  if (!row) throw badRequest('No open order has that code.');
  res.json(getOrder(req.user, row.id));
});

router.get('/orders/:id', (req, res) => res.json(getOrder(req.user, parse(id, req.params.id))));

router.post('/orders/:id/accept', (req, res) => {
  acceptOrder(req.user, parse(id, req.params.id));
  res.json({ ok: true });
});

router.post('/orders/:id/reject', (req, res) => {
  const { reason } = parse(z.object({ reason: required('A reason', 200) }), req.body);
  rejectOrder(req.user, parse(id, req.params.id), reason);
  res.json({ ok: true });
});

router.post('/orders/:id/complete', (req, res) => {
  const input = parse(z.object({
    code: z.string().trim(),
    nozzleId: id,
    shiftId: id.optional(),
    qty: milli.min(1).optional(),
    amount: paise.min(1).optional(),
    payMode,
    reference: optionalText(60),
  }).refine((v) => (v.qty === undefined) !== (v.amount === undefined), 'Enter either a quantity or an amount.'), req.body);
  const saleId = completeOrder(req.user, parse(id, req.params.id), input);
  res.json({ saleId });
});

router.post('/orders/:id/review', manager, (req, res) => {
  setReviewHidden(req.user, parse(id, req.params.id), parse(z.object({ hidden: z.boolean() }), req.body).hidden);
  res.json({ ok: true });
});

/* Bills */

const saleSchema = z.object({
  shiftId: id.optional(),
  items: z.array(z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('fuel'), nozzleId: id, qty: milli.min(1).optional(), amount: paise.min(1).optional() })
      .refine((v) => (v.qty === undefined) !== (v.amount === undefined), 'Enter either a quantity or an amount.'),
    z.object({ kind: z.literal('product'), productId: id, qty: z.number().int().min(1).max(10_000) }),
  ])).min(1, 'Add something to the bill.').max(30),
  payMode,
  creditAccountId: id.nullish(),
  vehicleReg: optionalRegNo,
  customerName: optionalText(80),
  customerPhone: optionalText(20),
  reference: optionalText(60),
});

router.get('/sales', (req, res) => {
  const q = parse(z.object({
    from: dateString.optional(), to: dateString.optional(), shiftId: id.optional(), search: z.string().trim().max(60).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(50), offset: z.coerce.number().int().min(0).default(0),
  }), req.query);
  const where = ['1 = 1'];
  const params = [];
  if (!isAtLeast(req.user, 'manager')) { where.push('h.user_id = ?'); params.push(req.user.id); }
  if (q.shiftId) { where.push('s.shift_id = ?'); params.push(q.shiftId); }
  if (q.from) { where.push('s.business_date >= ?'); params.push(q.from); }
  if (q.to) { where.push('s.business_date <= ?'); params.push(q.to); }
  if (q.search) {
    where.push('(s.bill_no LIKE ? OR s.vehicle_reg LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ?)');
    params.push(`%${q.search}%`, `%${q.search.replace(/\s/g, '')}%`, `%${q.search}%`, `%${q.search}%`);
  }
  const from = `FROM sales s JOIN shifts h ON h.id = s.shift_id JOIN users u ON u.id = s.user_id
                LEFT JOIN credit_accounts a ON a.id = s.credit_account_id WHERE ${where.join(' AND ')}`;
  res.json({
    ...one(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN s.voided_at IS NULL THEN s.total END), 0) AS amount ${from}`, ...params),
    rows: all(
      `SELECT s.*, u.name AS user_name, a.name AS credit_account_name, h.status AS shift_status,
              (SELECT GROUP_CONCAT(name || ' ' || CASE kind WHEN 'fuel' THEN ROUND(qty / 1000.0, 2) || ' ' || unit ELSE 'x' || qty END, ', ')
                 FROM sale_items i WHERE i.sale_id = s.id) AS summary ${from} ORDER BY s.id DESC LIMIT ? OFFSET ?`, ...params, q.limit, q.offset),
  });
});

router.post('/sales', (req, res) => {
  const saleId = createSale(req.user, parse(saleSchema, req.body));
  toStaff({ type: 'sales' });
  res.status(201).json(getSale(saleId));
});

router.get('/sales/:id', (req, res) => res.json(getSale(parse(id, req.params.id))));

router.post('/sales/:id/void', manager, (req, res) => {
  const { reason } = parse(z.object({ reason: required('A reason', 200) }), req.body);
  cancelBill(req.user, parse(id, req.params.id), reason);
  toStaff({ type: 'sales' });
  res.json({ ok: true });
});

/* What the billing screen needs */

router.get('/counter', (req, res) => {
  const own = one("SELECT id FROM shifts WHERE user_id = ? AND status = 'open'", req.user.id);
  res.json({
    shift: own ? getShift(own.id) : null,
    products: all('SELECT id, name, unit, price, stock FROM products WHERE active = 1 ORDER BY name'),
    creditAccounts: all('SELECT id, name, phone, vehicles, credit_limit - balance AS available FROM credit_accounts WHERE active = 1 ORDER BY name'),
  });
});

router.get('/nozzles/free', (_req, res) => res.json(all(
  `SELECT n.id, n.name, n.meter, f.name AS fuel_name, f.unit, f.color,
          (SELECT u.name FROM shift_nozzles sn JOIN shifts s ON s.id = sn.shift_id JOIN users u ON u.id = s.user_id
            WHERE sn.nozzle_id = n.id AND sn.closing IS NULL) AS held_by
     FROM nozzles n JOIN tanks t ON t.id = n.tank_id JOIN fuels f ON f.id = t.fuel_id
    WHERE n.active = 1 AND t.active = 1 AND f.active = 1 ORDER BY n.name`)));

/* Shifts */

const shiftFor = (req) => {
  const shift = getShift(parse(id, req.params.id));
  if (shift.userId !== req.user.id && !isAtLeast(req.user, 'manager')) throw forbidden('This is not your shift.');
  return shift;
};

router.get('/shifts', (req, res) => {
  const q = parse(z.object({ from: dateString.default(() => addDays(dateKey(), -30)), to: dateString.default(dateKey), userId: id.optional() }), req.query);
  res.json(shiftList({ ...q, userId: isAtLeast(req.user, 'manager') ? q.userId : req.user.id }));
});

router.get('/shifts/open', manager, (_req, res) => res.json(
  all("SELECT s.id, s.user_id, u.name AS user_name, s.opened_at FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.status = 'open' ORDER BY s.id")
    .map((s) => getShift(s.id))));

router.get('/shifts/:id', (req, res) => {
  const shift = shiftFor(req);
  res.json({
    ...shift,
    expenses: all("SELECT * FROM cash_entries WHERE shift_id = ? AND kind = 'expense' ORDER BY id", shift.id),
    payments: all(
      `SELECT l.id, -l.amount AS amount, l.pay_mode, l.created_at, a.name AS account_name FROM ledger_entries l
         JOIN credit_accounts a ON a.id = l.credit_account_id WHERE l.shift_id = ? AND l.kind = 'payment' ORDER BY l.id`, shift.id),
  });
});

router.post('/shifts', (req, res) => {
  const shiftId = openShift(req.user, parse(z.object({
    userId: id.optional(),
    nozzleIds: z.array(id).max(50),
    openingCash: paise,
  }), req.body));
  toStaff({ type: 'shifts' });
  res.status(201).json(getShift(shiftId));
});

const closeSchema = z.object({
  readings: z.array(z.object({ nozzleId: id, closing: milli, testQty: milli.default(0) })).max(50),
  upiTotal: paise.optional(),
  cardTotal: paise.optional(),
  cashCounted: paise,
  denominations: z.record(z.string().regex(/^\d+$/), z.number().int().min(0)).nullish(),
  note: optionalText(500),
  expectedCash: z.number().int().optional(),
});

router.post('/shifts/:id/preview', (req, res) => {
  const { rows, ...figures } = previewClose(req.user, parse(id, req.params.id), parse(closeSchema, req.body));
  res.json({ ...figures, nozzles: rows.map((r) => ({ id: r.id, nozzleName: r.nozzleName, fuelName: r.fuelName, unit: r.unit, qty: r.qty, rate: r.rate, value: r.value })) });
});

router.post('/shifts/:id/close', (req, res) => {
  closeShift(req.user, parse(id, req.params.id), parse(closeSchema, req.body));
  toStaff({ type: 'shifts' });
  res.json(getShift(parse(id, req.params.id)));
});

