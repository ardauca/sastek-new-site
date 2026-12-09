import { Hono } from 'hono';
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import { requireAuth } from '../middleware/auth';
import type { Env, QrCodeWithStats } from '../lib/types';

export const qrRoutes = new Hono<{ Bindings: Env }>();
export const qrPublicRoutes = new Hono<{ Bindings: Env }>();

const RESERVED_SLUGS = [
  'api', 'admin', 'q', 'health', 'login', 'logout', 'dashboard', 'settings', 'favicon', 'robots', 'sitemap'
];

function isValidSlugFormat(slug: string): boolean {
  if (!slug || typeof slug !== 'string' || slug.length > 64) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.includes(slug.toLowerCase());
}

function isValidTargetUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    if (u.username || u.password) return false;
    return true;
  } catch {
    return false;
  }
}

// ── Admin Protected API (/api/qr) ─────────────────────────────────────────────

// GET /api/qr — List all QR codes with aggregated statistics (No N+1 query)
qrRoutes.get('/', requireAuth(), async (c) => {
  const rows = await c.env.DB.prepare(`
    SELECT 
      q.id, q.slug, q.target_url, q.title, q.is_active, q.is_locked, q.created_at, q.updated_at,
      COUNT(s.id) AS total_scans,
      COUNT(CASE WHEN s.scanned_at >= datetime('now', '+3 hours', 'start of day', '-3 hours') THEN 1 END) AS today_scans,
      COUNT(CASE WHEN s.scanned_at >= datetime('now', '-7 days') THEN 1 END) AS last_7d_scans,
      COUNT(CASE WHEN s.scanned_at >= datetime('now', '-30 days') THEN 1 END) AS last_30d_scans,
      MAX(s.scanned_at) AS last_scanned_at
    FROM qr_codes q
    LEFT JOIN qr_scans s ON q.id = s.qr_id
    GROUP BY q.id
    ORDER BY q.id DESC
  `).all<QrCodeWithStats>();

  return c.json(rows.results);
});

// POST /api/qr — Create new QR code
qrRoutes.post('/', requireAuth(), async (c) => {
  const data = await c.req.json<{
    title?: string;
    slug?: string;
    target_url?: string;
    is_active?: number;
    is_locked?: number;
  }>();

  const title = (data.title || '').trim();
  const slug = (data.slug || '').trim().toLowerCase();
  const targetUrl = (data.target_url || '').trim();
  const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1;
  const isLocked = data.is_locked !== undefined ? (data.is_locked ? 1 : 0) : 0;

  if (!title) {
    return c.json({ error: 'QR başlığı zorunludur' }, 400);
  }
  if (!isValidSlugFormat(slug)) {
    return c.json({ error: 'Geçersiz slug. Yalnızca küçük harf, rakam ve tire (-) içerebilir (maks. 64 karakter)' }, 400);
  }
  if (isReservedSlug(slug)) {
    return c.json({ error: `Bu slug ("${slug}") sistem tarafından rezerve edilmiştir, lütfen başka bir slug seçin` }, 400);
  }
  if (!isValidTargetUrl(targetUrl)) {
    return c.json({ error: 'Geçersiz hedef URL. Yalnızca geçerli http:// veya https:// bağlantıları kabul edilir' }, 400);
  }

  // Duplicate slug check
  const existing = await c.env.DB.prepare('SELECT id FROM qr_codes WHERE slug = ?').bind(slug).first();
  if (existing) {
    return c.json({ error: 'Bu slug ("' + slug + '") zaten başka bir QR kodda kullanılıyor' }, 409);
  }

  const result = await c.env.DB.prepare(`
    INSERT INTO qr_codes (slug, target_url, title, is_active, is_locked)
    VALUES (?, ?, ?, ?, ?)
  `).bind(slug, targetUrl, title, isActive, isLocked).run();

  return c.json({ ok: true, id: result.meta.last_row_id }, 201);
});

