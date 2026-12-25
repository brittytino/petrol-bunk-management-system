import crypto from 'node:crypto';
import { all, one, run, tx, value } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { isAtLeast } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { addDays, atTime, dateKey, now } from '../lib/time.js';
import { formatMoney, formatQty, fuelAmount, fuelQty } from '../lib/units.js';
import { toStaff, toUser } from '../lib/events.js';
import { availableToOrder } from './stock.js';
import { createSale, getSale, voidSale } from './sales.js';
import { getSetting } from './settings.js';
import { notifyUser } from './notify.js';

const ACTIVE = "('pending','accepted','arrived')";
const EARLY_ARRIVAL_MS = 60 * 60_000;
// Someone who said they are at the bunk gets longer before the order lapses.
const ARRIVED_EXTRA_MS = 2 * 60 * 60_000;

/** Every pickup slot of a business day, as [start, end] Dates. */
function daySlots(day, bunk, slotMinutes) {
  const open = atTime(day, bunk.open24 ? '00:00' : bunk.openTime);
  let close = bunk.open24 ? atTime(addDays(day, 1), '00:00') : atTime(day, bunk.closeTime);
  if (close <= open) close = atTime(addDays(day, 1), bunk.closeTime); // closes after midnight
  const slots = [];
  for (let t = open.getTime(); t < close.getTime(); t += slotMinutes * 60_000) {
    slots.push([new Date(t), new Date(Math.min(t + slotMinutes * 60_000, close.getTime()))]);
  }
  return slots;
}

export function isOpenNow(bunk = getSetting('bunk'), at = new Date()) {
  if (bunk.open24) return true;
  return [dateKey(at), addDays(dateKey(at), -1)].some((day) => {
    const slots = daySlots(day, bunk, 60);
    return at >= slots[0][0] && at < slots.at(-1)[1];
  });
}

const slotsTaken = (start) => value(
  "SELECT COUNT(*) FROM orders WHERE slot_start = ? AND status NOT IN ('rejected','cancelled','expired')", start);

export function listSlots(day) {
  const bunk = getSetting('bunk');
  const rules = getSetting('preorder');
  const today = dateKey();
  // After midnight, a late-closing bunk is still working yesterday's slots.
  if (day < today || day > addDays(today, rules.daysAhead)) return [];
  const days = day === today ? [addDays(day, -1), day] : [day];
  const current = new Date();
  return days
    .flatMap((d) => daySlots(d, bunk, rules.slotMinutes))
    .filter(([, end]) => end > current)
    .map(([start, end]) => ({
      start: start.toISOString(),
      end: end.toISOString(),
      left: Math.max(0, rules.slotCapacity - slotsTaken(start.toISOString())),
    }));
}

function pickupCode() {
  for (let i = 0; i < 50; i += 1) {
    const code = String(crypto.randomInt(0, 10_000)).padStart(4, '0');
    if (!one(`SELECT id FROM orders WHERE pickup_code = ? AND status IN ${ACTIVE}`, code)) return code;
  }
  throw conflict('Too many open orders right now. Try again shortly.');
}

