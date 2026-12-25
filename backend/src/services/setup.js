import crypto from 'node:crypto';
import { run, tx, value } from '../db.js';
import { conflict, forbidden } from '../lib/errors.js';
import { hashPassword } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { dateKey, now } from '../lib/time.js';
import { isSetUp, saveSetting } from './settings.js';
import { moveTank } from './stock.js';

// Shown only in the server log, so whoever finds a fresh install on the network
// first cannot claim it as theirs.
const setupCode = process.env.SETUP_CODE || crypto.randomBytes(4).toString('hex').toUpperCase();
export const getSetupCode = () => setupCode;

export function addTank({ name, fuelId, capacity, deadStock = 0, lowLevel = 0, stock = 0 }) {
  const { lastInsertRowid } = run(
    'INSERT INTO tanks (name, fuel_id, capacity, dead_stock, low_level) VALUES (?,?,?,?,?)', name, fuelId, capacity, deadStock, lowLevel);
  const tankId = Number(lastInsertRowid);
  moveTank(tankId, 'opening', stock, dateKey());
  return tankId;
}

export function addFuel({ name, unit = 'L', price, commission = 0, color = '#0b5d66' }, userId = null) {
  const sort = value('SELECT COALESCE(MAX(sort), 0) + 1 FROM fuels');
  const { lastInsertRowid } = run(
    'INSERT INTO fuels (name, unit, price, commission, color, sort) VALUES (?,?,?,?,?,?)', name, unit, price, commission, color, sort);
  const fuelId = Number(lastInsertRowid);
  run('INSERT INTO price_history (fuel_id, price, user_id, created_at) VALUES (?,?,?,?)', fuelId, price, userId, now());
  return fuelId;
}

export async function setUp(input, ip) {
  const given = Buffer.from(input.code.trim().toUpperCase());
  const actual = Buffer.from(setupCode.toUpperCase());
  if (given.length !== actual.length || !crypto.timingSafeEqual(given, actual)) {
    throw forbidden('That setup code is not right. It is printed in the server log.');
  }
  const hash = await hashPassword(input.owner.password);
  return tx(() => {
    if (isSetUp()) throw conflict('This bunk is already set up.');
    const { lastInsertRowid } = run(
      "INSERT INTO users (role, name, phone, email, password_hash, created_at) VALUES ('owner',?,?,?,?,?)",
      input.owner.name, input.owner.phone, input.bunk.email, hash, now());
    const ownerId = Number(lastInsertRowid);
    saveSetting('bunk', input.bunk);
    let nozzleNo = 1;
    for (const fuel of input.fuels) {
      const fuelId = addFuel(fuel, ownerId);
      const tankId = addTank({
        name: `${fuel.name} tank`, fuelId, capacity: fuel.tankCapacity, stock: fuel.stock,
        deadStock: Math.round(fuel.tankCapacity * 0.03), lowLevel: Math.round(fuel.tankCapacity * 0.15),
      });
      for (let i = 0; i < fuel.nozzles; i += 1) run('INSERT INTO nozzles (name, tank_id) VALUES (?,?)', `Nozzle ${nozzleNo++}`, tankId);
    }
    audit({ id: ownerId, ip }, 'setup.complete', { bunk: input.bunk.name });
    return { id: ownerId, role: 'owner' };
  });
}
