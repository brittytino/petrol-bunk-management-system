// Usage: npm run demo
// Replays two weeks of trade into a separate database (data/demo) and starts
// the server on it. Your real database is never opened.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/demo');
fs.mkdirSync(dir, { recursive: true });
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(path.join(dir, `demo.db${suffix}`), { force: true });
// Set before config loads, so nothing in .env can point the demo at real data
// or make it send real messages.
Object.assign(process.env, {
  DATA_DIR: dir, DB_PATH: path.join(dir, 'demo.db'), BACKUP_DIR: path.join(dir, 'backups'), NOTIFY_WEBHOOK_URL: '', SETUP_CODE: 'DEMO',
});

const { db, one, all, run } = await import('../src/db.js');
const { hashPassword } = await import('../src/lib/auth.js');
const { addDays, atTime, dateKey, now } = await import('../src/lib/time.js');
const { fuelAmount } = await import('../src/lib/units.js');
const { setUp } = await import('../src/services/setup.js');
const { getSetting } = await import('../src/services/settings.js');
const { openShift, closeShift, computeClose, getShift, changePrice } = await import('../src/services/shifts.js');
const { createSale } = await import('../src/services/sales.js');
const { receivePayment } = await import('../src/services/credit.js');
const { recordDelivery, recordDip, tankLevels, moveProduct } = await import('../src/services/stock.js');
const orders = await import('../src/services/orders.js');

// The services stamp rows with the current time, so the replay moves the clock.
const RealDate = Date;
let clock = null;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [clock ?? RealDate.now()])); }
  static now() { return clock ?? RealDate.now(); }
};
const at = (day, hhmm) => { clock = atTime(day, hhmm).getTime(); };

// A fixed sequence, so every demo looks the same.
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (min, max) => Math.round(min + random() * (max - min));
const pick = (list) => list[Math.floor(random() * list.length)];
const L = (n) => Math.round(n * 1000);
const Rs = (n) => Math.round(n * 100);

const PASSWORD = 'demo-pass-123';
const today = dateKey();
const first = addDays(today, -14);
at(first, '05:30');

await setUp({
  code: 'DEMO',
  owner: { name: 'Demo Owner', phone: '9000000001', password: PASSWORD },
  bunk: {
    ...getSetting('bunk'), name: 'Sri Lakshmi Fuels', company: 'Demo Oil', address: '12 Avinashi Road, Peelamedu', city: 'Coimbatore', state: 'Tamil Nadu',
    pincode: '641004', phone: '9000000001', whatsapp: '9000000001', upiId: 'demo@example', open24: true, services: ['Free air', 'Toilets', 'Drinking water', 'Puncture shop'],
  },
  fuels: [
    { name: 'Petrol', price: Rs(102.5), commission: Rs(3.2), color: '#0f8a5f', tankCapacity: L(20000), stock: L(13500), nozzles: 2 },
    { name: 'Diesel', price: Rs(94.1), commission: Rs(2.1), color: '#e07b00', tankCapacity: L(20000), stock: L(12500), nozzles: 2 },
    { name: 'Premium petrol', price: Rs(111.75), commission: Rs(3.9), color: '#6d4bc3', tankCapacity: L(10000), stock: L(6200), nozzles: 1 },
  ],
}, 'demo');
const owner = one("SELECT * FROM users WHERE role = 'owner'");
const hash = await hashPassword(PASSWORD);
let phone = 9000000002;
const addUser = (role, name, creditAccountId = null) => one('SELECT * FROM users WHERE id = ?', Number(run(
  'INSERT INTO users (role, name, phone, password_hash, credit_account_id, created_at) VALUES (?,?,?,?,?,?)', role, name, String(phone++), hash, creditAccountId, now()).lastInsertRowid));
const manager = addUser('manager', 'Kavya');
const attendants = [addUser('attendant', 'Murugan'), addUser('attendant', 'Selvi')];

for (const [name, unit, hsn, price, cost, low, stock] of [
  ['Engine oil 20W-40, 1 L', 'pc', '27101972', 420, 345, 6, 40], ['2T oil, 40 ml', 'pc', '27101972', 25, 18, 20, 120],
  ['Coolant, 1 L', 'pc', '38200000', 310, 240, 4, 14], ['Distilled water, 1 L', 'pc', '28539010', 30, 18, 10, 11],
]) {
  const id = Number(run('INSERT INTO products (name, unit, hsn, gst_rate, price, cost, low_level, active) VALUES (?,?,?,18,?,?,?,1)', name, unit, hsn, Rs(price), Rs(cost), low).lastInsertRowid);
  moveProduct(id, 'opening', stock, { userId: owner.id });
}
const products = all('SELECT * FROM products');

