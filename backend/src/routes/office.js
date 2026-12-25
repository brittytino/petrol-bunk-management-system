import { Router } from 'express';
import { all, one, run, tx } from '../db.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { requireRole } from '../lib/auth.js';
import { toStaff } from '../lib/events.js';
import { addDays, dateKey, now } from '../lib/time.js';
import { dateString, id, milli, optionalRegNo, optionalText, paise, parse, required, z } from '../lib/validate.js';
import { adjustAccount, postLedger, receivePayment, resolveShift } from '../services/credit.js';
import { moveProduct, recordDelivery, recordDip, tankLevels } from '../services/stock.js';
import { rupees, sendCsv } from '../lib/csv.js';

// Stock, products, credit accounts and cash.
export const router = Router();
const attendant = requireRole('attendant');
const manager = requireRole('manager');

const uniqueName = (what, write) => {
  try {
    return write();
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') throw conflict(`${what} with this name already exists.`);
    throw err;
  }
};

/* Fuel stock */

router.get('/stock/tanks', attendant, (_req, res) => res.json(tankLevels()));

router.get('/stock/deliveries', manager, (_req, res) => res.json(all(
  `SELECT d.*, t.name AS tank_name, f.name AS fuel_name, f.unit, u.name AS user_name FROM deliveries d
     JOIN tanks t ON t.id = d.tank_id JOIN fuels f ON f.id = d.fuel_id JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 100`)));

router.post('/stock/deliveries', manager, (req, res) => {
  const result = recordDelivery(req.user, parse(z.object({
    tankId: id, date: dateString.optional(), qty: milli.min(1, 'Enter the quantity received.'), invoiceQty: milli.nullish(),
    invoiceNo: optionalText(60), amount: paise.nullish(), supplier: optionalText(100), tankerNo: optionalRegNo,
    density: z.number().min(0).max(2000).nullish(), temperature: z.number().min(-20).max(80).nullish(), note: optionalText(300),
  }), req.body));
  toStaff({ type: 'stock' });
  res.status(201).json(result);
});

router.get('/stock/dips', manager, (_req, res) => res.json(all(
  `SELECT d.*, t.name AS tank_name, f.unit, u.name AS user_name FROM dips d JOIN tanks t ON t.id = d.tank_id
     JOIN fuels f ON f.id = t.fuel_id JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 100`)));

router.post('/stock/dips', manager, (req, res) => {
  const result = recordDip(req.user, parse(z.object({
    tankId: id, measured: milli, waterMm: z.number().int().min(0).max(5000).nullish(), adjust: z.boolean(), note: optionalText(300),
  }), req.body));
  toStaff({ type: 'stock' });
  res.status(201).json(result);
});

/* Products */

const productSchema = z.object({
  name: required('Product name', 100), unit: required('Unit', 20), hsn: optionalText(12),
  gstRate: z.number().int().min(0).max(40), price: paise.min(1, 'Enter a selling price.'), cost: paise,
  lowLevel: z.number().int().min(0).max(1e6), active: z.boolean().default(true),
});

router.get('/products', attendant, (_req, res) => res.json(all('SELECT * FROM products ORDER BY active DESC, name')));

router.post('/products', manager, (req, res) => {
  const p = parse(productSchema.extend({ stock: z.number().int().min(0).max(1e6).default(0) }), req.body);
  const productId = uniqueName('A product', () => tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO products (name, unit, hsn, gst_rate, price, cost, low_level, active) VALUES (?,?,?,?,?,?,?,?)',
      p.name, p.unit, p.hsn, p.gstRate, p.price, p.cost, p.lowLevel, p.active ? 1 : 0);
    if (p.stock) moveProduct(Number(lastInsertRowid), 'opening', p.stock, { userId: req.user.id });
    audit(req.user, 'product.add', { name: p.name, price: p.price });
    return Number(lastInsertRowid);
  }));
  res.status(201).json({ id: productId });
});

router.put('/products/:id', manager, (req, res) => {
  const p = parse(productSchema, req.body);
  const { changes } = uniqueName('A product', () => run(
    'UPDATE products SET name = ?, unit = ?, hsn = ?, gst_rate = ?, price = ?, cost = ?, low_level = ?, active = ? WHERE id = ?',
    p.name, p.unit, p.hsn, p.gstRate, p.price, p.cost, p.lowLevel, p.active ? 1 : 0, parse(id, req.params.id)));
  if (!changes) throw notFound('Product');
  audit(req.user, 'product.edit', { name: p.name, price: p.price });
  res.json({ ok: true });
});

