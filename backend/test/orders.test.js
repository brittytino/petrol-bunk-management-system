import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { L, Rs, addCustomer, addStaff, base, cleanUp, client, database, firstSlot, setUpBunk } from './helpers.js';
import { expireOrders, isOpenNow, listSlots } from '../src/services/orders.js';
import { dateKey } from '../src/lib/time.js';

after(cleanUp);

let owner; let fuels; let nozzles; let arun; let kavya; let rules;
const setRules = (patch) => owner.put('/settings/preorder', { ...rules, ...patch });
const place = async (who, extra = {}) => who.post('/my/orders', {
  vehicleId: who.vehicleId, fuelId: fuels.Petrol.id, qty: L(20), payMode: 'cash', slotStart: await firstSlot(who), ...extra,
});

before(async () => {
  ({ owner, fuels, nozzles } = await setUpBunk());
  rules = (await owner.get('/settings')).body.preorder;
  arun = await addStaff(owner, 'attendant', 'Arun');
  await arun.post('/shifts', { nozzleIds: Object.values(nozzles).map((n) => n.id), openingCash: 0 });
  kavya = await addCustomer('Kavya Raman', fuels.Petrol.id);
});

describe('a pre-order from start to finish', () => {
  let order;

  test('is placed at the current price and waits for approval', async () => {
    const res = await place(kavya, { qty: undefined, amount: Rs(1000) });
    assert.equal(res.status, 201);
    order = res.body;
    assert.equal(order.status, 'pending');
    assert.equal(order.qty, L(10));
    assert.match(order.pickupCode, /^\d{4}$/);
  });

  test('is invisible to other customers, and its code is hidden from attendants', async () => {
    const other = await addCustomer('Other', fuels.Petrol.id, 'KL07B2222');
    assert.equal((await other.get(`/my/orders/${order.id}`)).status, 404);
    assert.equal((await other.post(`/my/orders/${order.id}/cancel`)).status, 404);
    const [queued] = (await arun.get('/orders/queue')).body;
    assert.equal(queued.id, order.id);
    assert.equal('pickupCode' in queued, false);
    assert.equal('pickupCode' in (await arun.get(`/orders/${order.id}`)).body, false);
  });

  test('cannot be checked in or filled until it is accepted', async () => {
    assert.equal((await kavya.post(`/my/orders/${order.id}/arrive`)).status, 409);
    const fill = { code: order.pickupCode, nozzleId: nozzles['Nozzle 1'].id, amount: Rs(1000), payMode: 'cash' };
    assert.equal((await arun.post(`/orders/${order.id}/complete`, fill)).status, 409);
    assert.equal((await arun.post(`/orders/${order.id}/accept`)).status, 200);
    assert.equal((await arun.post(`/orders/${order.id}/accept`)).status, 409);
    const { items } = (await kavya.get('/notifications')).body;
    assert.equal(items[0].title, 'Pre-order confirmed');
    assert.equal((await kavya.post(`/my/orders/${order.id}/arrive`)).status, 200);
  });

  test('needs the right code and the right fuel, and makes a bill', async () => {
    const wrongCode = String((Number(order.pickupCode) + 1) % 10_000).padStart(4, '0');
    const fill = (patch) => arun.post(`/orders/${order.id}/complete`, { code: order.pickupCode, nozzleId: nozzles['Nozzle 1'].id, amount: Rs(1000), payMode: 'upi', ...patch });
    assert.equal((await fill({ code: wrongCode })).status, 400);
    assert.match((await fill({ nozzleId: nozzles['Nozzle 3'].id })).body.message, /Petrol nozzle/);
    assert.equal((await fill({ payMode: 'credit' })).status, 400);
    const found = await arun.get(`/orders/by-code/${order.pickupCode}`);
    assert.equal(found.body.id, order.id);
    const done = await fill();
    assert.equal(done.status, 200);
    assert.equal((await fill()).status, 409, 'cannot be filled twice');

    const bill = (await kavya.get(`/my/orders/${order.id}/bill`)).body;
    assert.equal(bill.total, Rs(1000));
    assert.equal(bill.vehicleReg, 'TN37AB1234');
  });

  test('can be rated once, and shows on the public page by first name', async () => {
    const rate = () => kavya.post(`/my/orders/${order.id}/rating`, { rating: 5, review: 'No queue' });
    assert.equal((await rate()).status, 200);
    assert.equal((await rate()).status, 409);
    let shop = (await client().get('/shop')).body;
    assert.deepEqual([shop.rating.average, shop.reviews[0].name], [5, 'Kavya']);
    await owner.post(`/orders/${order.id}/review`, { hidden: true });
    shop = (await client().get('/shop')).body;
    assert.equal(shop.reviews.length, 0);
  });

  test('cancelling its bill reopens it so it can be billed again', async () => {
    const { saleId } = (await kavya.get(`/my/orders/${order.id}`)).body;
    assert.equal((await owner.post(`/sales/${saleId}/void`, { reason: 'Wrong nozzle' })).status, 200);
    assert.equal((await kavya.get(`/my/orders/${order.id}`)).body.status, 'arrived');
    const again = await arun.post(`/orders/${order.id}/complete`, { code: order.pickupCode, nozzleId: nozzles['Nozzle 2'].id, amount: Rs(1000), payMode: 'cash' });
    assert.equal(again.status, 200);
  });
});