export function createOrder(user, input) {
  const rules = getSetting('preorder');
  if (!rules.enabled) throw conflict('Pre-orders are paused right now.');
  const { orderId, summary } = tx(() => {
    const vehicle = one('SELECT * FROM vehicles WHERE id = ? AND user_id = ? AND active = 1', input.vehicleId, user.id);
    if (!vehicle) throw notFound('Vehicle');
    const fuel = one('SELECT * FROM fuels WHERE id = ? AND active = 1', input.fuelId);
    if (!fuel) throw notFound('Fuel');
    if (input.payMode === 'credit' && !user.creditAccountId) throw badRequest('Your account has no credit facility.');

    const qty = input.qty ?? fuelQty(input.amount, fuel.price);
    const amount = input.amount ?? fuelAmount(input.qty, fuel.price);
    if (qty < rules.minQty) throw badRequest(`The smallest pre-order is ${formatQty(rules.minQty, fuel.unit)}.`);
    if (qty > rules.maxQty) throw badRequest(`The largest pre-order is ${formatQty(rules.maxQty, fuel.unit)}.`);
    if (vehicle.tankCapacity && vehicle.fuelId === fuel.id && qty > vehicle.tankCapacity) {
      throw badRequest(`That is more than this vehicle's ${formatQty(vehicle.tankCapacity, fuel.unit)} tank.`);
    }
    if (value(`SELECT COUNT(*) FROM orders WHERE user_id = ? AND status IN ${ACTIVE}`, user.id) >= rules.maxActive) {
      throw conflict(`You can have ${rules.maxActive} open pre-orders at a time.`);
    }

    const start = new Date(input.slotStart);
    const slot = [dateKey(start), addDays(dateKey(start), -1)]
      .flatMap((day) => listSlots(day)).find((s) => s.start === start.toISOString());
    if (!slot) throw conflict('That pickup time is no longer available. Choose another.');
    if (slot.left < 1) throw conflict('That pickup time just filled up. Choose another.');

    const available = availableToOrder(fuel.id);
    if (qty > available) {
      throw conflict(available >= rules.minQty
        ? `Only ${formatQty(available, fuel.unit)} of ${fuel.name} can be pre-ordered right now.`
        : `${fuel.name} cannot be pre-ordered right now because stock is low.`);
    }
    const created = now();
    const { lastInsertRowid } = run(
      `INSERT INTO orders (user_id, vehicle_id, vehicle_reg, fuel_id, mode, qty, rate, amount, slot_start, slot_end, pay_mode,
                           notes, pickup_code, status, created_at, accepted_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      user.id, vehicle.id, vehicle.regNo, fuel.id, input.qty ? 'qty' : 'amount', qty, fuel.price, amount, slot.start, slot.end,
      input.payMode, input.notes, pickupCode(), rules.autoAccept ? 'accepted' : 'pending', created, rules.autoAccept ? created : null);
    return { orderId: Number(lastInsertRowid), summary: `${formatQty(qty, fuel.unit)} ${fuel.name} for ${vehicle.regNo}` };
  });
  toStaff({ type: 'order-new', orderId, body: summary });
  toUser(user.id, { type: 'orders' });
  return orderId;
}

const ORDER_SELECT = `
  SELECT o.*, f.name AS fuel_name, f.unit, f.color, f.price AS current_rate, u.name AS customer_name, u.phone AS customer_phone,
         u.credit_account_id, s.id AS sale_id, s.total AS billed_amount, s.pay_mode AS paid_by, i.qty AS filled_qty, i.rate AS filled_rate
    FROM orders o
    JOIN fuels f ON f.id = o.fuel_id
    JOIN users u ON u.id = o.user_id
    LEFT JOIN sales s ON s.order_id = o.id AND s.voided_at IS NULL
    LEFT JOIN sale_items i ON i.sale_id = s.id AND i.kind = 'fuel'`;

/** Attendants must ask the customer for the code, so they never receive it. */
function forViewer(order, viewer) {
  if (viewer.role === 'attendant') delete order.pickupCode;
  return order;
}

export function getOrder(viewer, id) {
  const order = one(`${ORDER_SELECT} WHERE o.id = ?`, id);
  if (!order || (viewer.role === 'customer' && order.userId !== viewer.id)) throw notFound('Order');
  return forViewer(order, viewer);
}

export const listCustomerOrders = (user, { limit, before }) =>
  all(`${ORDER_SELECT} WHERE o.user_id = ? AND o.id < ? ORDER BY o.id DESC LIMIT ?`, user.id, before ?? Number.MAX_SAFE_INTEGER, limit);

/** Arrived customers first, in arrival order, then by pickup slot. */
export const listQueue = (viewer) => all(
  `${ORDER_SELECT} WHERE o.status IN ${ACTIVE}
    ORDER BY CASE o.status WHEN 'arrived' THEN 0 ELSE 1 END, CASE o.status WHEN 'arrived' THEN o.arrived_at ELSE o.slot_start END, o.id`)
  .map((o) => forViewer(o, viewer));

export function listOrders(viewer, { from, to, status, search, limit, offset }) {
  const where = ['o.slot_start >= ?', 'o.slot_start < ?'];
  const params = [atTime(from, '00:00').toISOString(), atTime(addDays(to, 1), '00:00').toISOString()];
  if (status) { where.push('o.status = ?'); params.push(status); }
  if (search) {
    where.push('(o.vehicle_reg LIKE ? OR u.name LIKE ? OR u.phone LIKE ? OR o.id = ?)');
    params.push(`%${search.replace(/\s/g, '')}%`, `%${search}%`, `%${search}%`, Number(search.replace(/\D/g, '')) || 0);
  }
  const clause = where.join(' AND ');
  return {
    total: value(`SELECT COUNT(*) FROM orders o JOIN users u ON u.id = o.user_id WHERE ${clause}`, ...params),
    rows: all(`${ORDER_SELECT} WHERE ${clause} ORDER BY o.slot_start DESC, o.id DESC LIMIT ? OFFSET ?`, ...params, limit, offset)
      .map((o) => forViewer(o, viewer)),
  };
}

function transition(id, from, set, ...params) {
  const marks = from.map(() => '?').join(',');
  const { changes } = run(`UPDATE orders SET ${set} WHERE id = ? AND status IN (${marks})`, ...params, id, ...from);
  return changes === 1;
}

function changed(order, message) {
  toStaff({ type: 'orders' });
  if (message) notifyUser(order.userId, { ...message, link: `/my/orders/${order.id}` });
  toUser(order.userId, { type: 'orders' });
}

export function acceptOrder(actor, id) {
  const order = getOrder(actor, id);
  if (!transition(id, ['pending'], "status = 'accepted', accepted_at = ?", now())) throw conflict('This order is no longer waiting for approval.');
  audit(actor, 'order.accept', { orderId: id });
  changed(order, { title: 'Pre-order confirmed', body: `Your ${formatQty(order.qty, order.unit)} of ${order.fuelName} is reserved. Show your pickup code at the pump.` });
}

export function rejectOrder(actor, id, reason) {
  const order = getOrder(actor, id);
  if (!transition(id, ['pending', 'accepted', 'arrived'], "status = 'rejected', reason = ?, closed_at = ?", reason, now())) {
    throw conflict('This order is already closed.');
  }
  audit(actor, 'order.reject', { orderId: id, reason });
  changed(order, { title: 'Pre-order declined', body: `The bunk could not take order #${id}: ${reason}` });
}

export function cancelOrder(user, id) {
  const order = getOrder(user, id);
  if (!transition(id, ['pending', 'accepted', 'arrived'], "status = 'cancelled', closed_at = ?", now())) throw conflict('This order is already closed.');
  changed(order);
}

export function markArrived(user, id) {
  const order = getOrder(user, id);
  if (order.status === 'pending') throw conflict('The bunk has not confirmed this order yet.');
  if (Date.now() < Date.parse(order.slotStart) - EARLY_ARRIVAL_MS) throw conflict('You can check in from one hour before your pickup time.');
  if (!transition(id, ['accepted'], "status = 'arrived', arrived_at = ?", now())) throw conflict('This order cannot be checked in.');
  toStaff({ type: 'order-arrived', orderId: id, body: `${order.vehicleReg} is here for ${formatQty(order.qty, order.unit)} ${order.fuelName}` });
  toUser(user.id, { type: 'orders' });
}

/** Fills and bills a pre-order at the price in force on the nozzle. */
export function completeOrder(actor, id, input) {
  const order = one(`${ORDER_SELECT} WHERE o.id = ?`, id);
  if (!order) throw notFound('Order');
  if (!['accepted', 'arrived'].includes(order.status)) {
    throw conflict(order.status === 'pending' ? 'Accept the order before filling it.' : 'This order is already closed.');
  }
  if (input.code !== order.pickupCode) throw badRequest('That pickup code does not match this order.', { field: 'code' });
  if (input.payMode === 'credit' && !order.creditAccountId) throw badRequest('This customer has no credit account.');
  const saleId = tx(() => {
    const nozzleFuel = value('SELECT t.fuel_id FROM nozzles n JOIN tanks t ON t.id = n.tank_id WHERE n.id = ?', input.nozzleId);
    if (nozzleFuel !== order.fuelId) throw badRequest(`Choose a ${order.fuelName} nozzle.`);
    if (!transition(id, ['accepted', 'arrived'], "status = 'completed', completed_at = ?, closed_at = ?", now(), now())) {
      throw conflict('This order is already closed.');
    }
    const billId = createSale(actor, {
      shiftId: input.shiftId, orderId: id, payMode: input.payMode, reference: input.reference, creditAccountId: order.creditAccountId,
      customerName: order.customerName, customerPhone: order.customerPhone, vehicleReg: order.vehicleReg,
      items: [{ kind: 'fuel', nozzleId: input.nozzleId, qty: input.qty, amount: input.amount }],
    });
    audit(actor, 'order.complete', { orderId: id, saleId: billId });
    return billId;
  });
  const bill = one('SELECT total FROM sales WHERE id = ?', saleId);
  changed(order, { title: 'Fuel filled', body: `Your bill is ${formatMoney(bill.total)}. Tell us how it went.` });
  return saleId;
}

/** Cancels a bill. If it was for a pre-order, the order reopens so it can be billed again. */
export function cancelBill(actor, saleId, reason) {
  const { orderId } = getSale(saleId);
  tx(() => {
    voidSale(actor, saleId, reason);
    if (!orderId) return;
    const { pickupCode: old } = one('SELECT pickup_code FROM orders WHERE id = ?', orderId);
    const reused = one(`SELECT id FROM orders WHERE pickup_code = ? AND status IN ${ACTIVE}`, old);
    run(
      "UPDATE orders SET status = 'arrived', arrived_at = COALESCE(arrived_at, ?), completed_at = NULL, closed_at = NULL, pickup_code = ? WHERE id = ?",
      now(), reused ? pickupCode() : old, orderId);
  });
  if (orderId) changed(one('SELECT * FROM orders WHERE id = ?', orderId));
}

export function rateOrder(user, id, { rating, review }) {
  getOrder(user, id);
  const { changes } = run(
    "UPDATE orders SET rating = ?, review = ?, reviewed_at = ? WHERE id = ? AND status = 'completed' AND rating IS NULL", rating, review, now(), id);
  if (!changes) throw conflict('Only a filled order can be rated, and only once.');
}

export function setReviewHidden(actor, id, hidden) {
  if (!isAtLeast(actor, 'manager')) throw forbidden();
  run('UPDATE orders SET review_hidden = ? WHERE id = ? AND rating IS NOT NULL', hidden ? 1 : 0, id);
  audit(actor, hidden ? 'review.hide' : 'review.show', { orderId: id });
}

/** Releases stock and slots held by customers who never came. */
export function expireOrders() {
  const grace = getSetting('preorder').graceMinutes * 60_000;
  const cutoff = new Date(Date.now() - grace).toISOString();
  const arrivedCutoff = new Date(Date.now() - grace - ARRIVED_EXTRA_MS).toISOString();
  const due = all(
    `SELECT id, user_id FROM orders WHERE (status IN ('pending','accepted') AND slot_end < ?) OR (status = 'arrived' AND slot_end < ?)`,
    cutoff, arrivedCutoff);
  for (const order of due) {
    if (transition(order.id, ['pending', 'accepted', 'arrived'], "status = 'expired', closed_at = ?", now())) {
      changed(order, { title: 'Pre-order expired', body: `Order #${order.id} was not picked up in time, so it has been released.` });
    }
  }
  return due.length;
}
