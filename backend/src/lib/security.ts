// SASTEK Backend Security Utilities:
// - Origin / CSRF validation for cookie-authenticated admin endpoints
// - Distributed D1-backed rate limiting (immune to Worker isolate cold starts / edge sharding)
// - Magic-byte image signature verification for R2 uploads

export const ALLOWED_ADMIN_ORIGINS = new Set([
  'https://admin.sastek.org',
  'http://localhost:8787',
  'http://127.0.0.1:8787',
]);

export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function validateAdminOrigin(req: Request): { ok: true } | { ok: false; error: string; code: string } {
  const origin = req.headers.get('Origin');
  if (origin) {
    if (!ALLOWED_ADMIN_ORIGINS.has(origin)) {
      return { ok: false, error: 'Bu işlem yalnızca yetkili yönetim alan adından yapılabilir.', code: 'FORBIDDEN_ORIGIN' };
    }
    return { ok: true };
  }

  const method = req.method.toUpperCase();
  const secFetchSite = (req.headers.get('Sec-Fetch-Site') || '').toLowerCase();

  if (SAFE_METHODS.has(method)) {
    if (secFetchSite === 'cross-site') {
      return { ok: false, error: 'Cross-site istek reddedildi.', code: 'FORBIDDEN_ORIGIN' };
    }
    return { ok: true };
  }

  // State-changing request with missing Origin: check Referer or Sec-Fetch-Site (fail-closed)
  const referer = req.headers.get('Referer');
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (ALLOWED_ADMIN_ORIGINS.has(refOrigin)) {
        return { ok: true };
      }
    } catch {
      // Malformed Referer -> fall through to reject
    }
    return { ok: false, error: 'Geçersiz Referer kaynağı.', code: 'FORBIDDEN_ORIGIN' };
  }

  if (secFetchSite === 'same-origin') {
    return { ok: true };
  }

  return {
    ok: false,
    error: 'Eksik Origin/Referer başlığı nedeniyle işlem reddedildi.',
    code: 'CSRF_ORIGIN_REQUIRED',
  };
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export interface DistributedRateLimitConfig {
  maxFailures: number;
  windowSeconds: number;
  lockSeconds: number;
}

export async function isRateLimited(db: D1Database, bucketKey: string): Promise<boolean> {
  const nowSec = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare('SELECT failed_count, first_failed_at, locked_until FROM auth_rate_limits WHERE bucket_key = ? LIMIT 1')
    .bind(bucketKey)
    .first<{ failed_count: number; first_failed_at: number; locked_until: number | null }>();

  if (!row) return false;
  if (row.locked_until && row.locked_until > nowSec) {
    return true;
  }
  return false;
}

export async function recordRateLimitFailure(
  db: D1Database,
  bucketKey: string,
  cfg: DistributedRateLimitConfig
): Promise<{ locked: boolean; failedCount: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const lockUntilTs = nowSec + cfg.lockSeconds;

  const row = await db
    .prepare(`
      INSERT INTO auth_rate_limits (bucket_key, failed_count, first_failed_at, locked_until, updated_at)
      VALUES (?, 1, ?, CASE WHEN 1 >= ? THEN ? ELSE NULL END, datetime('now'))
      ON CONFLICT(bucket_key) DO UPDATE SET
        failed_count = CASE
          WHEN (? - auth_rate_limits.first_failed_at) <= ? THEN auth_rate_limits.failed_count + 1
          ELSE 1
        END,
        first_failed_at = CASE
          WHEN (? - auth_rate_limits.first_failed_at) <= ? THEN auth_rate_limits.first_failed_at
          ELSE ?
        END,
        locked_until = CASE
          WHEN (
            CASE
              WHEN (? - auth_rate_limits.first_failed_at) <= ? THEN auth_rate_limits.failed_count + 1
              ELSE 1
            END
          ) >= ? THEN ?
          ELSE NULL
        END,
        updated_at = datetime('now')
      RETURNING failed_count, locked_until
    `)
    .bind(
      bucketKey,
      nowSec,
      cfg.maxFailures,
      lockUntilTs,
      nowSec,
      cfg.windowSeconds,
      nowSec,
      cfg.windowSeconds,
      nowSec,
      nowSec,
      cfg.windowSeconds,
      cfg.maxFailures,
      lockUntilTs
    )
    .first<{ failed_count: number; locked_until: number | null }>();

  const failedCount = Number(row?.failed_count ?? 1);
  const locked = Boolean(row?.locked_until && Number(row.locked_until) > nowSec);
  return { locked, failedCount };
}

export async function clearRateLimit(db: D1Database, bucketKey: string): Promise<void> {
  await db.prepare('DELETE FROM auth_rate_limits WHERE bucket_key = ?').bind(bucketKey).run();
}

export interface DetectedImageType {
  mime: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  ext: 'jpg' | 'png' | 'gif' | 'webp';
}

export function detectImageMagicBytes(buffer: ArrayBuffer): DetectedImageType | null {
  if (buffer.byteLength < 12) return null;
  const bytes = new Uint8Array(buffer, 0, 12);

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // GIF87a or GIF89a: 47 49 46 38 (37|39) 61
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}