describe('ordering rules', () => {
  test('limits, vehicle, tank size and slot are all checked by the server', async () => {
    assert.match((await place(kavya, { qty: L(0.5) })).body.message, /smallest/);
    assert.match((await place(kavya, { qty: L(500) })).body.message, /largest/);
    assert.equal((await place(kavya, { vehicleId: 9999 })).status, 404);
    assert.match((await place(kavya, { slotStart: '2020-01-01T00:00:00.000Z' })).body.message, /no longer available/);
    assert.match((await place(kavya, { payMode: 'credit' })).body.message, /no credit/);
    assert.equal((await place(kavya, { qty: L(5), amount: Rs(5) })).status, 400);
    const small = (await kavya.post('/my/vehicles', { regNo: 'TN37Z1', type: 'bike', fuelId: fuels.Petrol.id, tankCapacity: L(12) })).body.id;
    assert.match((await place(kavya, { vehicleId: small, qty: L(13) })).body.message, /12 L tank/);
  });

  test('a slot takes only as many orders as the bunk allows', async () => {
    await setRules({ slotCapacity: 1 });
    const slotStart = (await kavya.get(`/my/slots?date=${dateKey()}`)).body.find((s) => s.left > 0)?.start ?? await firstSlot(kavya);
    const first = await place(kavya, { slotStart });
    assert.equal(first.status, 201);
    assert.match((await place(kavya, { slotStart })).body.message, /filled up/);
    await kavya.post(`/my/orders/${first.body.id}/cancel`);
    const retry = await place(kavya, { slotStart });
    assert.equal(retry.status, 201, 'cancelling frees the slot');
    await kavya.post(`/my/orders/${retry.body.id}/cancel`);
    await setRules({});
  });

  test('fuel already promised cannot be promised again', async () => {
    // 5000 L in the tank, 300 L dead stock, 10 L billed: 4690 L to promise.
    await setRules({ maxQty: L(10_000) });
    const big = await place(kavya, { qty: L(4000) });
    assert.equal(big.status, 201);
    const second = await place(kavya, { qty: L(1000) });
    assert.equal(second.status, 409);
    assert.match(second.body.message, /Only 690 L/);
    await kavya.post(`/my/orders/${big.body.id}/cancel`);
    const freed = await place(kavya, { qty: L(1000) });
    assert.equal(freed.status, 201);
    await kavya.post(`/my/orders/${freed.body.id}/cancel`);
    await setRules({});
  });

  test('pausing pre-orders stops new ones; auto-accept skips the wait', async () => {
    await setRules({ enabled: false });
    assert.match((await place(kavya)).body.message, /paused/);
    await setRules({ autoAccept: true, maxActive: 1 });
    const { body } = await place(kavya);
    assert.equal(body.status, 'accepted');
    assert.match((await place(kavya)).body.message, /1 open pre-orders/);
    await setRules({});
    assert.equal((await arun.post(`/orders/${body.id}/reject`, {})).status, 400, 'a reason is required');
    assert.equal((await arun.post(`/orders/${body.id}/reject`, { reason: 'Pump under repair' })).status, 200);
    assert.equal((await kavya.get(`/my/orders/${body.id}`)).body.reason, 'Pump under repair');
  });

  test('no-shows expire after the grace period and release their fuel', async () => {
    const { body } = await place(kavya);
    assert.equal(expireOrders(), 0);
    database.run('UPDATE orders SET slot_end = ? WHERE id = ?', new Date(Date.now() - 61 * 60_000).toISOString(), body.id);
    assert.equal(expireOrders(), 1);
    assert.equal((await kavya.get(`/my/orders/${body.id}`)).body.status, 'expired');
  });
});