// PUT /api/qr/:id — Update QR code
qrRoutes.put('/:id', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const data = await c.req.json<{
    title?: string;
    slug?: string;
    target_url?: string;
    is_active?: number;
    is_locked?: number;
  }>();

  const existing = await c.env.DB.prepare('SELECT * FROM qr_codes WHERE id = ?').bind(id).first<{
    id: number; slug: string; target_url: string; title: string; is_active: number; is_locked: number;
  }>();
  if (!existing) {
    return c.json({ error: 'QR kod bulunamadı' }, 404);
  }

  const title = data.title !== undefined ? data.title.trim() : existing.title;
  const slug = data.slug !== undefined ? data.slug.trim().toLowerCase() : existing.slug;
  const targetUrl = data.target_url !== undefined ? data.target_url.trim() : existing.target_url;
  const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : existing.is_active;
  const isLocked = data.is_locked !== undefined ? (data.is_locked ? 1 : 0) : existing.is_locked;

  if (!title) {
    return c.json({ error: 'QR başlığı zorunludur' }, 400);
  }
  if (existing.is_locked) {
    if (data.slug !== undefined && slug !== existing.slug) {
      return c.json({ error: 'Kilitli QR kodunun slug değeri değiştirilemez. Önce kilidini açın.' }, 403);
    }
    if (data.is_active !== undefined && isActive === 0) {
      return c.json({ error: 'Kilitli QR kodu pasife alınamaz. Önce kilidini açın.' }, 403);
    }
    if (data.is_locked !== undefined && isLocked === 0) {
      return c.json({ error: 'QR kilidi yalnızca kilit değiştirme işlemiyle açılabilir.' }, 403);
    }
  }
  if (!isValidSlugFormat(slug)) {
    return c.json({ error: 'Geçersiz slug. Yalnızca küçük harf, rakam ve tire (-) içerebilir (maks. 64 karakter)' }, 400);
  }
  if (isReservedSlug(slug)) {
    return c.json({ error: `Bu slug ("${slug}") sistem tarafından rezerve edilmiştir, lütfen başka bir slug seçin` }, 400);
  }
  if (!isValidTargetUrl(targetUrl)) {
    return c.json({ error: 'Geçersiz hedef URL. Yalnızca geçerli http:// veya https:// bağlantıları kabul edilir' }, 400);
  }

  // Duplicate slug check (other rows)
  if (slug !== existing.slug) {
    const slugConflict = await c.env.DB.prepare('SELECT id FROM qr_codes WHERE slug = ? AND id != ?').bind(slug, id).first();
    if (slugConflict) {
      return c.json({ error: 'Bu slug ("' + slug + '") zaten başka bir QR kodda kullanılıyor' }, 409);
    }
  }

  await c.env.DB.prepare(`
    UPDATE qr_codes SET
      title = ?,
      slug = ?,
      target_url = ?,
      is_active = ?,
      is_locked = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).bind(title, slug, targetUrl, isActive, isLocked, id).run();

  return c.json({ ok: true });
});

// PUT /api/qr/:id/toggle-lock — Toggle lock status
qrRoutes.put('/:id/toggle-lock', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const qr = await c.env.DB.prepare('SELECT id, is_locked, title FROM qr_codes WHERE id = ?').bind(id).first<{
    id: number; is_locked: number; title: string;
  }>();
  if (!qr) return c.json({ error: 'QR kod bulunamadı' }, 404);

  const newLocked = qr.is_locked === 1 ? 0 : 1;
  await c.env.DB.prepare("UPDATE qr_codes SET is_locked = ?, updated_at = datetime('now') WHERE id = ?").bind(newLocked, id).run();

  return c.json({
    ok: true,
    is_locked: newLocked,
    message: newLocked ? 'QR kod başarıyla kilitlendi' : 'QR kod kilidi açıldı'
  });
});

// DELETE /api/qr/:id — Delete QR code with strict lock protection
qrRoutes.delete('/:id', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const qr = await c.env.DB.prepare('SELECT id, is_locked, title FROM qr_codes WHERE id = ?').bind(id).first<{
    id: number; is_locked: number; title: string;
  }>();
  if (!qr) return c.json({ error: 'QR kod bulunamadı' }, 404);

  if (qr.is_locked === 1) {
    return c.json({ error: 'Bu QR kod kilitli olduğu için silinemez. Önce kilidini açın.' }, 409);
  }

  await c.env.DB.prepare('DELETE FROM qr_codes WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// POST /api/qr/bulk-status — Bulk toggle active/inactive (protects locked QRs from deactivation)
qrRoutes.post('/bulk-status', requireAuth(), async (c) => {
  const { ids, is_active } = await c.req.json<{ ids: number[]; is_active: number }>();
  if (!Array.isArray(ids) || !ids.length) return c.json({ error: 'IDs required' }, 400);

  const status = is_active ? 1 : 0;
  const placeholders = ids.map(() => '?').join(',');

  if (status === 0) {
    const rows = await c.env.DB.prepare(`SELECT id, is_locked FROM qr_codes WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: number; is_locked: number }>();
    const results = rows.results || [];
    const unlockedIds = results.filter(r => !r.is_locked).map(r => r.id);
    const lockedCount = results.filter(r => Boolean(r.is_locked)).length;

    if (unlockedIds.length > 0) {
      const updPlaceholders = unlockedIds.map(() => '?').join(',');
      await c.env.DB.prepare(`UPDATE qr_codes SET is_active = 0, updated_at = datetime('now') WHERE id IN (${updPlaceholders})`)
        .bind(...unlockedIds)
        .run();
    }

    const message = lockedCount > 0
      ? `${unlockedIds.length} QR pasife alındı, ${lockedCount} kilitli QR korundu.`
      : `${unlockedIds.length} QR pasife alındı.`;
    return c.json({ ok: true, count: unlockedIds.length, locked_skipped: lockedCount, message });
  }

  await c.env.DB.prepare(`UPDATE qr_codes SET is_active = ?, updated_at = datetime('now') WHERE id IN (${placeholders})`)
    .bind(status, ...ids)
    .run();

  return c.json({ ok: true, count: ids.length, locked_skipped: 0 });
});

