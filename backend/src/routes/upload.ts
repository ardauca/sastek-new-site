import { Hono } from 'hono';
import { requireAuth } from '../middleware/auth';
import { detectImageMagicBytes } from '../lib/security';
import type { Env } from '../lib/types';

export const uploadRoutes = new Hono<{ Bindings: Env }>();

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_FOLDERS = ['logos', 'gallery', 'sponsors'];

// GET /api/upload/file/:key{.+} — Serve images directly from Cloudflare R2 with strict security headers
uploadRoutes.get('/file/:key{.+}', async (c) => {
  const key = c.req.param('key') || '';
  if (!key || key.includes('..') || !ALLOWED_FOLDERS.some((f) => key.startsWith(`${f}/`))) {
    return c.json({ error: 'File not found' }, 404);
  }

  const object = await c.env.MEDIA.get(key);
  if (!object) return c.json({ error: 'File not found' }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('content-security-policy', "default-src 'none'; sandbox");

  return new Response(object.body, { headers });
});

// POST /api/upload — Upload new file to R2 (validated via real magic bytes, NOT client MIME header)
uploadRoutes.post('/', requireAuth(), async (c) => {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'Invalid multipart form data' }, 400);
  }
  const rawFile = form.get('file');
  const rawFolder = form.get('folder');
  const folder = typeof rawFolder === 'string' && rawFolder ? rawFolder : 'gallery';

  if (!rawFile || typeof rawFile === 'string' || typeof (rawFile as File).arrayBuffer !== 'function') {
    return c.json({ error: 'No file provided' }, 400);
  }
  const file = rawFile as File;
  if (file.size === 0 || file.size > MAX_SIZE) {
    return c.json({ error: 'File exceeds 5 MB limit' }, 400);
  }
  if (!ALLOWED_FOLDERS.includes(folder)) {
    return c.json({ error: 'Invalid folder' }, 400);
  }

  const buffer = await file.arrayBuffer();
  const detected = detectImageMagicBytes(buffer);
  if (!detected || !ALLOWED_TYPES.includes(detected.mime)) {
    return c.json(
      { error: `Geçersiz görsel dosyası. Yalnızca gerçek JPEG, PNG, WebP veya GIF dosyaları yüklenebilir.`, code: 'INVALID_IMAGE_SIGNATURE' },
      400
    );
  }

  // Derive extension & stored Content-Type strictly from verified magic bytes
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map(b => b.toString(16).padStart(2, '0')).join('');
  const key = `${folder}/${Date.now()}-${rand}.${detected.ext}`;

  await c.env.MEDIA.put(key, buffer, {
    httpMetadata: { contentType: detected.mime },
  });

  const publicUrl = `https://admin.sastek.org/api/upload/file/${key}`;

  return c.json({ ok: true, url: publicUrl, key });
});

// DELETE /api/upload/:key — Delete file from R2 (restricted to allowed folders, no path traversal)
uploadRoutes.delete('/:key{.+}', requireAuth(), async (c) => {
  const key = c.req.param('key') || '';
  if (!key || key.includes('..') || !ALLOWED_FOLDERS.some((f) => key.startsWith(`${f}/`))) {
    return c.json({ error: 'Invalid file key' }, 400);
  }
  await c.env.MEDIA.delete(key);
  return c.json({ ok: true });
});
