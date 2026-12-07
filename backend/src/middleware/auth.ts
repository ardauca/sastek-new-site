import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { verifyJwt, verifyScopedJwt } from '../lib/crypto';
import { validateAdminOrigin } from '../lib/security';
import type { Env } from '../lib/types';

export interface DevModeTokenPayload {
  sub: number;
  scope: 'developer';
  jti: string;
  exp: number;
}

export interface RequireAuthOptions {
  /**
   * 'developer' (default): requires valid auth_token + server-verified, non-revoked dev_mode_token.
   * 'draw': requires valid auth_token (used by Presentation Mode / Event Draw endpoints).
   */
  scope?: 'draw' | 'developer';
}

// Auth + Origin/CSRF + optional Developer Mode scope middleware
export const requireAuth = (options: RequireAuthOptions = {}): MiddlewareHandler<{ Bindings: Env }> => {
  const requiredScope = options.scope ?? 'developer';

  return async (c, next) => {
    // 1. Origin / Referer / Sec-Fetch-Site CSRF enforcement
    const originCheck = validateAdminOrigin(c.req.raw);
    if (!originCheck.ok) {
      return c.json({ error: originCheck.error, code: originCheck.code }, 403);
    }

    // 2. Primary admin session cookie verification
    const token = getCookie(c, 'auth_token');
    if (!token) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const payload = await verifyJwt(token, c.env.JWT_SECRET);
    if (!payload) {
      return c.json({ error: 'Invalid or expired session' }, 401);
    }

    // 3. Server-side Developer Mode token & D1 revocation enforcement for non-draw admin routes
    if (requiredScope === 'developer') {
      const devToken = getCookie(c, 'dev_mode_token');
      if (!devToken) {
        return c.json({ error: 'Geliştirici Modu PIN doğrulaması gereklidir.', code: 'DEV_PIN_REQUIRED' }, 403);
      }

      const devPayload = await verifyScopedJwt<DevModeTokenPayload>(devToken, c.env.JWT_SECRET);
      if (
        !devPayload ||
        devPayload.scope !== 'developer' ||
        devPayload.sub !== payload.sub ||
        typeof devPayload.jti !== 'string' ||
        !devPayload.jti
      ) {
        return c.json({ error: 'Geliştirici Modu oturumu geçersiz veya süresi dolmuş.', code: 'DEV_PIN_REQUIRED' }, 403);
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const sessionRow = await c.env.DB.prepare(
        'SELECT jti FROM dev_sessions WHERE jti = ? AND admin_id = ? AND revoked_at IS NULL AND expires_at > ? LIMIT 1'
      )
        .bind(devPayload.jti, payload.sub, nowSec)
        .first<{ jti: string }>();

      if (!sessionRow) {
        return c.json({ error: 'Geliştirici Modu oturumu sonlandırılmış. Lütfen PIN ile tekrar doğrulayın.', code: 'DEV_PIN_REQUIRED' }, 403);
      }
    }

    await next();
  };
};