// POST /api/qr/bulk-delete — Bulk delete QR codes with lock safety
qrRoutes.post('/bulk-delete', requireAuth(), async (c) => {
  const { ids } = await c.req.json<{ ids: number[] }>();
  if (!Array.isArray(ids) || !ids.length) return c.json({ error: 'IDs required' }, 400);

  const placeholders = ids.map(() => '?').join(',');
  const rows = await c.env.DB.prepare(`SELECT id, is_locked FROM qr_codes WHERE id IN (${placeholders})`).bind(...ids).all<{ id: number; is_locked: number }>();
  const results = rows.results || [];

  const unlockedIds = results.filter(r => !r.is_locked).map(r => r.id);
  const lockedCount = results.filter(r => Boolean(r.is_locked)).length;

  if (unlockedIds.length > 0) {
    const delPlaceholders = unlockedIds.map(() => '?').join(',');
    await c.env.DB.prepare(`DELETE FROM qr_codes WHERE id IN (${delPlaceholders})`).bind(...unlockedIds).run();
  }

  const message = lockedCount > 0
    ? `${unlockedIds.length} QR silindi, ${lockedCount} kilitli QR korundu.`
    : `${unlockedIds.length} QR silindi.`;

  return c.json({ ok: true, deleted: unlockedIds.length, locked_skipped: lockedCount, message });
});

// GET /api/qr/:id/svg — Generate standard vector SVG (Quiet Zone 4 modules, Error Level M)
qrRoutes.get('/:id/svg', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const qr = await c.env.DB.prepare('SELECT slug FROM qr_codes WHERE id = ?').bind(id).first<{ slug: string }>();
  if (!qr) return c.json({ error: 'QR kod bulunamadı' }, 404);

  const qrUrl = `https://sastek.org/q/${qr.slug}`;
  const svg = await QRCode.toString(qrUrl, {
    type: 'svg',
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0a0f1e',
      light: '#ffffff'
    }
  });

  c.header('Content-Type', 'image/svg+xml; charset=utf-8');
  c.header('Content-Disposition', `inline; filename="sastek-qr-${qr.slug}.svg"`);
  return c.body(svg);
});