router.get('/products/:id/movements', manager, (req, res) => res.json(all(
  `SELECT m.*, u.name AS user_name, s.bill_no FROM product_movements m LEFT JOIN users u ON u.id = m.user_id
     LEFT JOIN sales s ON s.id = m.sale_id WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 100`, parse(id, req.params.id))));

router.post('/products/:id/stock', manager, (req, res) => {
  const input = parse(z.object({
    kind: z.enum(['purchase', 'adjust']), qty: z.number().int().min(-1e6).max(1e6).refine((v) => v !== 0, 'Enter a quantity.'), note: optionalText(200),
  }).refine((v) => v.kind === 'adjust' || v.qty > 0, 'A purchase must add stock.')
    .refine((v) => v.kind === 'purchase' || v.note, 'Say why the stock is being corrected.'), req.body);
  tx(() => {
    const product = one('SELECT * FROM products WHERE id = ?', parse(id, req.params.id));
    if (!product) throw notFound('Product');
    if (product.stock + input.qty < 0) throw badRequest(`Only ${product.stock} in stock.`);
    moveProduct(product.id, input.kind, input.qty, { note: input.note, userId: req.user.id });
    audit(req.user, `product.${input.kind}`, { name: product.name, qty: input.qty, note: input.note });
  });
  res.json({ ok: true });
});

/* Credit accounts (khata) */

const accountSchema = z.object({
  name: required('Account name', 120), contactName: optionalText(80), phone: optionalText(20), gstin: optionalText(20), address: optionalText(300),
  vehicles: z.array(z.string().transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '')).refine((v) => /^[A-Z0-9]{4,12}$/.test(v), 'Enter valid vehicle numbers.')).max(200),
  creditLimit: paise, active: z.boolean().default(true),
});

router.get('/credit', manager, (_req, res) => res.json(all(
  `SELECT a.*, (SELECT MAX(business_date) FROM ledger_entries l WHERE l.credit_account_id = a.id AND l.kind = 'payment') AS last_payment
     FROM credit_accounts a ORDER BY a.active DESC, a.balance DESC, a.name`)));

router.post('/credit', manager, (req, res) => {
  const a = parse(accountSchema.extend({ openingBalance: z.number().int().min(-1e12).max(1e12).default(0) }), req.body);
  const accountId = tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO credit_accounts (name, contact_name, phone, gstin, address, vehicles, credit_limit, active, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      a.name, a.contactName, a.phone, a.gstin, a.address, JSON.stringify(a.vehicles), a.creditLimit, a.active ? 1 : 0, now());
    if (a.openingBalance) postLedger(Number(lastInsertRowid), 'opening', a.openingBalance, { userId: req.user.id, note: 'Opening balance' });
    audit(req.user, 'credit.add', { account: a.name, limit: a.creditLimit });
    return Number(lastInsertRowid);
  });
  res.status(201).json({ id: accountId });
});

router.put('/credit/:id', manager, (req, res) => {
  const a = parse(accountSchema, req.body);
  const { changes } = run(
    'UPDATE credit_accounts SET name = ?, contact_name = ?, phone = ?, gstin = ?, address = ?, vehicles = ?, credit_limit = ?, active = ? WHERE id = ?',
    a.name, a.contactName, a.phone, a.gstin, a.address, JSON.stringify(a.vehicles), a.creditLimit, a.active ? 1 : 0, parse(id, req.params.id));
  if (!changes) throw notFound('Credit account');
  audit(req.user, 'credit.edit', { account: a.name, limit: a.creditLimit });
  res.json({ ok: true });
});

