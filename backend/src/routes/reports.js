import { Router } from 'express';
import { all } from '../db.js';
import { badRequest, notFound } from '../lib/errors.js';
import { requireRole } from '../lib/auth.js';
import { addDays, dateKey } from '../lib/time.js';
import { dateString, id, parse, z } from '../lib/validate.js';
import { rupees, sendCsv, units } from '../lib/csv.js';
import { attendantSummary, cashBook, dashboard, dayReport, gstSummary, orderStats, shiftList, stockRegister, summary } from '../services/reports.js';

export const router = Router();
router.use(requireRole('manager'));

function range(req) {
  const q = parse(z.object({
    from: dateString.default(() => addDays(dateKey(), -29)), to: dateString.default(dateKey), format: z.enum(['json', 'csv']).default('json'),
  }), req.query);
  if (q.from > q.to) throw badRequest('The start date is after the end date.');
  if (addDays(q.from, 400) < q.to) throw badRequest('Choose a range of 400 days or less.');
  return { ...q, csv: q.format === 'csv' };
}
const fileName = (name, q) => `${name}-${q.from}-to-${q.to}.csv`;

router.get('/dashboard', (_req, res) => res.json(dashboard()));
router.get('/day', (req, res) => res.json(dayReport(parse(dateString, req.query.date ?? dateKey()))));

router.get('/summary', (req, res) => {
  const q = range(req);
  const data = summary(q.from, q.to);
  if (!q.csv) return res.json(data);
  const fuels = all('SELECT * FROM fuels ORDER BY sort');
  sendCsv(res, fileName('sales', q), [
    ['Date', (d) => d.date],
    ...fuels.flatMap((f) => [
      [`${f.name} (${f.unit})`, (d) => units(d.fuels[f.id]?.qty ?? 0)],
      [`${f.name} (Rs)`, (d) => rupees(d.fuels[f.id]?.value ?? 0)],
    ]),
    ['Products (Rs)', (d) => rupees(d.productValue)], ['Total sales (Rs)', (d) => rupees(d.sales)],
    ['Cash (Rs)', (d) => rupees(d.cash)], ['UPI (Rs)', (d) => rupees(d.upi)], ['Card (Rs)', (d) => rupees(d.card)], ['Credit (Rs)', (d) => rupees(d.credit)],
    ['Khata received in shifts (Rs)', (d) => rupees(d.receipts)], ['Expenses (Rs)', (d) => rupees(d.expenses)],
    ['Cash short or over (Rs)', (d) => rupees(d.difference)], ['Estimated profit (Rs)', (d) => rupees(d.profit)],
  ], data.days);
});

router.get('/stock', (req, res) => {
  const q = range(req);
  const report = stockRegister(parse(id, req.query.tankId), q.from, q.to);
  if (!report) throw notFound('Tank');
  if (!q.csv) return res.json(report);
  sendCsv(res, fileName(`stock-register-tank-${report.tank.id}`, q), [
    ['Date', (d) => d.date], ['Tank', (d) => d.tankName], ['Unit', (d) => d.unit], ['Opening', (d) => units(d.opening)], ['Received', (d) => units(d.received)],
    ['Sold', (d) => units(d.sold)], ['Dip correction', (d) => units(d.corrected)], ['Closing', (d) => units(d.closing)], ['Dip', (d) => units(d.dip)],
    ['Variation', (d) => units(d.variance)], ['Variation % of sales', (d) => d.variancePercent],
  ], report.days);
});

router.get('/shifts', (req, res) => {
  const q = range(req);
  const shifts = shiftList(q);
  if (!q.csv) return res.json({ shifts, attendants: attendantSummary(q.from, q.to) });
  sendCsv(res, fileName('shifts', q), [
    ['Shift', (s) => s.id], ['Date', (s) => s.businessDate], ['Attendant', (s) => s.userName], ['Nozzles', (s) => s.nozzleNames], ['Status', (s) => s.status],
    ['Fuel (Rs)', (s) => rupees(s.fuelValue)], ['Products (Rs)', (s) => rupees(s.productValue)], ['Credit (Rs)', (s) => rupees(s.creditValue)],
    ['UPI (Rs)', (s) => rupees(s.upiTotal)], ['Card (Rs)', (s) => rupees(s.cardTotal)], ['Expenses (Rs)', (s) => rupees(s.expenseValue)],
    ['Expected cash (Rs)', (s) => rupees(s.expectedCash)], ['Counted (Rs)', (s) => rupees(s.cashCounted)], ['Short or over (Rs)', (s) => rupees(s.difference)],
  ], shifts);
});

router.get('/cashbook', (req, res) => {
  const q = range(req);
  const book = cashBook(q.from, q.to);
  if (!q.csv) return res.json(book);
  sendCsv(res, fileName('cash-book', q), [
    ['Date', (e) => e.date], ['Entry', (e) => e.label], ['Note', (e) => e.note], ['In (Rs)', (e) => (e.amount > 0 ? rupees(e.amount) : '')],
    ['Out (Rs)', (e) => (e.amount < 0 ? rupees(-e.amount) : '')], ['Balance (Rs)', (e) => rupees(e.balance)],
  ], book.entries);
});

router.get('/gst', (req, res) => {
  const q = range(req);
  const rows = gstSummary(q.from, q.to);
  if (!q.csv) return res.json(rows);
  sendCsv(res, fileName('gst', q), [
    ['HSN', (r) => r.hsn], ['GST %', (r) => r.gstRate], ['Taxable (Rs)', (r) => rupees(r.taxable)], ['CGST (Rs)', (r) => rupees(r.cgst)],
    ['SGST (Rs)', (r) => rupees(r.sgst)], ['Total (Rs)', (r) => rupees(r.amount)],
  ], rows);
});

router.get('/orders', (req, res) => {
  const q = range(req);
  res.json({
    stats: orderStats(q.from, q.to),
    reviews: all(
      `SELECT o.id, o.rating, o.review, o.reviewed_at, o.review_hidden, u.name AS customer_name FROM orders o JOIN users u ON u.id = o.user_id
        WHERE o.rating IS NOT NULL ORDER BY o.reviewed_at DESC LIMIT 50`),
  });
});
