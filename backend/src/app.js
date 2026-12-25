import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { all, one, run, value } from './db.js';
import { HttpError } from './lib/errors.js';
import { checkOrigin, loadUser, requireUser } from './lib/auth.js';
import { subscribe } from './lib/events.js';
import { now } from './lib/time.js';
import { router as publicRoutes } from './routes/public.js';
import { router as authRoutes } from './routes/auth.js';
import { router as customerRoutes } from './routes/customer.js';
import { router as counterRoutes } from './routes/counter.js';
import { router as officeRoutes } from './routes/office.js';
import { router as reportRoutes } from './routes/reports.js';
import { router as adminRoutes } from './routes/admin.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'img-src': ["'self'", 'data:'],
        'style-src': ["'self'", "'unsafe-inline'"],
        // Helmet turns this on by default. It would break plain http:// on the bunk's own network.
        'upgrade-insecure-requests': null,
      },
    },
    crossOriginOpenerPolicy: false, // browsers ignore it, with a warning, on plain http
    originAgentCluster: false,
  }));
  app.use(compression({ filter: (req, res) => !req.path.startsWith('/api/events') && compression.filter(req, res) }));
  if (!config.isTest) app.use(morgan(config.isProduction ? 'combined' : 'dev', { skip: (req) => req.path === '/health' }));

  app.get('/health', (_req, res) => {
    value('SELECT 1');
    res.json({ status: 'ok' });
  });

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(rateLimit({ windowMs: 60_000, limit: 1200, skip: () => config.isTest, message: { message: 'Too many requests. Wait a minute.' } }));
  api.use(checkOrigin, express.json({ limit: '200kb' }), loadUser);

  api.use('/', publicRoutes);
  api.use('/auth', authRoutes);
  api.get('/events', requireUser, subscribe);
  api.get('/notifications', requireUser, (req, res) => res.json({
    ...one('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id),
    items: all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30', req.user.id),
  }));
  api.post('/notifications/read', requireUser, (req, res) => {
    run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', now(), req.user.id);
    res.json({ ok: true });
  });
  api.use('/my', customerRoutes);
  api.use('/reports', reportRoutes);
  // These share the /api root. Office and admin guard each route; counter guards
  // its whole router, so it has to come last.
  api.use('/', officeRoutes);
  api.use('/', adminRoutes);
  api.use('/', counterRoutes);
  api.use((_req, _res, next) => next(new HttpError(404, 'No such API endpoint.')));
  app.use('/api', api);

  const index = path.join(config.webDir, 'index.html');
  if (fs.existsSync(index)) {
    app.use('/assets', express.static(path.join(config.webDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(config.webDir, { index: false, maxAge: '1h' }));
    app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(index));
  }

  // Express recognises an error handler by its four arguments.
  app.use((err, _req, res, _next) => {
    let { status = 500, message } = err;
    if (err.type === 'entity.parse.failed') message = 'The request was not valid JSON.';
    if (status >= 500) {
      console.error(err);
      message = 'Something went wrong on the server. The details are in the server log.';
    }
    if (res.headersSent) return res.end();
    res.status(status).json({ message, ...(err instanceof HttpError ? err.extra : {}) });
  });
  return app;
}
