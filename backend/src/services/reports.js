import { all, one, value } from '../db.js';
import { addDays, dateKey, listDays } from '../lib/time.js';
import { tankLevels } from './stock.js';

// Closed shifts report what the meters say. Open shifts can only report the
// bills entered so far, so their figures grow until the shift closes.

const fuelByDay = (from, to) => all(
  `SELECT date, fuel_id, SUM(qty) AS qty, SUM(value) AS value, SUM(commission) AS commission FROM (
     SELECT s.business_date AS date, sn.fuel_id, sn.qty, sn.value, ROUND(sn.qty * sn.commission / 1000.0) AS commission
       FROM shift_nozzles sn JOIN shifts s ON s.id = sn.shift_id
      WHERE s.status = 'closed' AND s.business_date BETWEEN ? AND ?
     UNION ALL
     SELECT s.business_date, i.fuel_id, i.qty, i.amount, ROUND(i.qty * f.commission / 1000.0)
       FROM sale_items i JOIN sales b ON b.id = i.sale_id JOIN shifts s ON s.id = b.shift_id JOIN fuels f ON f.id = i.fuel_id
      WHERE s.status = 'open' AND b.voided_at IS NULL AND i.kind = 'fuel' AND s.business_date BETWEEN ? AND ?)
   GROUP BY date, fuel_id`, from, to, from, to);

const productsByDay = (from, to) => all(
  `SELECT b.business_date AS date, SUM(i.amount) AS value, SUM(i.amount - i.cost * i.qty) AS margin
     FROM sale_items i JOIN sales b ON b.id = i.sale_id
    WHERE i.kind = 'product' AND b.voided_at IS NULL AND b.business_date BETWEEN ? AND ? GROUP BY 1`, from, to);

const closedTenders = (from, to) => all(
  `SELECT business_date AS date, SUM(upi_total) AS upi, SUM(card_total) AS card, SUM(credit_value) AS credit,
          SUM(receipts_value) AS receipts, SUM(difference) AS difference,
          SUM(fuel_value + product_value + receipts_value - credit_value - upi_total - card_total) AS cash
     FROM shifts WHERE status = 'closed' AND business_date BETWEEN ? AND ? GROUP BY 1`, from, to);

const openTenders = (from, to) => all(
  `SELECT date, pay_mode, SUM(total) AS total, SUM(receipt) AS receipts FROM (
     SELECT s.business_date AS date, b.pay_mode, b.total, 0 AS receipt FROM sales b JOIN shifts s ON s.id = b.shift_id
      WHERE s.status = 'open' AND b.voided_at IS NULL AND s.business_date BETWEEN ? AND ?
     UNION ALL
     SELECT s.business_date, l.pay_mode, -l.amount, -l.amount FROM ledger_entries l JOIN shifts s ON s.id = l.shift_id
      WHERE s.status = 'open' AND l.kind = 'payment' AND s.business_date BETWEEN ? AND ?)
   GROUP BY date, pay_mode`, from, to, from, to);

const blankDay = (date) => ({
  date, fuels: {}, fuelValue: 0, productValue: 0, sales: 0, cash: 0, upi: 0, card: 0, credit: 0, receipts: 0,
  expenses: 0, difference: 0, commission: 0, productMargin: 0, profit: 0,
});

export function summary(from, to) {
  const days = new Map(listDays(from, to).map((d) => [d, blankDay(d)]));
  for (const r of fuelByDay(from, to)) {
    const day = days.get(r.date);
    day.fuels[r.fuelId] = { qty: r.qty, value: r.value };
    day.fuelValue += r.value;
    day.commission += r.commission;
  }
  for (const r of productsByDay(from, to)) {
    const day = days.get(r.date);
    day.productValue = r.value;
    day.productMargin = r.margin;
  }
  for (const { date, ...r } of closedTenders(from, to)) {
    const day = days.get(date);
    for (const [key, amount] of Object.entries(r)) day[key] += amount;
  }
  for (const r of openTenders(from, to)) {
    const day = days.get(r.date);
    day[r.payMode] += r.total;
    day.receipts += r.receipts;
  }
  for (const r of all(
    "SELECT business_date AS date, SUM(amount) AS total FROM cash_entries WHERE kind = 'expense' AND business_date BETWEEN ? AND ? GROUP BY 1", from, to)) {
    days.get(r.date).expenses = r.total;
  }
  const total = blankDay(null);
  for (const day of days.values()) {
    day.sales = day.fuelValue + day.productValue;
    day.profit = day.commission + day.productMargin - day.expenses;
    for (const [key, amount] of Object.entries(day)) if (typeof amount === 'number') total[key] += amount;
    for (const [fuelId, f] of Object.entries(day.fuels)) {
      const sum = (total.fuels[fuelId] ??= { qty: 0, value: 0 });
      sum.qty += f.qty;
      sum.value += f.value;
    }
  }
  return { from, to, days: [...days.values()], total, openShifts: value("SELECT COUNT(*) FROM shifts WHERE status = 'open' AND business_date BETWEEN ? AND ?", from, to) };
}

