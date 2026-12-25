import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Each test file runs in its own process with its own throwaway database.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bunk-test-'));
Object.assign(process.env, { NODE_ENV: 'test', DATA_DIR: dir, TZ: 'Asia/Kolkata', SETUP_CODE: 'TESTCODE', DB_PATH: path.join(dir, 'test.db'), BACKUP_DIR: path.join(dir, 'backups') });

const { createApp } = await import('../src/app.js');
export const database = await import('../src/db.js');
const { disconnect } = await import('../src/lib/events.js');

const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
export const base = `http://127.0.0.1:${server.address().port}`;

export function cleanUp() {
  disconnect(() => true);
  server.closeAllConnections();
  server.close();
  database.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

/** A browser-like client: keeps its session cookie. */
export function client() {
  let cookie = '';
  const request = async (method, url, body, headers = {}) => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    const isJson = res.headers.get('content-type')?.includes('json');
    return { status: res.status, body: isJson ? JSON.parse(text) : text, headers: res.headers };
  };
  return {
    get: (url, headers) => request('GET', url, undefined, headers),
    post: (url, body = {}, headers) => request('POST', url, body, headers),
    put: (url, body) => request('PUT', url, body),
    patch: (url, body) => request('PATCH', url, body),
    delete: (url) => request('DELETE', url),
  };
}

export const L = (litres) => Math.round(litres * 1000);
export const Rs = (rupees) => Math.round(rupees * 100);

export const bunk = {
  name: 'Test Bunk', address: '1 Main Road', city: 'Coimbatore', phone: '0422 123456', upiId: 'bunk@okaxis',
  open24: true, openTime: '06:00', closeTime: '22:00', services: ['Air'],
};

const PASSWORD = 'correct horse';

/** Sets the bunk up with petrol at Rs 100 (two nozzles) and diesel at Rs 90 (one). */
export async function setUpBunk() {
  const owner = client();
  const res = await owner.post('/setup', {
    code: 'testcode', owner: { name: 'Owner', phone: '9000000001', password: PASSWORD }, bunk,
    fuels: [
      { name: 'Petrol', unit: 'L', price: Rs(100), color: '#2f855a', tankCapacity: L(10_000), stock: L(5000), nozzles: 2 },
      { name: 'Diesel', unit: 'L', price: Rs(90), color: '#b7791f', tankCapacity: L(10_000), stock: L(4000), nozzles: 1 },
    ],
  });
  if (res.status !== 201) throw new Error(`Setup failed: ${JSON.stringify(res.body)}`);
  const { body: gear } = await owner.get('/equipment');
  const byName = (list) => Object.fromEntries(list.map((x) => [x.name, x]));
  return { owner, fuels: byName(gear.fuels), tanks: byName(gear.tanks), nozzles: byName(gear.nozzles) };
}

let nextPhone = 9000000100;
export async function addStaff(owner, role, name) {
  const phone = String(nextPhone++);
  const { body } = await owner.post('/users', { name, phone, role });
  const staff = client();
  await staff.post('/auth/login', { phone, password: body.temporaryPassword });
  await staff.post('/auth/password', { current: body.temporaryPassword, password: PASSWORD });
  return Object.assign(staff, { id: body.id, phone });
}

export async function addCustomer(name, fuelId, regNo = 'TN37AB1234') {
  const phone = String(nextPhone++);
  const customer = client();
  await customer.post('/auth/register', { name, phone, password: PASSWORD });
  const { body } = await customer.post('/my/vehicles', { regNo, type: 'car', fuelId });
  const me = await customer.get('/auth/me');
  return Object.assign(customer, { id: me.body.user.id, phone, vehicleId: body.id });
}

export async function firstSlot(customer) {
  const { dateKey, addDays } = await import('../src/lib/time.js');
  for (const day of [dateKey(), addDays(dateKey(), 1)]) {
    const { body } = await customer.get(`/my/slots?date=${day}`);
    const slot = body.find((s) => s.left > 0);
    if (slot) return slot.start;
  }
  throw new Error('No slot is free');
}