router.get('/credit/:id', manager, (req, res) => {
  const account = one('SELECT * FROM credit_accounts WHERE id = ?', parse(id, req.params.id));
  if (!account) throw notFound('Credit account');
  const q = parse(z.object({ from: dateString.default(() => addDays(dateKey(), -60)), to: dateString.default(dateKey), format: z.enum(['json', 'csv']).default('json') }), req.query);
  const entries = all(
    `SELECT l.*, s.bill_no, s.vehicle_reg, u.name AS user_name FROM ledger_entries l LEFT JOIN sales s ON s.id = l.sale_id JOIN users u ON u.id = l.user_id
      WHERE l.credit_account_id = ? AND l.business_date BETWEEN ? AND ? ORDER BY l.id`, account.id, q.from, q.to);
  if (q.format === 'csv') {
    return sendCsv(res, `khata-${account.id}-${q.from}-to-${q.to}.csv`, [
      ['Date', (e) => e.businessDate], ['Entry', (e) => e.kind], ['Bill', (e) => e.billNo], ['Vehicle', (e) => e.vehicleReg], ['Details', (e) => e.note],
      ['Charged', (e) => (e.amount > 0 ? rupees(e.amount) : '')], ['Paid', (e) => (e.amount < 0 ? rupees(-e.amount) : '')], ['Balance', (e) => rupees(e.balanceAfter)],
    ], entries);
  }
  const { opening } = one('SELECT COALESCE(SUM(amount), 0) AS opening FROM ledger_entries WHERE credit_account_id = ? AND business_date < ?', account.id, q.from);
  res.json({ ...account, from: q.from, to: q.to, opening, entries, logins: all("SELECT id, name, phone FROM users WHERE credit_account_id = ? AND role = 'customer'", account.id) });
});

router.post('/credit/:id/payments', attendant, (req, res) => {
  const entry = receivePayment(req.user, parse(id, req.params.id), parse(z.object({
    amount: paise.min(1, 'Enter an amount.'), payMode: z.enum(['cash', 'upi', 'card', 'bank']), reference: optionalText(60), note: optionalText(200), shiftId: id.nullish(),
  }), req.body));
  toStaff({ type: 'sales' });
  res.status(201).json(entry);
});

router.post('/credit/:id/adjustments', manager, (req, res) => {
  const entry = adjustAccount(req.user, parse(id, req.params.id), parse(z.object({
    amount: z.number().int().min(-1e12).max(1e12).refine((v) => v !== 0, 'Enter an amount.'), note: required('A reason', 200),
  }), req.body));
  res.status(201).json(entry);
});

/* Expenses, bank deposits and other cash */

router.post('/cash', attendant, (req, res) => {
  const input = parse(z.object({
    kind: z.enum(['expense', 'deposit', 'cash_in']), category: required('A category', 60), amount: paise.min(1, 'Enter an amount.'),
    reference: optionalText(60), note: optionalText(300), date: dateString.optional(), shiftId: id.nullish(),
  }), req.body);
  if (req.user.role === 'attendant' && input.kind !== 'expense') throw badRequest('Only expenses can be paid from a shift.');
  const entryId = tx(() => {
    const shift = input.kind === 'expense' ? resolveShift(req.user, input.shiftId) : null;
    const date = shift?.businessDate ?? input.date ?? dateKey();
    if (date > dateKey()) throw badRequest('The date cannot be in the future.');
    const { lastInsertRowid } = run(
      'INSERT INTO cash_entries (kind, category, amount, shift_id, reference, note, business_date, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      input.kind, input.category, input.amount, shift?.id ?? null, input.reference, input.note, date, req.user.id, now());
    audit(req.user, `cash.${input.kind}`, { category: input.category, amount: input.amount, shiftId: shift?.id });
    return Number(lastInsertRowid);
  });
  toStaff({ type: 'sales' });
  res.status(201).json({ id: entryId });
});

router.get('/cash', manager, (req, res) => {
  const q = parse(z.object({ from: dateString, to: dateString }), req.query);
  res.json(all(
    `SELECT c.*, u.name AS user_name, h.status AS shift_status FROM cash_entries c JOIN users u ON u.id = c.user_id LEFT JOIN shifts h ON h.id = c.shift_id
      WHERE c.business_date BETWEEN ? AND ? ORDER BY c.id DESC`, q.from, q.to));
});

router.delete('/cash/:id', manager, (req, res) => {
  tx(() => {
    const entry = one('SELECT c.*, h.status AS shift_status FROM cash_entries c LEFT JOIN shifts h ON h.id = c.shift_id WHERE c.id = ?', parse(id, req.params.id));
    if (!entry) throw notFound('Entry');
    if (entry.shiftStatus === 'closed') throw conflict('This expense was settled in a closed shift and can no longer be removed.');
    run('DELETE FROM cash_entries WHERE id = ?', entry.id);
    audit(req.user, 'cash.delete', { kind: entry.kind, category: entry.category, amount: entry.amount, date: entry.businessDate });
  });
  res.json({ ok: true });
});
