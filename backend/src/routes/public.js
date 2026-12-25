import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { all, one } from '../db.js';
import { config } from '../config.js';
import { startSession } from '../lib/auth.js';
import { milli, paise, parse, password, phone, required, z } from '../lib/validate.js';
import { bunkSchema, getSetting, isSetUp } from '../services/settings.js';
import { setUp } from '../services/setup.js';
import { isOpenNow } from '../services/orders.js';
import { availableToOrder } from '../services/stock.js';

export const router = Router();

/** Everything the public page and app shell need. No stock figures or customer names. */
router.get('/shop', (_req, res) => {
  if (!isSetUp()) return res.json({ setupRequired: true, timezone: config.timezone });
  const bunk = getSetting('bunk');
  const { enabled, autoAccept, daysAhead, minQty, maxQty, slotMinutes } = getSetting('preorder');
  res.json({
    setupRequired: false,
    timezone: config.timezone,
    bunk,
    isOpen: isOpenNow(bunk),
    preorder: { enabled, autoAccept, daysAhead, minQty, maxQty, slotMinutes },
    fuels: all(
      `SELECT f.id, f.name, f.unit, f.price, f.color,
              (SELECT created_at FROM price_history h WHERE h.fuel_id = f.id ORDER BY h.id DESC LIMIT 1) AS price_since
         FROM fuels f WHERE f.active = 1 ORDER BY f.sort`)
      .map((f) => ({ ...f, available: availableToOrder(f.id) >= minQty })),
    rating: one('SELECT ROUND(AVG(rating), 1) AS average, COUNT(rating) AS count FROM orders WHERE rating IS NOT NULL AND review_hidden = 0'),
    reviews: all(
      `SELECT o.id, o.rating, o.review, o.reviewed_at, u.name FROM orders o JOIN users u ON u.id = o.user_id
        WHERE o.review IS NOT NULL AND o.review_hidden = 0 ORDER BY o.reviewed_at DESC LIMIT 6`)
      .map((r) => ({ ...r, name: r.name.split(' ')[0] })),
  });
});

const setupSchema = z.object({
  code: required('Setup code', 50),
  owner: z.object({ name: required('Your name', 80), phone, password }),
  bunk: bunkSchema,
  fuels: z.array(z.object({
    name: required('Fuel name', 40),
    unit: z.enum(['L', 'kg']),
    price: paise.min(1, 'Enter a price for each fuel.'),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    tankCapacity: milli.min(1, 'Enter a capacity for each tank.'),
    stock: milli,
    nozzles: z.number().int().min(1).max(20),
  })).min(1, 'Add at least one fuel.').max(10),
});

router.post('/setup', rateLimit({ windowMs: 15 * 60_000, limit: 20, message: { message: 'Too many attempts. Wait a few minutes.' } }), async (req, res) => {
  const user = await setUp(parse(setupSchema, req.body), req.ip);
  startSession(req, res, user);
  res.status(201).json({ ok: true });
});
