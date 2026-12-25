import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { one, run } from '../db.js';
import { config } from '../config.js';
import { HttpError, forbidden } from './errors.js';
import { now } from './time.js';
import { disconnect } from './events.js';

const COOKIE = 'bunk_session';
const DAYS = { customer: 60, staff: 7 };

export const hashPassword = (password) => bcrypt.hash(password, config.isTest ? 4 : 11);

const DUMMY_HASH = bcrypt.hashSync('no such user', config.isTest ? 4 : 11);
/** Takes the same time whether or not the account exists. */
export const checkPassword = async (password, hash) =>
  (await bcrypt.compare(password, hash || DUMMY_HASH)) && Boolean(hash);

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function readCookie(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE) return rest.join('=');
  }
  return null;
}

const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: 'lax',
  // On a LAN without HTTPS a Secure cookie would never be stored.
  secure: req.secure,
  path: '/',
});

export function startSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const maxAge = (user.role === 'customer' ? DAYS.customer : DAYS.staff) * 86_400_000;
  run(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent) VALUES (?,?,?,?,?,?)',
    hashToken(token), user.id, now(), new Date(Date.now() + maxAge).toISOString(),
    req.ip, (req.headers['user-agent'] || '').slice(0, 200),
  );
  run('UPDATE users SET last_login_at = ? WHERE id = ?', now(), user.id);
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge });
}

export function endSession(req, res) {
  if (req.sessionToken) {
    run('DELETE FROM sessions WHERE token_hash = ?', req.sessionToken);
    disconnect((c) => c.token === req.sessionToken);
  }
  res.clearCookie(COOKIE, cookieOptions(req));
}

/** Signs a user out everywhere, optionally keeping the current session. */
export function endAllSessions(userId, exceptToken = '') {
  run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', userId, exceptToken);
  disconnect((c) => c.userId === userId && c.token !== exceptToken);
}

export function loadUser(req, _res, next) {
  const raw = readCookie(req);
  req.user = null;
  if (raw) {
    const token = hashToken(raw);
    const user = one(
      `SELECT u.id, u.role, u.name, u.phone, u.email, u.must_change_password, u.credit_account_id
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
      token, now(),
    );
    if (user) {
      req.user = { ...user, ip: req.ip };
      req.sessionToken = token;
    }
  }
  next();
}

const RANK = { customer: 0, attendant: 1, manager: 2, owner: 3 };
export const isAtLeast = (user, role) => RANK[user.role] >= RANK[role];

export function requireUser(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Sign in to continue.');
  if (req.user.mustChangePassword) {
    throw new HttpError(403, 'Set a new password to continue.', { code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  next();
}

/** Staff of the given rank or higher. */
export const requireRole = (role) => [
  requireUser,
  (req, _res, next) => {
    if (!isAtLeast(req.user, role)) throw forbidden();
    next();
  },
];

export function requireCustomer(req, _res, next) {
  if (req.user.role !== 'customer') throw forbidden('Only customer accounts can do this.');
  next();
}

/**
 * Blocks cross-site writes. SameSite=Lax already keeps the cookie off them;
 * this also covers other ports on the same host, which count as same-site.
 */
export function checkOrigin(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const { origin } = req.headers;
  if (origin) {
    let host = null;
    try {
      host = new URL(origin).host;
    } catch {
      /* "null" or malformed */
    }
    if (host !== req.headers.host) throw forbidden('This request came from another site.');
  }
  next();
}
