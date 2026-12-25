import { all, one, run, tx } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { isAtLeast } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { financialYear, now } from '../lib/time.js';
import { formatQty, fuelAmount, fuelQty } from '../lib/units.js';
import { moveProduct } from './stock.js';
import { chargeAccount, postLedger } from './credit.js';

/** Bills are numbered without gaps within an Indian financial year: 2026-27/00042. */
function nextBillNo(businessDate) {
  const year = financialYear(businessDate);
  const { value } = one(
    `INSERT INTO counters (name, value) VALUES (?, 1)
     ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value`, `bill:${year}`);
  return `${year}/${String(value).padStart(5, '0')}`;
}

export function getSale(id) {
  const sale = one(
    `SELECT s.*, u.name AS user_name, v.name AS voided_by_name, a.name AS credit_account_name
       FROM sales s JOIN users u ON u.id = s.user_id
       LEFT JOIN users v ON v.id = s.voided_by
       LEFT JOIN credit_accounts a ON a.id = s.credit_account_id
      WHERE s.id = ?`, id);
  if (!sale) throw notFound('Bill');
  sale.items = all(
    'SELECT i.*, n.name AS nozzle_name FROM sale_items i LEFT JOIN nozzles n ON n.id = i.nozzle_id WHERE i.sale_id = ? ORDER BY i.id', id);
  return sale;
}

/** Must run inside a transaction when it is part of a larger change. */
export function createSale(actor, input) {
  return tx(() => {
    const shift = input.shiftId
      ? one("SELECT * FROM shifts WHERE id = ? AND status = 'open'", input.shiftId)
      : one("SELECT * FROM shifts WHERE user_id = ? AND status = 'open'", actor.id);
    if (!shift) throw conflict('Open a shift before billing.');
    if (shift.userId !== actor.id && !isAtLeast(actor, 'manager')) throw forbidden('This is not your shift.');

    const lines = input.items.map((item) => {
      if (item.kind === 'fuel') {
        const row = one(
          `SELECT sn.*, f.name, f.unit FROM shift_nozzles sn JOIN fuels f ON f.id = sn.fuel_id
            WHERE sn.shift_id = ? AND sn.nozzle_id = ? AND sn.closing IS NULL`, shift.id, item.nozzleId);
        if (!row) throw conflict('That nozzle is not part of this shift.');
        const qty = item.qty ?? fuelQty(item.amount, row.rate);
        const amount = item.amount ?? fuelAmount(item.qty, row.rate);
        if (qty <= 0 || amount <= 0) throw badRequest('Enter a quantity or an amount.');
        return { kind: 'fuel', name: row.name, unit: row.unit, fuelId: row.fuelId, nozzleId: row.nozzleId, tankId: row.tankId, qty, rate: row.rate, amount };
      }
      const product = one('SELECT * FROM products WHERE id = ? AND active = 1', item.productId);
      if (!product) throw notFound('Product');
      return {
        kind: 'product', name: product.name, unit: product.unit, productId: product.id, hsn: product.hsn, gstRate: product.gstRate,
        qty: item.qty, rate: product.price, cost: product.cost, amount: product.price * item.qty,
      };
    });
    const total = lines.reduce((sum, l) => sum + l.amount, 0);
    if (total <= 0) throw badRequest('The bill total must be more than zero.');

    const { lastInsertRowid } = run(
      `INSERT INTO sales (bill_no, shift_id, user_id, order_id, credit_account_id, customer_name, customer_phone, vehicle_reg,
                          pay_mode, reference, total, business_date, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      nextBillNo(shift.businessDate), shift.id, actor.id, input.orderId ?? null,
      input.payMode === 'credit' ? input.creditAccountId : null,
      input.customerName ?? null, input.customerPhone ?? null, input.vehicleReg ?? null,
      input.payMode, input.reference ?? null, total, shift.businessDate, now());
    const saleId = Number(lastInsertRowid);

    for (const l of lines) {
      run(
        `INSERT INTO sale_items (sale_id, kind, name, unit, fuel_id, nozzle_id, tank_id, product_id, hsn, gst_rate, qty, rate, cost, amount)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        saleId, l.kind, l.name, l.unit, l.fuelId ?? null, l.nozzleId ?? null, l.tankId ?? null, l.productId ?? null,
        l.hsn ?? null, l.gstRate ?? 0, l.qty, l.rate, l.cost ?? 0, l.amount);
      if (l.kind === 'product' && moveProduct(l.productId, 'sale', -l.qty, { saleId, userId: actor.id }) < 0) {
        throw conflict(`There is not enough ${l.name} in stock.`);
      }
    }
    if (input.payMode === 'credit') {
      if (!input.creditAccountId) throw badRequest('Choose the credit account to bill.');
      chargeAccount(input.creditAccountId, total, {
        saleId, shiftId: shift.id, userId: actor.id, businessDate: shift.businessDate,
        note: [input.vehicleReg, lines.map((l) => `${l.name} ${l.kind === 'fuel' ? formatQty(l.qty, l.unit) : `x${l.qty}`}`).join(', ')].filter(Boolean).join(': '),
      });
    }
    return saleId;
  });
}

/**
 * Cancels a bill. Only while its shift is open: closing settles the bill into
 * the cash count and the stock book, and those figures are signed off.
 */
export function voidSale(actor, saleId, reason) {
  return tx(() => {
    const sale = getSale(saleId);
    if (sale.voidedAt) throw conflict('This bill is already cancelled.');
    if (one('SELECT status FROM shifts WHERE id = ?', sale.shiftId).status !== 'open') {
      throw conflict('This bill belongs to a closed shift and can no longer be cancelled. Use a credit adjustment or a cash entry instead.');
    }
    run('UPDATE sales SET voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ?', now(), actor.id, reason, saleId);
    for (const item of sale.items) {
      if (item.kind === 'product') moveProduct(item.productId, 'void', item.qty, { saleId, userId: actor.id });
    }
    if (sale.payMode === 'credit') {
      postLedger(sale.creditAccountId, 'void', -sale.total, {
        saleId, shiftId: sale.shiftId, userId: actor.id, businessDate: sale.businessDate, note: `Bill ${sale.billNo} cancelled: ${reason}`,
      });
    }
    audit(actor, 'sale.void', { billNo: sale.billNo, total: sale.total, reason });
  });
}
