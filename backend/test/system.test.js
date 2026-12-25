import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { Rs, addCustomer, cleanUp, client, database, setUpBunk } from './helpers.js';
import { config } from '../src/config.js';

let owner; let fuels;
before(async () => { ({ owner, fuels } = await setUpBunk()); });
after(cleanUp);

test('a backup is a complete, openable database, and old ones are pruned', async () => {
  await addCustomer('In Backup', fuels.Petrol.id);
  const { body } = await owner.post('/system/backups');
  const copy = new Database(path.join(config.backupDir, body.name), { readonly: true });
  assert.equal(copy.prepare("SELECT COUNT(*) AS n FROM users WHERE name = 'In Backup'").get().n, 1);
  assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
  copy.close();
  for (let i = 10; i < 40; i += 1) fs.writeFileSync(path.join(config.backupDir, `bunk-202001${i}-000000.db`), '');
  await new Promise((r) => setTimeout(r, 1100)); // names have one-second resolution
  await owner.post('/system/backups');
  const names = fs.readdirSync(config.backupDir);
  assert.equal(names.length, config.backupKeep, `a backup is one file, with nothing beside it: ${names}`);
  assert.ok(names.includes(body.name));
});

test('backup downloads cannot reach other files', async () => {
  for (const name of ['..%2Ftest.db', '%2e%2e%2f%2e%2e%2fetc%2fpasswd', 'nope.db']) assert.equal((await owner.get(`/system/backups/${name}`)).status, 404);
  assert.equal((await client().get('/system/backups/x')).status, 401);
});

test('restore puts a backup back and keeps the replaced data', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bunk-restore-'));
  const env = { ...process.env, DATA_DIR: dir, DB_PATH: path.join(dir, 'bunk.db'), BACKUP_DIR: path.join(dir, 'backups') };
  const node = (...args) => execFileSync(process.execPath, args, { cwd: path.resolve(import.meta.dirname, '..'), env, encoding: 'utf8' });
  const { body } = await owner.post('/system/backups');
  node('scripts/restore.js', path.join(config.backupDir, body.name));
  const restored = new Database(path.join(dir, 'bunk.db'));
  restored.pragma('journal_mode = WAL'); // as the running server opens it
  assert.equal(restored.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner'").get().n, 1);
  // A second restore must refuse while something has the database open.
  assert.throws(() => node('scripts/restore.js', path.join(config.backupDir, body.name)), /Stop the server/);
  restored.close();
  node('scripts/restore.js', path.join(config.backupDir, body.name));
  assert.ok(fs.readdirSync(path.join(dir, 'backups')).some((f) => f.startsWith('before-restore-')));
  assert.throws(() => node('scripts/restore.js', path.resolve(import.meta.dirname, 'helpers.js')), /not a backup/);
  fs.rmSync(dir, { recursive: true });
});

test('CSV exports neutralise formulas in names people typed', async () => {
  const { body: account } = await owner.post('/credit', { name: 'Acme', vehicles: [], creditLimit: 0 });
  await owner.post(`/credit/${account.id}/adjustments`, { amount: Rs(10), note: '=HYPERLINK("http://evil")' });
  const { body, headers } = await owner.get(`/credit/${account.id}?format=csv`);
  assert.match(headers.get('content-disposition'), /attachment/);
  assert.match(body, /"'=HYPERLINK/);
  assert.match(body, /,10,/);
});

test('sales CSV has one row per day in the range', async () => {
  const { body } = await owner.get('/reports/summary?from=2026-01-01&to=2026-01-31&format=csv');
  assert.equal(body.trim().split('\r\n').length, 32);
  assert.equal((await owner.get('/reports/summary?from=2026-02-01&to=2026-01-01')).status, 400);
  assert.equal((await owner.get('/reports/summary?from=2000-01-01&to=2026-01-01')).status, 400);
});

test('customer messages reach a gateway webhook, signed', async () => {
  const http = await import('node:http');
  const crypto = await import('node:crypto');
  const { notifyUser } = await import('../src/services/notify.js');
  const customer = await addCustomer('Hook', fuels.Petrol.id, 'TN01H1');
  const received = new Promise((resolve) => {
    const hook = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; }).on('end', () => { res.end(); hook.close(); resolve({ body, signature: req.headers['x-signature'] }); });
    }).listen(0, '127.0.0.1', () => {
      Object.assign(config, { notifyWebhookUrl: `http://127.0.0.1:${hook.address().port}`, notifyWebhookSecret: 's3cret' });
      notifyUser(customer.id, { title: 'Hello', body: 'Ready' });
    });
  });
  const { body, signature } = await received;
  Object.assign(config, { notifyWebhookUrl: '', notifyWebhookSecret: '' });
  assert.equal(JSON.parse(body).to.phone, `+91${customer.phone}`);
  assert.equal(signature, crypto.createHmac('sha256', 's3cret').update(body).digest('hex'));
});

test('important changes are in the audit log', async () => {
  await owner.post(`/fuels/${fuels.Diesel.id}/price`, { price: Rs(91) });
  const [latest] = (await owner.get('/system/audit')).body;
  assert.equal(latest.action, 'price.change');
  assert.deepEqual(latest.detail, { fuel: 'Diesel', from: Rs(90), to: Rs(91) });
  assert.equal(database.value('SELECT COUNT(*) FROM price_history WHERE fuel_id = ?', fuels.Diesel.id), 2);
});