const account = (name, contact, vehicles, limit) => Number(run(
  'INSERT INTO credit_accounts (name, contact_name, phone, vehicles, credit_limit, active, created_at) VALUES (?,?,?,?,?,1,?)', name, contact, '9000000090', JSON.stringify(vehicles), Rs(limit), now()).lastInsertRowid);
const fleets = [
  { id: account('Kongu Transports', 'Ravi', ['TN37CA4410', 'TN37CA4411', 'TN66B9021'], 300000), vehicles: ['TN37CA4410', 'TN37CA4411', 'TN66B9021'] },
  { id: account('Green Valley School', 'Office', ['TN38BX7001', 'TN38BX7002'], 300000), vehicles: ['TN38BX7001', 'TN38BX7002'] },
];

const fuels = Object.fromEntries(all('SELECT * FROM fuels').map((f) => [f.name, f]));
const customers = [['Arun', 'TN37DK2301', 'car', 'Petrol'], ['Fathima', 'TN38AZ8842', 'scooter', 'Petrol'], ['Joseph', 'TN66M1207', 'car', 'Diesel'], ['Priya', 'TN37EF5519', 'car', 'Premium petrol']].map(([name, regNo, type, fuel]) => {
  const user = addUser('customer', name, name === 'Joseph' ? fleets[0].id : null);
  const vehicleId = Number(run('INSERT INTO vehicles (user_id, reg_no, type, fuel_id, created_at) VALUES (?,?,?,?,?)', user.id, regNo, type, fuels[fuel].id, now()).lastInsertRowid);
  return { user, vehicleId, fuel: fuels[fuel] };
});
const preorder = (customer, amount, slotStart, payMode = 'upi', notes = null) =>
  orders.createOrder(customer.user, { vehicleId: customer.vehicleId, fuelId: customer.fuel.id, amount: Rs(amount), slotStart, payMode, notes });
const nextSlot = (offset = 0) => orders.listSlots(dateKey()).filter((s) => s.left)[offset].start;

const nozzles = all('SELECT n.*, t.fuel_id FROM nozzles n JOIN tanks t ON t.id = n.tank_id ORDER BY n.id');
const hands = [[nozzles[0], nozzles[2], nozzles[4]], [nozzles[1], nozzles[3]]];
const cash = (actor, kind, category, amount, shiftId = null) => run(
  'INSERT INTO cash_entries (kind, category, amount, shift_id, business_date, user_id, created_at) VALUES (?,?,?,?,?,?,?)', kind, category, Rs(amount), shiftId, dateKey(), actor.id, now());

cash(owner, 'cash_in', 'Opening cash', 20000);

function bills(actor, shiftId, own) {
  const fleet = pick(fleets);
  createSale(actor, { shiftId, payMode: 'credit', creditAccountId: fleet.id, vehicleReg: pick(fleet.vehicles), items: [{ kind: 'fuel', nozzleId: own.find((n) => n.fuelId === fuels.Diesel.id).id, amount: Rs(between(30, 90) * 100) }] });
  createSale(actor, { shiftId, payMode: 'upi', customerName: 'Walk-in', items: [{ kind: 'fuel', nozzleId: own[0].id, amount: Rs(between(5, 30) * 100) }] });
  const product = pick(products.slice(0, 3));
  createSale(actor, { shiftId, payMode: pick(['cash', 'upi']), items: [{ kind: 'product', productId: product.id, qty: 1 }] });
}

