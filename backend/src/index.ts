import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { authRoutes } from './routes/auth';
import { shopRoutes } from './routes/shops';
import { sponsorRoutes } from './routes/sponsors';
import { galleryRoutes } from './routes/gallery';
import { eventRoutes } from './routes/events';
import { teamRoutes } from './routes/team';
import { socialRoutes } from './routes/socials';
import { uploadRoutes } from './routes/upload';
import { settingRoutes } from './routes/settings';
import { qrRoutes, qrPublicRoutes } from './routes/qr';
import { drawRoutes } from './routes/draw';
import { adminApp } from './routes/admin';
import { ALLOWED_ADMIN_ORIGINS } from './lib/security';
import type { Env } from './lib/types';

const app = new Hono<{ Bindings: Env }>();

// ── CORS ─────────────────────────────────────────────────────────────────────
// Public frontend origins do NOT receive credentialed CORS (they never use admin cookies).
// Only admin origins receive credentials: true, and cookie-authenticated admin routes
// additionally enforce strict Origin/Referer/Sec-Fetch-Site checks in requireAuth().
const PUBLIC_CORS_ORIGINS = new Set([
  'https://sastek.org',
  'https://cekilis.sastek.org',
  'http://localhost:4321',
  'http://localhost:8788',
  'http://127.0.0.1:4321',
  'http://127.0.0.1:8788',
  'http://cekilis.localhost:4321',
  'http://cekilis.localhost:8788',
]);

app.use('*', async (c, next) => {
  const origin = c.req.header('Origin') || '';
  if (ALLOWED_ADMIN_ORIGINS.has(origin)) {
    return cors({
      origin: () => origin,
      credentials: true,
    })(c, next);
  }
  if (PUBLIC_CORS_ORIGINS.has(origin)) {
    return cors({
      origin: () => origin,
      credentials: false,
    })(c, next);
  }
  await next();
});

// ── Public & Protected API ───────────────────────────────────────────────────
app.route('/api/auth', authRoutes);
app.route('/api/shops', shopRoutes);
app.route('/api/sponsors', sponsorRoutes);
app.route('/api/gallery', galleryRoutes);
app.route('/api/events', eventRoutes);
app.route('/api/team', teamRoutes);
app.route('/api/socials', socialRoutes);
app.route('/api/upload', uploadRoutes);
app.route('/api/settings', settingRoutes);
app.route('/api/qr', qrRoutes);
app.route('/api/draw', drawRoutes);

// ── Public QR Redirect Route (/q/:slug) ───────────────────────────────────────
app.route('/q', qrPublicRoutes);

// ── Admin Panel (serves HTML) ─────────────────────────────────────────────────
app.route('/', adminApp);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (c) => c.json({ ok: true, service: 'sastek-backend' }));

// ── 404 ──────────────────────────────────────────────────────────────────────
app.notFound((c) => c.json({ error: 'Not found' }, 404));

export default app;