describe('credit customers', () => {
  test('can pre-order on their linked khata and see their own ledger', async () => {
    const account = (await owner.post('/credit', { name: 'Kavya Travels', vehicles: [], creditLimit: Rs(5000) })).body;
    assert.equal((await kavya.get('/my/khata')).body, null);
    await owner.patch(`/users/${kavya.id}`, { creditAccountId: account.id });
    const { body } = await place(kavya, { payMode: 'credit' });
    await arun.post(`/orders/${body.id}/accept`);
    const done = await arun.post(`/orders/${body.id}/complete`, { code: body.pickupCode, nozzleId: nozzles['Nozzle 1'].id, qty: L(20), payMode: 'credit' });
    assert.equal(done.status, 200);
    const khata = (await kavya.get('/my/khata')).body;
    assert.equal(khata.balance, Rs(2000));
    assert.match(khata.entries[0].note, /TN37AB1234: Petrol 20 L/);
  });
});

describe('opening hours', () => {
  const bunk = { open24: false, openTime: '18:00', closeTime: '02:00' };
  test('a bunk that closes after midnight is open on both sides of it', () => {
    assert.equal(isOpenNow(bunk, new Date(2026, 0, 10, 19, 0)), true);
    assert.equal(isOpenNow(bunk, new Date(2026, 0, 11, 1, 30)), true);
    assert.equal(isOpenNow(bunk, new Date(2026, 0, 11, 2, 0)), false);
    assert.equal(isOpenNow(bunk, new Date(2026, 0, 11, 12, 0)), false);
  });
  test('slots never start in the past or beyond the booking window', () => {
    assert.ok(listSlots(dateKey()).every((s) => Date.parse(s.end) > Date.now()));
    assert.deepEqual(listSlots('2020-01-01'), []);
    assert.deepEqual(listSlots('2099-01-01'), []);
  });
});

describe('live updates', () => {
  test('staff hear about a new order; customers hear only about their own', async () => {
    const listen = async (who) => {
      const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: who.phone, password: 'correct horse' }) });
      const res = await fetch(`${base}/api/events`, { headers: { Cookie: login.headers.get('set-cookie').split(';')[0] } });
      assert.match(res.headers.get('content-type'), /text\/event-stream/);
      let text = '';
      (async () => { for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) text += chunk; })().catch(() => {});
      return () => text;
    };
    const stranger = await addCustomer('Stranger', fuels.Petrol.id, 'AP09C1111');
    const [staffText, strangerText] = [await listen(arun), await listen(stranger)];
    await place(kavya);
    await new Promise((r) => setTimeout(r, 150));
    assert.match(staffText(), /order-new/);
    assert.doesNotMatch(strangerText(), /order/);
  });
});
