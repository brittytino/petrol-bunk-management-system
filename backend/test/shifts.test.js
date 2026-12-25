import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { L, Rs, addStaff, cleanUp, database, setUpBunk } from './helpers.js';
import { addDays, dateKey } from '../src/lib/time.js';

after(cleanUp);

let owner; let fuels; let tanks; let nozzles; let arun; let bala;
const level = async (name) => (await owner.get('/stock/tanks')).body.find((t) => t.name === name);

before(async () => {
  ({ owner, fuels, tanks, nozzles } = await setUpBunk());
  arun = await addStaff(owner, 'attendant', 'Arun');
  bala = await addStaff(owner, 'attendant', 'Bala');
});

describe('a full shift, with a price change part way through', () => {
  let shift; let account; let oil;

  test('opens with meters carried over, and a nozzle can only be in one shift', async () => {
    const res = await arun.post('/shifts', { nozzleIds: [nozzles['Nozzle 1'].id, nozzles['Nozzle 3'].id], openingCash: Rs(500) });
    assert.equal(res.status, 201);
    shift = res.body;
    assert.deepEqual(shift.nozzles.map((n) => n.opening), [0, 0]);
    const clash = await bala.post('/shifts', { nozzleIds: [nozzles['Nozzle 1'].id], openingCash: 0 });
    assert.equal(clash.status, 409);
    assert.match(clash.body.message, /Arun/);
    assert.equal((await arun.post('/shifts', { nozzleIds: [], openingCash: 0 })).status, 409, 'one open shift each');
  });

  test('bills by amount or quantity, for fuel and products', async () => {
    const byAmount = await arun.post('/sales', { items: [{ kind: 'fuel', nozzleId: nozzles['Nozzle 1'].id, amount: Rs(500) }], payMode: 'cash' });
    assert.equal(byAmount.body.items[0].qty, L(5));
    assert.match(byAmount.body.billNo, /^\d{4}-\d{2}\/00001$/);

    oil = (await owner.post('/products', { name: 'Engine oil 1L', unit: 'pc', hsn: '2710', gstRate: 18, price: Rs(472), cost: Rs(400), lowLevel: 1, stock: 3 })).body;
    const mixed = await arun.post('/sales', {
      items: [{ kind: 'fuel', nozzleId: nozzles['Nozzle 1'].id, qty: L(10) }, { kind: 'product', productId: oil.id, qty: 1 }], payMode: 'upi', vehicleReg: 'tn 37 x 1',
    });
    assert.equal(mixed.body.total, Rs(1472));
    assert.equal(mixed.body.vehicleReg, 'TN37X1');
    assert.equal((await arun.post('/sales', { items: [{ kind: 'product', productId: oil.id, qty: 3 }], payMode: 'cash' })).status, 409, 'only 2 left');
    assert.equal((await owner.get('/products')).body[0].stock, 2, 'a refused bill takes no stock');
  });

  test('live stock falls with each bill; book stock waits for the meters', async () => {
    const tank = await level('Petrol tank');
    assert.equal(tank.level, L(4985));
    assert.equal(tank.stock, L(5000));
  });

  test('credit sales stop at the limit', async () => {
    account = (await owner.post('/credit', { name: 'Sri Transports', vehicles: ['TN 38 C 4321'], creditLimit: Rs(2000) })).body;
    const sell = (qty) => arun.post('/sales', { items: [{ kind: 'fuel', nozzleId: nozzles['Nozzle 3'].id, qty }], payMode: 'credit', creditAccountId: account.id, vehicleReg: 'TN38C4321' });
    assert.equal((await sell(L(20))).status, 201); // Rs 1800
    const over = await sell(L(3)); // Rs 270 more would pass 2000
    assert.equal(over.status, 409);
    assert.match(over.body.message, /₹200\.00 of credit left/);
    assert.equal((await owner.get(`/credit/${account.id}`)).body.balance, Rs(1800));
  });

  test('a khata payment and an expense go against the shift', async () => {
    assert.equal((await arun.post(`/credit/${account.id}/payments`, { amount: Rs(300), payMode: 'cash' })).status, 201);
    assert.equal((await arun.post('/cash', { kind: 'expense', category: 'Tea', amount: Rs(50) })).status, 201);
    assert.equal((await arun.post('/cash', { kind: 'deposit', category: 'Bank', amount: Rs(50) })).status, 400);
  });

  test('a price change needs the meters of running nozzles', async () => {
    const url = `/fuels/${fuels.Petrol.id}/price`;
    assert.equal((await arun.post(url, { price: Rs(102) })).status, 403);
    const missing = await owner.post(url, { price: Rs(102) });
    assert.equal(missing.status, 409);
    assert.equal(missing.body.code, 'READINGS_REQUIRED');
    assert.equal((await owner.post(url, { price: Rs(102), readings: [{ nozzleId: nozzles['Nozzle 1'].id, reading: L(40) }] })).status, 200);
    const after = await arun.post('/sales', { items: [{ kind: 'fuel', nozzleId: nozzles['Nozzle 1'].id, amount: Rs(204) }], payMode: 'card' });
    assert.equal(after.body.items[0].rate, Rs(102));
    assert.equal(after.body.items[0].qty, L(2));
  });

  test('a dip cannot rewrite the book while the tank is in use', async () => {
    const input = { tankId: tanks['Petrol tank'].id, measured: L(4900), adjust: true };
    assert.equal((await owner.post('/stock/dips', input)).status, 409);
  });

  test('bad closing readings are refused with the reason', async () => {
    const close = (n1, n3) => arun.post(`/shifts/${shift.id}/preview`, {
      readings: [{ nozzleId: nozzles['Nozzle 1'].id, closing: n1 }, { nozzleId: nozzles['Nozzle 3'].id, closing: n3 }], cashCounted: 0,
    });
    assert.match((await close(L(39), L(20))).body.message, /below the opening/);
    assert.match((await close(L(60), L(10))).body.message, /bills add up to 20 L but the meter shows 10 L/);
    assert.equal((await bala.post(`/shifts/${shift.id}/preview`, { readings: [], cashCounted: 0 })).status, 403);
  });

  test('closing reconciles cash to the paisa', async () => {
    const input = {
      readings: [
        { nozzleId: nozzles['Nozzle 1'].id, closing: L(65), testQty: L(5) }, // 40 L at 100, then 25 - 5 test = 20 L at 102
        { nozzleId: nozzles['Nozzle 3'].id, closing: L(50), testQty: 0 }, // 50 L at 90
      ],
      cashCounted: Rs(7000), note: 'Quiet morning',
    };
    // Fuel     40*100 + 20*102 + 50*90 = 4000 + 2040 + 4500 = 10540
    // Products 472; khata received 300; credit 1800; UPI 1472; card 204; tea 50; float 500
    // Expected 500 + 10540 + 472 + 300 - 1800 - 1472 - 204 - 50 = 8286
    const preview = (await arun.post(`/shifts/${shift.id}/preview`, input)).body;
    assert.equal(preview.fuelValue, Rs(10540));
    assert.equal(preview.expectedCash, Rs(8286));
    assert.equal(preview.difference, Rs(-1286));

    assert.equal((await arun.post(`/shifts/${shift.id}/close`, { ...input, expectedCash: Rs(1) })).body.code, 'STALE_PREVIEW');
    const closed = await arun.post(`/shifts/${shift.id}/close`, { ...input, cashCounted: Rs(8286), expectedCash: Rs(8286) });
    assert.equal(closed.status, 200);
    assert.equal(closed.body.difference, 0);
    assert.equal((await arun.post(`/shifts/${shift.id}/close`, input)).status, 409, 'cannot close twice');
  });

  test('stock follows the meters, not the bills, and test fuel goes back in the tank', async () => {
    assert.equal((await level('Petrol tank')).stock, L(4940));
    assert.equal((await level('Diesel tank')).stock, L(3950));
    assert.equal((await level('Petrol tank')).level, L(4940));
    const { body } = await owner.get('/equipment');
    assert.equal(body.nozzles.find((n) => n.name === 'Nozzle 1').meter, L(65));
  });

  test('bills in a closed shift are final', async () => {
    const { rows } = (await owner.get(`/sales?shiftId=${shift.id}`)).body;
    assert.equal((await owner.post(`/sales/${rows[0].id}/void`, { reason: 'Mistake' })).status, 409);
  });

  test('reports agree with the shift', async () => {
    const { today, cashInHand, creditOutstanding } = (await owner.get('/reports/dashboard')).body;
    assert.equal(today.fuels[fuels.Petrol.id].qty, L(60));
    assert.equal(today.sales, Rs(10540 + 472));
    assert.equal(today.credit, Rs(1800));
    assert.equal(today.cash + today.upi + today.card + today.credit, today.sales + today.receipts);
    assert.equal(today.productMargin, Rs(72));
    assert.equal(creditOutstanding, Rs(1500));
    assert.equal(cashInHand, Rs(8286 - 500), 'the float came out of office cash');

    const { days } = (await owner.get(`/reports/stock?tankId=${tanks['Petrol tank'].id}&from=${dateKey()}&to=${dateKey()}`)).body;
    assert.deepEqual([days[0].opening, days[0].sold, days[0].closing], [L(5000), L(60), L(4940)]);

    const [gst] = (await owner.get('/reports/gst')).body;
    assert.deepEqual([gst.taxable, gst.cgst, gst.sgst], [Rs(400), Rs(36), Rs(36)]);

    const day = (await owner.get(`/reports/day?date=${dateKey()}`)).body;
    assert.equal(day.nozzles.length, 3, 'nozzle 1 has a row per price');
    assert.equal(day.credit.length, 2);
  });
});