// GET /api/qr/:id/png — Generate high-res 1024x1024 PNG DataURL & direct data (Pure JS, zero Canvas)
qrRoutes.get('/:id/png', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const qr = await c.env.DB.prepare('SELECT slug FROM qr_codes WHERE id = ?').bind(id).first<{ slug: string }>();
  if (!qr) return c.json({ error: 'QR kod bulunamadı' }, 404);

  const qrUrl = `https://sastek.org/q/${qr.slug}`;
  const qrData = QRCode.create(qrUrl, { errorCorrectionLevel: 'M' });
  const modules = qrData.modules;
  const modCount = modules.size;
  const margin = 4;
  const totalCells = modCount + margin * 2;
  const cellSize = Math.max(1, Math.floor(1024 / totalCells));
  const imgSize = totalCells * cellSize;

  const png = new PNG({ width: imgSize, height: imgSize, colorType: 2 });
  // Fill background white
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 255;
    png.data[i + 1] = 255;
    png.data[i + 2] = 255;
    png.data[i + 3] = 255;
  }

  // Draw dark modules (#0a0f1e => R:10, G:15, B:30)
  for (let r = 0; r < modCount; r++) {
    for (let col = 0; col < modCount; col++) {
      if (modules.get(r, col)) {
        const startX = (col + margin) * cellSize;
        const startY = (r + margin) * cellSize;
        for (let y = 0; y < cellSize; y++) {
          for (let x = 0; x < cellSize; x++) {
            const idx = ((startY + y) * imgSize + (startX + x)) * 4;
            png.data[idx] = 10;     // R
            png.data[idx + 1] = 15; // G
            png.data[idx + 2] = 30; // B
            png.data[idx + 3] = 255;
          }
        }
      }
    }
  }

  const pngBuffer = PNG.sync.write(png);
  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

  return c.json({ ok: true, dataUrl, url: qrUrl, slug: qr.slug, width: imgSize, height: imgSize });
});

// ── Public Redirect Handler (/q/:slug) ───────────────────────────────────────

qrPublicRoutes.get('/:slug', async (c) => {
  const slug = (c.req.param('slug') || '').trim().toLowerCase();

  // 1. D1 lookup
  const qr = await c.env.DB.prepare(
    'SELECT id, target_url, is_active FROM qr_codes WHERE slug = ?'
  ).bind(slug).first<{ id: number; target_url: string; is_active: number }>();

  // 2. Not found or inactive -> Safe 404 response
  if (!qr || qr.is_active !== 1) {
    return c.html(`
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SASTEK — QR Bağlantısı Bulunamadı</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0f1e; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { background: #111827; border: 1px solid #1e2d45; border-radius: 14px; padding: 36px 28px; max-width: 440px; width: 100%; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
    .icon { font-size: 2.4rem; margin-bottom: 12px; }
    h1 { font-size: 1.15rem; color: #fff; margin: 0 0 8px 0; font-weight: 700; }
    p { color: #94a3b8; font-size: 0.85rem; line-height: 1.6; margin: 0 0 24px 0; }
    .btn { display: inline-block; background: #00d4ff; color: #0a0f1e; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 0.85rem; transition: opacity 0.2s; }
    .btn:hover { opacity: 0.9; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">📱</div>
    <h1>Bağlantı Bulunamadı veya Devre Dışı</h1>
    <p>Bu QR kod şu anda aktif değildir veya yönlendirme adresi kaldırılmıştır.</p>
    <a href="https://sastek.org" class="btn">SASTEK Ana Sayfaya Git</a>
  </div>
</body>
</html>
    `, 404);
  }

  // 3. Log scan asynchronously (never blocks redirect even if D1 fails)
  c.executionCtx.waitUntil(
    c.env.DB.prepare('INSERT INTO qr_scans (qr_id) VALUES (?)').bind(qr.id).run().catch(err => {
      console.error('Failed to log QR scan for id ' + qr.id + ':', err);
    })
  );

  // 4. Cache-preventing headers + 302 Temporary Redirect
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  c.header('Pragma', 'no-cache');
  c.header('Expires', '0');
  return c.redirect(qr.target_url, 302);
});
