import { all, one, run, tx, value } from '../db.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { isAtLeast } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { dateKey, now } from '../lib/time.js';
import { fuelAmount, formatQty } from '../lib/units.js';
import { moveTank } from './stock.js';

// Per-fill rounding on the dispenser can leave bills a hair above the meter.
const BILL_TOLERANCE = 100; // millilitres

export function getShift(id) {
  const shift = one(
    `SELECT s.*, u.name AS user_name, c.name AS closed_by_name
       FROM shifts s JOIN users u ON u.id = s.user_id LEFT JOIN users c ON c.id = s.closed_by
      WHERE s.id = ?`, id);
  if (!shift) throw notFound('Shift');
  shift.nozzles = all(
    `SELECT sn.*, n.name AS nozzle_name, f.name AS fuel_name, f.unit, f.color,
            COALESCE((SELECT SUM(i.qty) FROM sale_items i JOIN sales s ON s.id = i.sale_id
                       WHERE s.shift_id = sn.shift_id AND i.nozzle_id = sn.nozzle_id
                         AND s.voided_at IS NULL), 0) AS billed_qty
       FROM shift_nozzles sn
       JOIN nozzles n ON n.id = sn.nozzle_id
       JOIN fuels f ON f.id = sn.fuel_id
      WHERE sn.shift_id = ? ORDER BY n.name, sn.id`, id);
  shift.recorded = recordedTotals(id);
  return shift;
}

/** What has been entered against a shift so far: bills, khata receipts, expenses. */
export function recordedTotals(shiftId) {
  const totals = { cash: 0, upi: 0, card: 0, credit: 0, products: 0, receipts: 0, expenses: 0, bills: 0 };
  for (const row of all(
    'SELECT pay_mode, SUM(total) AS total, COUNT(*) AS bills FROM sales WHERE shift_id = ? AND voided_at IS NULL GROUP BY pay_mode', shiftId)) {
    totals[row.payMode] += row.total;
    totals.bills += row.bills;
  }
  for (const row of all(
    "SELECT pay_mode, -SUM(amount) AS total FROM ledger_entries WHERE shift_id = ? AND kind = 'payment' GROUP BY pay_mode", shiftId)) {
    totals[row.payMode] += row.total;
    totals.receipts += row.total;
  }
  totals.products = value(
    `SELECT COALESCE(SUM(i.amount), 0) FROM sale_items i JOIN sales s ON s.id = i.sale_id
      WHERE s.shift_id = ? AND s.voided_at IS NULL AND i.kind = 'product'`, shiftId);
  totals.expenses = value(
    "SELECT COALESCE(SUM(amount), 0) FROM cash_entries WHERE shift_id = ? AND kind = 'expense'", shiftId);
  return totals;
}

export function openShift(actor, { userId, nozzleIds, openingCash }) {
  const attendantId = userId ?? actor.id;
  if (attendantId !== actor.id && !isAtLeast(actor, 'manager')) {
    throw forbidden('Only a manager can open a shift for someone else.');
  }
  return tx(() => {
    const user = one("SELECT * FROM users WHERE id = ? AND active = 1 AND role <> 'customer'", attendantId);
    if (!user) throw notFound('Staff member');
    if (one("SELECT id FROM shifts WHERE user_id = ? AND status = 'open'", attendantId)) {
      throw conflict(`${user.name} already has an open shift.`);
    }
    const { lastInsertRowid } = run(
      'INSERT INTO shifts (user_id, business_date, opening_cash, opened_at, opened_by) VALUES (?,?,?,?,?)',
      attendantId, dateKey(), openingCash, now(), actor.id);
    const shiftId = Number(lastInsertRowid);
    for (const nozzleId of new Set(nozzleIds)) {
      const nozzle = one(
        `SELECT n.*, t.fuel_id, f.price, f.commission FROM nozzles n
           JOIN tanks t ON t.id = n.tank_id JOIN fuels f ON f.id = t.fuel_id
          WHERE n.id = ? AND n.active = 1 AND t.active = 1 AND f.active = 1`, nozzleId);
      if (!nozzle) throw notFound('Nozzle');
      const holder = one(
        `SELECT u.name FROM shift_nozzles sn JOIN shifts s ON s.id = sn.shift_id JOIN users u ON u.id = s.user_id
          WHERE sn.nozzle_id = ? AND sn.closing IS NULL`, nozzleId);
      if (holder) throw conflict(`${nozzle.name} is already in ${holder.name}'s open shift.`);
      run(
        'INSERT INTO shift_nozzles (shift_id, nozzle_id, tank_id, fuel_id, rate, commission, opening) VALUES (?,?,?,?,?,?,?)',
        shiftId, nozzleId, nozzle.tankId, nozzle.fuelId, nozzle.price, nozzle.commission, nozzle.meter);
    }
    audit(actor, 'shift.open', { shiftId, for: user.name, nozzles: nozzleIds.length, openingCash });
    return shiftId;
  });
}