export const shiftList = ({ from, to, userId }) => all(
  `SELECT s.*, u.name AS user_name,
          (SELECT REPLACE(GROUP_CONCAT(DISTINCT n.name), ',', ', ') FROM shift_nozzles sn JOIN nozzles n ON n.id = sn.nozzle_id WHERE sn.shift_id = s.id) AS nozzle_names
     FROM shifts s JOIN users u ON u.id = s.user_id
    WHERE s.business_date BETWEEN ? AND ? AND (? IS NULL OR s.user_id = ?) ORDER BY s.id DESC`, from, to, userId ?? null, userId ?? null);

export function dayReport(date) {
  return {
    summary: summary(date, date).days[0],
    shifts: shiftList({ from: date, to: date }).reverse(),
    nozzles: all(
      `SELECT sn.*, n.name AS nozzle_name, f.name AS fuel_name, f.unit, u.name AS user_name, s.status
         FROM shift_nozzles sn JOIN shifts s ON s.id = sn.shift_id JOIN users u ON u.id = s.user_id
         JOIN nozzles n ON n.id = sn.nozzle_id JOIN fuels f ON f.id = sn.fuel_id
        WHERE s.business_date = ? ORDER BY n.name, sn.id`, date),
    products: all(
      `SELECT i.product_id, i.name, i.unit, SUM(i.qty) AS qty, SUM(i.amount) AS amount FROM sale_items i JOIN sales b ON b.id = i.sale_id
        WHERE i.kind = 'product' AND b.voided_at IS NULL AND b.business_date = ? GROUP BY i.product_id, i.name, i.unit ORDER BY amount DESC`, date),
    credit: all(
      `SELECT l.kind, l.amount, l.pay_mode, l.note, a.name AS account_name, b.bill_no FROM ledger_entries l
         JOIN credit_accounts a ON a.id = l.credit_account_id LEFT JOIN sales b ON b.id = l.sale_id
        WHERE l.business_date = ? AND l.kind IN ('payment','sale') AND b.voided_at IS NULL ORDER BY l.id`, date),
    cash: all('SELECT * FROM cash_entries WHERE business_date = ? ORDER BY id', date),
    deliveries: all(
      `SELECT d.*, t.name AS tank_name, f.name AS fuel_name, f.unit FROM deliveries d JOIN tanks t ON t.id = d.tank_id
         JOIN fuels f ON f.id = d.fuel_id WHERE d.business_date = ? ORDER BY d.id`, date),
    tanks: all('SELECT id FROM tanks WHERE active = 1 ORDER BY name').map(({ id }) => stockRegister(id, date, date).days[0]),
  };
}

/** Daily stock register for one tank: opening, receipts, sales, book and dip. */
export function stockRegister(tankId, from, to) {
  const tank = one('SELECT t.*, f.name AS fuel_name, f.unit FROM tanks t JOIN fuels f ON f.id = t.fuel_id WHERE t.id = ?', tankId);
  if (!tank) return null;
  let balance = value('SELECT COALESCE(SUM(qty), 0) FROM tank_movements WHERE tank_id = ? AND business_date < ?', tankId, from);
  const moves = new Map();
  for (const r of all('SELECT business_date AS date, kind, SUM(qty) AS qty FROM tank_movements WHERE tank_id = ? AND business_date BETWEEN ? AND ? GROUP BY 1, 2', tankId, from, to)) {
    moves.set(`${r.date}:${r.kind}`, r.qty);
  }
  const dips = new Map(all('SELECT * FROM dips WHERE tank_id = ? AND business_date BETWEEN ? AND ? ORDER BY id', tankId, from, to).map((d) => [d.businessDate, d]));
  const days = listDays(from, to).map((date) => {
    const get = (kind) => moves.get(`${date}:${kind}`) ?? 0;
    const opening = balance + get('opening');
    const received = get('delivery');
    const sold = -get('sale');
    const corrected = get('dip');
    balance = opening + received - sold + corrected;
    const dip = dips.get(date);
    return {
      date, tankId, tankName: tank.name, fuelName: tank.fuelName, unit: tank.unit, opening, received, sold, corrected, closing: balance,
      dip: dip?.measured ?? null, variance: dip?.variance ?? null,
      variancePercent: dip && sold > 0 ? Number(((dip.variance / sold) * 100).toFixed(2)) : null,
    };
  });
  return { tank, days };
}

const CASH_EVENTS = `
  SELECT s.business_date AS date, s.opened_at AS at, 'float' AS kind, 'Float to ' || u.name AS label, NULL AS note, -s.opening_cash AS amount
    FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.opening_cash > 0
  UNION ALL
  SELECT s.business_date, s.closed_at, 'handover', 'Shift cash from ' || u.name, NULL, s.cash_counted
    FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.status = 'closed'
  UNION ALL
  SELECT l.business_date, l.created_at, 'receipt', 'Khata payment from ' || a.name, l.reference, -l.amount
    FROM ledger_entries l JOIN credit_accounts a ON a.id = l.credit_account_id
   WHERE l.kind = 'payment' AND l.pay_mode = 'cash' AND l.shift_id IS NULL
  UNION ALL
  SELECT business_date, created_at, kind, category, note, CASE kind WHEN 'cash_in' THEN amount ELSE -amount END
    FROM cash_entries WHERE shift_id IS NULL`;