const reviews = [[5, 'No queue at all. Filled in two minutes.'], [4, 'Quick, though the slot was a little late.'], [5, null], [5, 'Very helpful staff.'], [3, null]];
for (let day = first, n = 0; day < today; day = addDays(day, 1), n += 1) {
  at(day, '05:45');
  for (const tank of tankLevels()) {
    if (tank.level < tank.capacity * 0.35) {
      const qty = Math.min(L(12000), Math.floor((tank.capacity - tank.level) / L(1000)) * L(1000));
      recordDelivery(manager, { tankId: tank.id, qty: qty - L(between(5, 30)), invoiceQty: qty, invoiceNo: `INV${4000 + n}`, amount: fuelAmount(qty, one('SELECT price FROM fuels WHERE id = ?', tank.fuelId).price - Rs(3)), supplier: 'Irugur depot', tankerNo: 'TN37T5080', density: 742.5, note: null });
    }
    recordDip(manager, { tankId: tank.id, measured: tankLevels().find((t) => t.id === tank.id).level - L(between(-6, 22)), waterMm: 0, note: null, adjust: true });
  }
  if (n === 6) changePrice(owner, fuels.Petrol.id, { price: Rs(102.84), readings: [] });

  at(day, '06:00');
  const shifts = attendants.map((a, i) => ({ actor: a, own: hands[i], id: openShift(a, { nozzleIds: hands[i].map((x) => x.id), openingCash: Rs(2000) }) }));
  at(day, '09:20');
  const customer = customers[n % customers.length];
  const slotStart = nextSlot(1);
  const orderId = preorder(customer, between(5, 20) * 100, slotStart);
  if (n === 9) orders.rejectOrder(manager, orderId, 'The tanker is unloading, please try after noon');
  else {
    orders.acceptOrder(manager, orderId);
    clock = Date.parse(slotStart) + 6 * 60_000;
    if (n !== 4) { // one no-show
      orders.markArrived(customer.user, orderId);
      const order = one('SELECT * FROM orders WHERE id = ?', orderId);
      const by = shifts.find((s) => s.own.some((x) => x.fuelId === order.fuelId));
      orders.completeOrder(by.actor, orderId, { code: order.pickupCode, nozzleId: by.own.find((x) => x.fuelId === order.fuelId).id, amount: order.amount, payMode: 'upi', reference: null });
      if (n < 9) { const [rating, review] = reviews[n % reviews.length]; orders.rateOrder(customer.user, orderId, { rating, review }); }
    }
  }
  at(day, '13:00');
  orders.expireOrders();
  for (const s of shifts) bills(s.actor, s.id, s.own);
  cash(shifts[0].actor, 'expense', 'Tea and food', between(8, 20) * 10, shifts[0].id);
  if (n % 5 === 4) receivePayment(shifts[1].actor, fleets[1].id, { amount: Rs(8000), payMode: 'cash', reference: null, note: null });

  at(day, '21:30');
  const weekend = [0, 6].includes(new Date().getDay()) ? 1.25 : 1;
  for (const s of shifts) {
    const shift = getShift(s.id);
    const readings = shift.nozzles.map((x) => {
      const typical = x.fuelName === 'Premium petrol' ? between(280, 420) : between(520, 900);
      return { nozzleId: x.nozzleId, closing: x.opening + Math.max(x.billedQty, L(typical * weekend)) + L(5) + between(0, 999), testQty: L(5) };
    });
    const fuelValue = computeClose(shift, { readings, cashCounted: 0 }).fuelValue;
    const input = { readings, upiTotal: shift.recorded.upi + Math.round((fuelValue * between(38, 50)) / 10000) * 100, cardTotal: shift.recorded.card + Math.round((fuelValue * between(6, 12)) / 10000) * 100, cashCounted: 0, note: null };
    const { expectedCash } = computeClose(shift, input);
    const off = random() < 0.45 ? 0 : Rs(between(-12, 5) * 10);
    closeShift(s.actor, s.id, { ...input, cashCounted: Math.round(expectedCash / 100) * 100 + off });
  }
  at(day, '22:00');
  const inHand = db.prepare("SELECT COALESCE(SUM(cash_counted - opening_cash),0) AS n FROM shifts WHERE business_date = ?").get(day).n;
  cash(manager, 'deposit', 'State Bank', Math.floor(inHand / 1_000_00) * 1000);
  if (n % 7 === 3) cash(manager, 'expense', 'Electricity', 6400);
  if (n === 10) receivePayment(manager, fleets[0].id, { amount: Rs(40000), payMode: 'bank', reference: 'NEFT 88120', note: null });
}

// Today: shifts running, and pre-orders at every stage.
const realNow = RealDate.now();
clock = Math.max(atTime(today, '00:01').getTime(), realNow - 2 * 3600_000);
const open = attendants.map((a, i) => ({ actor: a, own: hands[i], id: openShift(a, { nozzleIds: hands[i].map((x) => x.id), openingCash: Rs(2000) }) }));
for (const s of open) bills(s.actor, s.id, s.own);
clock = null;
const arrived = preorder(customers[0], 1000, nextSlot(0));
preorder(customers[1], 300, nextSlot(2));
preorder(customers[2], 2500, nextSlot(1), 'credit', 'Please keep the bill ready');
const later = preorder(customers[3], 1500, nextSlot(3));
orders.acceptOrder(manager, arrived);
orders.acceptOrder(manager, later);
orders.markArrived(customers[0].user, arrived);
run('DELETE FROM notifications');
globalThis.Date = RealDate;

console.log(`
Demo ready. The password for every demo sign-in is ${PASSWORD}
  Owner      9000000001
  Manager    9000000002
  Attendant  9000000003
  Customer   9000000005
`);
if (!process.argv.includes('--seed-only')) await import('../server.js');
else db.close();