describe('stock', () => {
  test('deliveries add stock and dips correct it, keeping the variation', async () => {
    const tankId = tanks['Petrol tank'].id;
    const delivery = await owner.post('/stock/deliveries', { tankId, qty: L(2000), invoiceQty: L(2010), invoiceNo: 'INV-1', amount: Rs(190000) });
    assert.equal(delivery.status, 201);
    assert.equal((await owner.post('/stock/deliveries', { tankId, qty: L(20_000) })).status, 400);
    const dip = await owner.post('/stock/dips', { tankId, measured: L(6930), adjust: true });
    assert.equal(dip.body.variance, L(-10));
    const tank = await level('Petrol tank');
    assert.equal(tank.stock, L(6930));
    const { days } = (await owner.get(`/reports/stock?tankId=${tankId}&from=${addDays(dateKey(), -1)}&to=${dateKey()}`)).body;
    assert.equal(days[0].closing, 0);
    assert.deepEqual([days[1].received, days[1].corrected, days[1].closing], [L(2000), L(-10), L(6930)]);
  });

  test('every tank balance equals the sum of its movements', () => {
    const rows = database.sql('SELECT t.name, t.stock, (SELECT SUM(qty) FROM tank_movements m WHERE m.tank_id = t.id) AS moved FROM tanks t').all();
    for (const r of rows) assert.equal(r.stock, r.moved, r.name);
    for (const p of database.sql('SELECT p.stock, (SELECT SUM(qty) FROM product_movements m WHERE m.product_id = p.id) AS moved FROM products p').all()) assert.equal(p.stock, p.moved);
    for (const a of database.sql('SELECT a.balance, (SELECT SUM(amount) FROM ledger_entries l WHERE l.credit_account_id = a.id) AS moved FROM credit_accounts a').all()) assert.equal(a.balance, a.moved);
  });
});

describe('cancelling a bill in an open shift', () => {
  test('returns stock and credit', async () => {
    await bala.post('/shifts', { nozzleIds: [nozzles['Nozzle 2'].id], openingCash: 0 });
    const [product] = (await owner.get('/products')).body;
    const [account] = (await owner.get('/credit')).body;
    const { body: sale } = await bala.post('/sales', { items: [{ kind: 'product', productId: product.id, qty: 1 }], payMode: 'credit', creditAccountId: account.id });
    assert.equal((await bala.post(`/sales/${sale.id}/void`, { reason: 'x' })).status, 403, 'attendants cannot cancel bills');
    assert.equal((await owner.post(`/sales/${sale.id}/void`, { reason: 'Wrong item' })).status, 200);
    assert.equal((await owner.get('/products')).body[0].stock, product.stock);
    assert.equal((await owner.get('/credit')).body[0].balance, account.balance);
    assert.equal((await owner.post(`/sales/${sale.id}/void`, { reason: 'Again' })).status, 409);
  });
});