/**
 * Works out a shift's closing figures without saving anything.
 *
 * expected cash = float + metered fuel + products + khata receipts
 *                 - credit sales - UPI - card - expenses paid from the till
 */
export function computeClose(shift, input) {
  const readings = new Map(input.readings.map((r) => [r.nozzleId, r]));
  const rows = [];
  const perNozzle = new Map();
  for (const row of shift.nozzles) {
    let { closing, testQty } = row;
    if (closing === null) {
      const reading = readings.get(row.nozzleId);
      if (!reading) throw badRequest(`Enter the closing meter reading for ${row.nozzleName}.`);
      closing = reading.closing;
      testQty = reading.testQty;
      if (closing < row.opening) {
        throw badRequest(`${row.nozzleName}: the closing reading is below the opening reading of ${formatQty(row.opening, row.unit)}.`);
      }
    }
    const qty = closing - row.opening - testQty;
    if (qty < 0) throw badRequest(`${row.nozzleName}: the test quantity is more than the meter shows.`);
    rows.push({ ...row, closing, testQty, qty, value: fuelAmount(qty, row.rate) });
    const sum = perNozzle.get(row.nozzleId) ?? { name: row.nozzleName, unit: row.unit, metered: 0, billed: row.billedQty };
    sum.metered += qty;
    perNozzle.set(row.nozzleId, sum);
  }
  for (const n of perNozzle.values()) {
    if (n.billed > n.metered + BILL_TOLERANCE) {
      throw badRequest(
        `${n.name}: bills add up to ${formatQty(n.billed, n.unit)} but the meter shows ${formatQty(n.metered, n.unit)} sold. Check the closing reading, or cancel the wrong bill.`);
    }
  }
  const { recorded } = shift;
  const fuelValue = rows.reduce((sum, r) => sum + r.value, 0);
  const upiTotal = input.upiTotal ?? recorded.upi;
  const cardTotal = input.cardTotal ?? recorded.card;
  const takings = fuelValue + recorded.products + recorded.receipts - recorded.credit;
  if (upiTotal + cardTotal > takings) {
    throw badRequest('UPI and card totals are more than this shift took. Check the figures.');
  }
  const expectedCash = shift.openingCash + takings - upiTotal - cardTotal - recorded.expenses;
  return {
    rows, fuelValue, productValue: recorded.products, creditValue: recorded.credit,
    receiptsValue: recorded.receipts, expenseValue: recorded.expenses,
    openingCash: shift.openingCash, upiTotal, cardTotal, expectedCash,
    cashCounted: input.cashCounted, difference: input.cashCounted - expectedCash,
  };
}

function loadForClose(actor, shiftId) {
  const shift = getShift(shiftId);
  if (shift.status !== 'open') throw conflict('This shift is already closed.');
  if (shift.userId !== actor.id && !isAtLeast(actor, 'manager')) throw forbidden('This is not your shift.');
  return shift;
}

export const previewClose = (actor, shiftId, input) => computeClose(loadForClose(actor, shiftId), input);

