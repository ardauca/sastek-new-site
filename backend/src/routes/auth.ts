import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { verifyPassword, hashPassword, signJwt, verifyJwt, verifyScopedJwt, DUMMY_PASSWORD_HASH } from '../lib/crypto';
import {
  validateAdminOrigin,
  sha256Hex,
  isRateLimited,
  recordRateLimitFailure,
  clearRateLimit,
} from '../lib/security';
import type { DevModeTokenPayload } from '../middleware/auth';
import type { Env, Admin } from '../lib/types';

export const authRoutes = new Hono<{ Bindings: Env }>();

const LOGIN_RATE_LIMIT = {
  maxFailures: 5,
  windowSeconds: 10 * 60,
  lockSeconds: 10 * 60,
};

// POST /api/auth/login
authRoutes.post('/login', async (c) => {
  const originCheck = validateAdminOrigin(c.req.raw);
  if (!originCheck.ok) {
    return c.json({ error: originCheck.error, code: originCheck.code }, 403);
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid request body' }, 400);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return c.json({ error: 'Username and password required' }, 400);
  }

  const clientIp =
    c.req.header('CF-Connecting-IP') ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  const salt = (c.env.JWT_SECRET || 'sastek').slice(0, 16);
  const ipHash = (await sha256Hex(`login-ip:${salt}:${clientIp}`)).slice(0, 24);
  const userHash = (await sha256Hex(`login-user:${salt}:${username.toLowerCase()}`)).slice(0, 24);
  const ipBucket = `login:ip:${ipHash}`;
  const userBucket = `login:user:${userHash}`;

  const [ipLocked, userLocked] = await Promise.all([
    isRateLimited(c.env.DB, ipBucket),
    isRateLimited(c.env.DB, userBucket),
  ]);
  if (ipLocked || userLocked) {
    return c.json(
      { error: 'Çok fazla başarısız giriş denemesi. Lütfen birkaç dakika sonra tekrar deneyin.', code: 'LOGIN_RATE_LIMITED' },
      429
    );
  }

  const admin = await c.env.DB.prepare('SELECT * FROM admins WHERE username = ?')
    .bind(username)
    .first<Admin>();

  // Always run PBKDF2 verification (using dummy hash when user not found) to prevent timing-based username enumeration
  const passwordValid = await verifyPassword(password, admin ? admin.password_hash : DUMMY_PASSWORD_HASH);
  if (!admin || !passwordValid) {
    await Promise.all([
      recordRateLimitFailure(c.env.DB, ipBucket, LOGIN_RATE_LIMIT),
      recordRateLimitFailure(c.env.DB, userBucket, LOGIN_RATE_LIMIT),
    ]);
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  await Promise.all([
    clearRateLimit(c.env.DB, ipBucket),
    clearRateLimit(c.env.DB, userBucket),
  ]);

  const token = await signJwt({ sub: admin.id, username: admin.username }, c.env.JWT_SECRET);

  setCookie(c, 'auth_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    maxAge: 60 * 60 * 8, // 8 hours
    path: '/',
  });

  // Always revoke & clear any stale dev_mode_token on fresh login (Presentation Mode is default)
  const existingDevToken = getCookie(c, 'dev_mode_token');
  if (existingDevToken) {
    const devPayload = await verifyScopedJwt<DevModeTokenPayload>(existingDevToken, c.env.JWT_SECRET);
    if (devPayload?.jti) {
      await c.env.DB.prepare("UPDATE dev_sessions SET revoked_at = datetime('now') WHERE jti = ? AND revoked_at IS NULL")
        .bind(devPayload.jti)
        .run();
    }
  }

  deleteCookie(c, 'dev_mode_token', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
  });

  return c.json({ ok: true, username: admin.username });
});

// POST /api/auth/logout
authRoutes.post('/logout', async (c) => {
  const originCheck = validateAdminOrigin(c.req.raw);
  if (!originCheck.ok) {
    return c.json({ error: originCheck.error, code: originCheck.code }, 403);
  }

  // Server-side revoke active dev_mode_token session if present
  const devToken = getCookie(c, 'dev_mode_token');
  if (devToken) {
    const devPayload = await verifyScopedJwt<DevModeTokenPayload>(devToken, c.env.JWT_SECRET);
    if (devPayload?.jti) {
      await c.env.DB.prepare("UPDATE dev_sessions SET revoked_at = datetime('now') WHERE jti = ? AND revoked_at IS NULL")
        .bind(devPayload.jti)
        .run();
    }
  }

  deleteCookie(c, 'auth_token', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
  });
  deleteCookie(c, 'dev_mode_token', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
  });
  return c.json({ ok: true });
});

// GET /api/auth/me — check session
authRoutes.get('/me', async (c) => {
  const originCheck = validateAdminOrigin(c.req.raw);
  if (!originCheck.ok) {
    return c.json({ error: originCheck.error, code: originCheck.code }, 403);
  }

  const token = getCookie(c, 'auth_token');
  if (!token) return c.json({ authenticated: false }, 401);

  const payload = await verifyJwt(token, c.env.JWT_SECRET);
  if (!payload) return c.json({ authenticated: false }, 401);

  return c.json({ authenticated: true, username: payload.username });
});

// POST /api/auth/setup — first-run: create initial admin
// Disabled automatically once any admin exists
authRoutes.post('/setup', async (c) => {
  const count = await c.env.DB.prepare('SELECT COUNT(*) as n FROM admins').first<{ n: number }>();
  if (count && count.n > 0) {
    return c.json({ error: 'Setup already completed' }, 403);
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid request body' }, 400);
  }
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || password.length < 8) {
    return c.json({ error: 'Username and password (min 8 chars) required' }, 400);
  }

  const hash = await hashPassword(password);
  const res = await c.env.DB.prepare(`
    INSERT INTO admins (username, password_hash)
    SELECT ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM admins)
  `)
    .bind(username, hash)
    .run();

  if (!res.meta.changes) {
    return c.json({ error: 'Setup already completed' }, 403);
  }

  return c.json({ ok: true, message: 'Admin account created. You can now log in.' });
});
