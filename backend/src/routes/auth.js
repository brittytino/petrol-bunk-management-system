import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { one, run } from '../db.js';
import { HttpError, badRequest, conflict } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { checkPassword, endAllSessions, endSession, hashPassword, requireUser, startSession } from '../lib/auth.js';
import { now } from '../lib/time.js';
import { parse, password, phone, required, z } from '../lib/validate.js';
import { isSetUp } from '../services/settings.js';

export const router = Router();

const digits = (v) => String(v ?? '').replace(/\D/g, '').slice(-10);
const tooMany = { message: 'Too many attempts. Wait 15 minutes and try again.' };
// Everyone at the bunk may share one address, so the strict limit is per phone number.
const perPhone = rateLimit({
  windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, message: tooMany, skip: () => config.isTest,
  keyGenerator: (req) => digits(req.body?.phone) || ipKeyGenerator(req.ip),
});
const perAddress = rateLimit({ windowMs: 15 * 60_000, limit: 100, skipSuccessfulRequests: true, message: tooMany, skip: () => config.isTest });
const signUps = rateLimit({ windowMs: 60 * 60_000, limit: 40, message: tooMany, skip: () => config.isTest });

const email = z.union([z.literal(''), z.email('Enter a valid email address.')]).nullish().transform((v) => v || null);

router.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  const { ip, ...user } = req.user;
  res.json({ user });
});

router.post('/register', signUps, async (req, res) => {
  if (!isSetUp()) throw conflict('This bunk is not set up yet.');
  // Role is never read from the request: sign-up only creates customers.
  const input = parse(z.object({ name: required('Name', 80), phone, email, password }), req.body);
  if (one('SELECT id FROM users WHERE phone = ?', input.phone)) throw conflict('This mobile number already has an account. Sign in instead.');
  const { lastInsertRowid } = run(
    "INSERT INTO users (role, name, phone, email, password_hash, created_at) VALUES ('customer',?,?,?,?,?)",
    input.name, input.phone, input.email, await hashPassword(input.password), now());
  startSession(req, res, { id: Number(lastInsertRowid), role: 'customer' });
  res.status(201).json({ ok: true });
});

router.post('/login', perAddress, perPhone, async (req, res) => {
  const input = parse(z.object({ phone, password: required('Password', 200) }), req.body);
  const user = one('SELECT * FROM users WHERE phone = ?', input.phone);
  if (!(await checkPassword(input.password, user?.passwordHash))) throw new HttpError(401, 'Mobile number or password is wrong.');
  if (!user.active) throw new HttpError(403, 'This account is disabled. Ask at the bunk.');
  startSession(req, res, user);
  if (user.role !== 'customer') audit({ id: user.id, ip: req.ip }, 'login');
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

// Reachable while a password change is pending, so it checks the session itself.
router.post('/password', perAddress, async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Sign in to continue.');
  const input = parse(z.object({ current: required('Current password', 200), password }), req.body);
  const { passwordHash } = one('SELECT password_hash FROM users WHERE id = ?', req.user.id);
  if (!(await checkPassword(input.current, passwordHash))) throw badRequest('Your current password is wrong.');
  if (input.current === input.password) throw badRequest('Choose a password you have not used before.');
  run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', await hashPassword(input.password), req.user.id);
  endAllSessions(req.user.id, req.sessionToken);
  audit(req.user, 'password.change');
  res.json({ ok: true });
});

router.patch('/me', requireUser, (req, res) => {
  const input = parse(z.object({ name: required('Name', 80), email }), req.body);
  run('UPDATE users SET name = ?, email = ? WHERE id = ?', input.name, input.email, req.user.id);
  res.json({ ok: true });
});
