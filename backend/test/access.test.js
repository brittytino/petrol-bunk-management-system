import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { addCustomer, addStaff, base, bunk, cleanUp, client, database, setUpBunk } from './helpers.js';

after(cleanUp);

describe('first run', () => {
  test('nothing but setup works, and only with the right code', async () => {
    const visitor = client();
    assert.deepEqual((await visitor.get('/shop')).body.setupRequired, true);
    assert.equal((await visitor.post('/auth/register', { name: 'A', phone: '9000000009', password: 'long enough' })).status, 409);
    const input = {
      code: 'WRONG', owner: { name: 'X', phone: '9000000001', password: 'long enough' }, bunk,
      fuels: [{ name: 'Petrol', unit: 'L', price: 1, color: '#000000', tankCapacity: 1, stock: 0, nozzles: 1 }],
    };
    assert.equal((await visitor.post('/setup', input)).status, 403);
    assert.equal((await visitor.get('/shop')).body.setupRequired, true);
  });
});

describe('accounts and roles', () => {
  let owner; let fuels; let manager; let attendant; let customer;
  before(async () => {
    ({ owner, fuels } = await setUpBunk());
    manager = await addStaff(owner, 'manager', 'Mani');
    attendant = await addStaff(owner, 'attendant', 'Arun');
    customer = await addCustomer('Kavya', fuels.Petrol.id);
  });

  test('setup cannot be run twice', async () => {
    const res = await client().post('/setup', {
      code: 'TESTCODE', owner: { name: 'Thief', phone: '9000000002', password: 'long enough' }, bunk,
      fuels: [{ name: 'X', unit: 'L', price: 1, color: '#000000', tankCapacity: 1, stock: 0, nozzles: 1 }],
    });
    assert.equal(res.status, 409);
  });

  test('signing up can never create a staff account', async () => {
    const sneaky = client();
    await sneaky.post('/auth/register', { name: 'Sneaky', phone: '9111111111', password: 'long enough', role: 'owner' });
    assert.equal((await sneaky.get('/auth/me')).body.user.role, 'customer');
    assert.equal((await sneaky.get('/users?type=staff')).status, 403);
  });

  test('each role reaches only its own area', async () => {
    const visitor = client();
    const cases = [
      // path, visitor, customer, attendant, manager, owner
      ['/my/vehicles', 401, 200, 403, 403, 403],
      ['/orders/queue', 401, 403, 200, 200, 200],
      ['/counter', 401, 403, 200, 200, 200],
      ['/credit', 401, 403, 403, 200, 200],
      ['/reports/dashboard', 401, 403, 403, 200, 200],
      ['/reports/summary?format=csv', 401, 403, 403, 200, 200],
      ['/users?type=staff', 401, 403, 403, 200, 200],
      ['/settings', 401, 403, 403, 403, 200],
      ['/system', 401, 403, 403, 403, 200],
      ['/system/audit', 401, 403, 403, 403, 200],
    ];
    for (const [path, ...expected] of cases) {
      const actual = [];
      for (const who of [visitor, customer, attendant, manager, owner]) actual.push((await who.get(path)).status);
      assert.deepEqual(actual, expected, path);
    }
  });

  test('managers cannot promote anyone or touch the owner', async () => {
    const staff = (await owner.get('/users?type=staff')).body;
    const ownerId = staff.find((u) => u.role === 'owner').id;
    assert.equal((await manager.post('/users', { name: 'Pal', phone: '9222222222', role: 'manager' })).status, 403);
    assert.equal((await manager.patch(`/users/${attendant.id}`, { role: 'manager' })).status, 403);
    assert.equal((await manager.post(`/users/${ownerId}/reset-password`)).status, 403);
    assert.equal((await manager.patch(`/users/${ownerId}`, { active: false })).status, 403);
    assert.equal((await owner.patch(`/users/${ownerId}`, { active: false })).status, 400);
  });

  test('a temporary password must be changed before anything else', async () => {
    const { body } = await owner.post('/users', { name: 'New', phone: '9333333333', role: 'attendant' });
    const fresh = client();
    await fresh.post('/auth/login', { phone: '+91 93333 33333', password: body.temporaryPassword });
    const blocked = await fresh.get('/counter');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'PASSWORD_CHANGE_REQUIRED');
    assert.equal((await fresh.post('/auth/password', { current: body.temporaryPassword, password: 'my own secret' })).status, 200);
    assert.equal((await fresh.get('/counter')).status, 200);
  });

  test('disabling an account ends its sessions at once', async () => {
    const leaver = await addStaff(owner, 'attendant', 'Leaver');
    assert.equal((await leaver.get('/counter')).status, 200);
    await owner.patch(`/users/${leaver.id}`, { active: false });
    assert.equal((await leaver.get('/counter')).status, 401);
    assert.equal((await client().post('/auth/login', { phone: leaver.phone, password: 'correct horse' })).status, 403);
  });

  test('customers cannot see or change each other\'s vehicles', async () => {
    const other = await addCustomer('Other', fuels.Petrol.id, 'KA01Z9999');
    assert.equal((await other.delete(`/my/vehicles/${customer.vehicleId}`)).status, 404);
    assert.equal((await other.put(`/my/vehicles/${customer.vehicleId}`, { regNo: 'KA01Z0000', type: 'car', fuelId: fuels.Petrol.id })).status, 404);
  });

  test('passwords and session tokens are never stored in the clear', async () => {
    const { password_hash: hash } = database.sql('SELECT password_hash FROM users WHERE phone = ?').get(customer.phone);
    assert.match(hash, /^\$2[aby]\$/);
    const login = await client().post('/auth/login', { phone: customer.phone, password: 'correct horse' });
    const setCookie = login.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const token = setCookie.split(';')[0].split('=')[1];
    assert.equal(database.sql('SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?').get(token).n, 0);
  });

  test('writes from another site are refused', async () => {
    assert.equal((await owner.post('/system/backups', {}, { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await owner.post('/system/backups', {}, { Origin: 'null' })).status, 403);
    assert.equal((await owner.post('/notifications/read', {}, { Origin: base })).status, 200);
  });

  test('the public endpoint leaks no stock levels or private data', async () => {
    const { body } = await client().get('/shop');
    assert.deepEqual(Object.keys(body.fuels[0]).sort(), ['available', 'color', 'id', 'name', 'price', 'priceSince', 'unit']);
    assert.equal(body.fuels[0].available, true);
  });

  test('server errors do not expose internals', async () => {
    const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { message: 'The request was not valid JSON.' });
  });
});