/** Office cash: what came in from shifts and accounts, and what went out. */
export function cashBook(from, to) {
  const opening = value(`SELECT COALESCE(SUM(amount), 0) FROM (${CASH_EVENTS}) WHERE date < ?`, from);
  let balance = opening;
  const entries = all(`SELECT * FROM (${CASH_EVENTS}) WHERE date BETWEEN ? AND ? ORDER BY date, at`, from, to)
    .map((e) => ({ ...e, balance: (balance += e.amount) }));
  return { from, to, opening, entries, closing: balance };
}

/** Product sales by HSN and GST rate. Prices include tax. Petrol and diesel are outside GST. */
export const gstSummary = (from, to) => all(
  `SELECT COALESCE(i.hsn, '') AS hsn, i.gst_rate, SUM(i.amount) AS amount FROM sale_items i JOIN sales b ON b.id = i.sale_id
    WHERE i.kind = 'product' AND b.voided_at IS NULL AND b.business_date BETWEEN ? AND ? GROUP BY 1, 2 ORDER BY 2, 1`, from, to)
  .map((r) => {
    const taxable = Math.round((r.amount * 100) / (100 + r.gstRate));
    const cgst = Math.round((r.amount - taxable) / 2);
    return { ...r, taxable, cgst, sgst: r.amount - taxable - cgst };
  });

export const attendantSummary = (from, to) => all(
  `SELECT u.name AS user_name, COUNT(*) AS shifts, SUM(s.fuel_value) AS fuel_value, SUM(s.product_value) AS product_value,
          SUM(s.difference) AS difference, SUM(CASE WHEN s.difference < 0 THEN s.difference ELSE 0 END) AS short
     FROM shifts s JOIN users u ON u.id = s.user_id
    WHERE s.status = 'closed' AND s.business_date BETWEEN ? AND ? GROUP BY s.user_id ORDER BY fuel_value DESC`, from, to);

export const orderStats = (from, to) => all(
  `SELECT o.status, COUNT(*) AS count, ROUND(AVG(o.rating), 1) AS rating FROM orders o
    WHERE date(o.slot_start, 'localtime') BETWEEN ? AND ? GROUP BY o.status`, from, to);

export function dashboard() {
  const today = dateKey();
  const from = addDays(today, -13);
  const range = summary(from, today);
  const tanks = tankLevels().filter((t) => t.active);
  const alerts = [];
  for (const t of tanks) {
    if (t.level < 0) alerts.push({ level: 'critical', text: `${t.name} book stock is below zero. Record any missed delivery or take a dip reading.`, link: '/staff/stock' });
    else if (t.level <= t.lowLevel) alerts.push({ level: 'warning', text: `${t.name} is low on ${t.fuelName}.`, link: '/staff/stock' });
  }
  const lowProducts = value('SELECT COUNT(*) FROM products WHERE active = 1 AND stock <= low_level');
  if (lowProducts) alerts.push({ level: 'warning', text: `${lowProducts} ${lowProducts === 1 ? 'product is' : 'products are'} at or below the reorder level.`, link: '/staff/products' });
  const openShifts = all(
    `SELECT s.id, s.opened_at, s.business_date, u.name AS user_name,
            (SELECT REPLACE(GROUP_CONCAT(DISTINCT n.name), ',', ', ') FROM shift_nozzles sn JOIN nozzles n ON n.id = sn.nozzle_id WHERE sn.shift_id = s.id) AS nozzle_names,
            (SELECT COALESCE(SUM(total), 0) FROM sales b WHERE b.shift_id = s.id AND b.voided_at IS NULL) AS billed
       FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.status = 'open' ORDER BY s.opened_at`);
  for (const s of openShifts) {
    if (Date.now() - Date.parse(s.openedAt) > 16 * 3_600_000) {
      alerts.push({ level: 'warning', text: `${s.userName}'s shift has been open for more than 16 hours.`, link: `/staff/shifts/${s.id}` });
    }
  }
  return {
    date: today, today: range.days.at(-1), yesterday: range.days.at(-2), trend: range.days, tanks, openShifts, alerts,
    queue: one(`SELECT COALESCE(SUM(status = 'pending'), 0) AS pending, COALESCE(SUM(status = 'accepted'), 0) AS accepted,
                       COALESCE(SUM(status = 'arrived'), 0) AS arrived FROM orders WHERE status IN ('pending','accepted','arrived')`),
    creditOutstanding: value('SELECT COALESCE(SUM(balance), 0) FROM credit_accounts WHERE balance > 0'),
    cashInHand: cashBook(today, today).closing,
  };
}