export function closeShift(actor, shiftId, input) {
  return tx(() => {
    const shift = loadForClose(actor, shiftId);
    const result = computeClose(shift, input);
    if (input.expectedCash !== undefined && input.expectedCash !== result.expectedCash) {
      throw new HttpError(409, 'New bills were added while you were closing. Check the figures again.', { code: 'STALE_PREVIEW' });
    }
    const byTank = new Map();
    for (const row of result.rows) {
      run('UPDATE shift_nozzles SET closing = ?, test_qty = ?, qty = ?, value = ? WHERE id = ?',
        row.closing, row.testQty, row.qty, row.value, row.id);
      run('UPDATE nozzles SET meter = ? WHERE id = ?', row.closing, row.nozzleId);
      byTank.set(row.tankId, (byTank.get(row.tankId) ?? 0) + row.qty);
    }
    for (const [tankId, qty] of byTank) if (qty > 0) moveTank(tankId, 'sale', -qty, shift.businessDate, shiftId);
    run(
      `UPDATE shifts SET status = 'closed', closed_at = ?, closed_by = ?, fuel_value = ?, product_value = ?, credit_value = ?,
              receipts_value = ?, expense_value = ?, upi_total = ?, card_total = ?, expected_cash = ?, cash_counted = ?,
              difference = ?, denominations = ?, note = ? WHERE id = ?`,
      now(), actor.id, result.fuelValue, result.productValue, result.creditValue, result.receiptsValue, result.expenseValue,
      result.upiTotal, result.cardTotal, result.expectedCash, result.cashCounted, result.difference,
      input.denominations ? JSON.stringify(input.denominations) : null, input.note, shiftId);
    audit(actor, 'shift.close', { shiftId, for: shift.userName, expectedCash: result.expectedCash, difference: result.difference });
    return result;
  });
}

/** Open nozzle rows of a fuel. Their meters must be read before its price changes. */
export const openRowsForFuel = (fuelId) => all(
  `SELECT sn.*, n.name AS nozzle_name, u.name AS user_name, f.unit
     FROM shift_nozzles sn JOIN nozzles n ON n.id = sn.nozzle_id
     JOIN shifts s ON s.id = sn.shift_id JOIN users u ON u.id = s.user_id JOIN fuels f ON f.id = sn.fuel_id
    WHERE sn.fuel_id = ? AND sn.closing IS NULL ORDER BY n.name`, fuelId);

export function changePrice(actor, fuelId, { price, readings }) {
  return tx(() => {
    const fuel = one('SELECT * FROM fuels WHERE id = ?', fuelId);
    if (!fuel) throw notFound('Fuel');
    if (fuel.price === price) throw badRequest(`${fuel.name} is already at this price.`);
    const given = new Map(readings.map((r) => [r.nozzleId, r.reading]));
    for (const row of openRowsForFuel(fuelId)) {
      const reading = given.get(row.nozzleId);
      if (reading === undefined) {
        throw new HttpError(409, `Enter the current meter reading for ${row.nozzleName}, so sales before the change keep the old price.`, { code: 'READINGS_REQUIRED' });
      }
      if (reading < row.opening) {
        throw badRequest(`${row.nozzleName}: the reading is below ${formatQty(row.opening, row.unit)}, where this shift started.`);
      }
      const qty = reading - row.opening;
      run('UPDATE shift_nozzles SET closing = ?, qty = ?, value = ? WHERE id = ?', reading, qty, fuelAmount(qty, row.rate), row.id);
      run('UPDATE nozzles SET meter = ? WHERE id = ?', reading, row.nozzleId);
      run('INSERT INTO shift_nozzles (shift_id, nozzle_id, tank_id, fuel_id, rate, commission, opening) VALUES (?,?,?,?,?,?,?)',
        row.shiftId, row.nozzleId, row.tankId, fuelId, price, fuel.commission, reading);
    }
    run('UPDATE fuels SET price = ? WHERE id = ?', price, fuelId);
    run('INSERT INTO price_history (fuel_id, price, previous, user_id, created_at) VALUES (?,?,?,?,?)', fuelId, price, fuel.price, actor.id, now());
    audit(actor, 'price.change', { fuel: fuel.name, from: fuel.price, to: price });
  });
}
