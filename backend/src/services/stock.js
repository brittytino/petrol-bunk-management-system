import { all, one, run, sql, tx } from '../db.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { dateKey, now } from '../lib/time.js';
import { formatQty } from '../lib/units.js';

// Book stock drops when a shift closes, using its meter readings. Until then,
// bills raised in open shifts are subtracted to give the live level.
const UNSETTLED = `COALESCE((
  SELECT SUM(i.qty) FROM sale_items i
    JOIN sales s ON s.id = i.sale_id
    JOIN shifts h ON h.id = s.shift_id
   WHERE i.tank_id = t.id AND i.kind = 'fuel' AND s.voided_at IS NULL AND h.status = 'open'), 0)`;

export function tankLevels() {
  return all(`
    SELECT t.*, f.name AS fuel_name, f.unit, f.color, t.stock - ${UNSETTLED} AS level,
           EXISTS (SELECT 1 FROM shift_nozzles sn WHERE sn.tank_id = t.id AND sn.closing IS NULL) AS in_use,
           (SELECT d.created_at FROM dips d WHERE d.tank_id = t.id ORDER BY d.id DESC LIMIT 1) AS last_dip_at
      FROM tanks t JOIN fuels f ON f.id = t.fuel_id
     ORDER BY t.active DESC, f.sort, t.name`).map((t) => ({ ...t, inUse: Boolean(t.inUse) }));
}

/** Fuel still free to promise: live level above dead stock, less open pre-orders. */
export function availableToOrder(fuelId, excludeOrderId = 0) {
  const { free } = one(
    `SELECT COALESCE(SUM(MAX(0, t.stock - ${UNSETTLED} - t.dead_stock)), 0) AS free
       FROM tanks t WHERE t.fuel_id = ? AND t.active = 1`, fuelId);
  const { reserved } = one(
    `SELECT COALESCE(SUM(qty), 0) AS reserved FROM orders
      WHERE fuel_id = ? AND id <> ? AND status IN ('pending','accepted','arrived')`, fuelId, excludeOrderId);
  return Math.max(0, free - reserved);
}

/** Must run inside a transaction. */
export function moveTank(tankId, kind, qty, businessDate, refId = null) {
  sql('UPDATE tanks SET stock = stock + ? WHERE id = ?').run(qty, tankId);
  const { stock } = one('SELECT stock FROM tanks WHERE id = ?', tankId);
  run(
    'INSERT INTO tank_movements (tank_id, kind, qty, balance_after, ref_id, business_date, created_at) VALUES (?,?,?,?,?,?,?)',
    tankId, kind, qty, stock, refId, businessDate, now(),
  );
  return stock;
}

/** Must run inside a transaction. */
export function moveProduct(productId, kind, qty, { saleId = null, note = null, userId = null } = {}) {
  sql('UPDATE products SET stock = stock + ? WHERE id = ?').run(qty, productId);
  const { stock } = one('SELECT stock FROM products WHERE id = ?', productId);
  run(
    'INSERT INTO product_movements (product_id, kind, qty, balance_after, sale_id, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)',
    productId, kind, qty, stock, saleId, note, userId, now(),
  );
  return stock;
}

export function recordDelivery(actor, input) {
  return tx(() => {
    const tank = one('SELECT t.*, f.unit FROM tanks t JOIN fuels f ON f.id = t.fuel_id WHERE t.id = ? AND t.active = 1', input.tankId);
    if (!tank) throw notFound('Tank');
    if (input.qty > tank.capacity) {
      throw badRequest(`${tank.name} holds ${formatQty(tank.capacity, tank.unit)}, less than this delivery.`);
    }
    const date = input.date || dateKey();
    if (date > dateKey()) throw badRequest('The delivery date cannot be in the future.');
    const { lastInsertRowid } = run(
      `INSERT INTO deliveries (tank_id, fuel_id, business_date, invoice_no, invoice_qty, qty, amount, supplier,
                               tanker_no, density, temperature, note, user_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tank.id, tank.fuelId, date, input.invoiceNo, input.invoiceQty ?? null, input.qty, input.amount ?? null,
      input.supplier, input.tankerNo, input.density ?? null, input.temperature ?? null, input.note, actor.id, now(),
    );
    const stock = moveTank(tank.id, 'delivery', input.qty, date, Number(lastInsertRowid));
    audit(actor, 'delivery.record', { tank: tank.name, qty: input.qty, invoiceNo: input.invoiceNo });
    return {
      id: Number(lastInsertRowid),
      warning: stock > tank.capacity
        ? `Book stock in ${tank.name} is now above its capacity. Take a dip reading to correct it.`
        : null,
    };
  });
}

export function recordDip(actor, input) {
  return tx(() => {
    const tank = tankLevels().find((t) => t.id === input.tankId && t.active);
    if (!tank) throw notFound('Tank');
    if (input.measured > tank.capacity) {
      throw badRequest(`${tank.name} holds only ${formatQty(tank.capacity, tank.unit)}.`);
    }
    if (input.adjust && tank.inUse) {
      throw conflict(
        `A shift is still selling from ${tank.name}, so its meter sales are not in the book yet. Close the shift first, or save the dip without correcting the book stock.`,
      );
    }
    const variance = input.measured - tank.level;
    const date = dateKey();
    const { lastInsertRowid } = run(
      'INSERT INTO dips (tank_id, business_date, measured, book, variance, adjusted, water_mm, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      tank.id, date, input.measured, tank.level, variance, input.adjust ? 1 : 0, input.waterMm ?? null, input.note, actor.id, now(),
    );
    if (input.adjust && variance !== 0) moveTank(tank.id, 'dip', variance, date, Number(lastInsertRowid));
    audit(actor, 'dip.record', { tank: tank.name, measured: input.measured, variance, adjusted: input.adjust });
    return { id: Number(lastInsertRowid), book: tank.level, variance };
  });
}
