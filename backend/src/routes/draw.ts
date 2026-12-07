import { Hono } from 'hono';
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { requireAuth } from '../middleware/auth';
import type { DevModeTokenPayload } from '../middleware/auth';
import { verifyJwt, signScopedJwt, verifyScopedJwt } from '../lib/crypto';
import {
  constantTimeEqualHex,
  isRateLimited,
  recordRateLimitFailure,
  clearRateLimit,
} from '../lib/security';
import type { Env, DrawSession, DrawRound, DrawEntry, DrawResult } from '../lib/types';
import {
  normalizeTicketNumber,
  validateParticipantName,
  secureRandomIndex,
  computePoolHash,
  buildWheelTicketList,
  sha256Hex,
  normalizeSearchText,
  checkInMemoryRateLimit,
} from '../lib/draw';

export const drawRoutes = new Hono<{ Bindings: Env }>();

async function getAdminActor(c: Context<{ Bindings: Env }>): Promise<{ id: number | null; username: string | null }> {
  const token = getCookie(c, 'auth_token');
  if (!token) return { id: null, username: null };
  const payload = await verifyJwt(token, c.env.JWT_SECRET);
  if (!payload) return { id: null, username: null };
  return { id: payload.sub, username: payload.username };
}

function setNoStoreHeaders(c: Context) {
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  c.header('Pragma', 'no-cache');
  c.header('Expires', '0');
}

// ── Public Endpoints (cekilis.sastek.org) ────────────────────────────────────

// GET /api/draw/active — Check currently active session & open participation round
drawRoutes.get('/active', async (c) => {
  setNoStoreHeaders(c);

  const activeSession = await c.env.DB.prepare(
    'SELECT id, name FROM draw_sessions WHERE is_active = 1 AND deleted_at IS NULL LIMIT 1'
  ).first<{ id: number; name: string }>();

  if (!activeSession) {
    return c.json({
      active: false,
      reason: 'no_active_session',
      message: 'Şu anda aktif bir çekiliş bulunmamaktadır.',
    });
  }

  const openRound = await c.env.DB.prepare(
    "SELECT id, round_number FROM draw_rounds WHERE session_id = ? AND status = 'open' ORDER BY round_number DESC LIMIT 1"
  )
    .bind(activeSession.id)
    .first<{ id: number; round_number: number }>();

  if (!openRound) {
    return c.json({
      active: false,
      reason: 'round_closed',
      message: 'Şu anda aktif bir çekiliş bulunmamaktadır.',
    });
  }

  return c.json({
    active: true,
    session: {
      id: activeSession.id,
      name: activeSession.name,
    },
    round: {
      id: openRound.id,
      round_number: openRound.round_number,
    },
  });
});

// POST /api/draw/entries — Submit a participant ticket entry to the active session
drawRoutes.post('/entries', async (c) => {
  setNoStoreHeaders(c);

  // 1. Rate limiting (campus NAT friendly: strict per-device, generous per-IP)
  const rawIp =
    c.req.header('CF-Connecting-IP') ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local';
  const rawUa = (c.req.header('User-Agent') || 'unknown').slice(0, 160);
  const salt = (c.env.JWT_SECRET || 'sastek-draw').slice(0, 16);

  const [ipHash, deviceHash] = await Promise.all([
    sha256Hex(`ip:${salt}:${rawIp}`),
    sha256Hex(`dev:${salt}:${rawIp}:${rawUa}`),
  ]);

  if (!checkInMemoryRateLimit(ipHash, deviceHash)) {
    return c.json(
      {
        error: 'Çok fazla katılım denemesi yapıldı. Lütfen 1 dakika bekleyip tekrar deneyin.',
        code: 'RATE_LIMITED',
      },
      429
    );
  }

  const recentDeviceDbHits = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM draw_entries WHERE ip_hash = ? AND created_at >= datetime('now', '-1 minute')"
  )
    .bind(deviceHash)
    .first<{ cnt: number }>();

  if ((recentDeviceDbHits?.cnt ?? 0) >= 15) {
    return c.json(
      {
        error: 'Çok fazla katılım kaydı gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin.',
        code: 'RATE_LIMITED',
      },
      429
    );
  }

  // 2. Parse and validate body
  let body: {
    ticket_number?: unknown;
    participant_name?: unknown;
    session_id?: unknown;
    round_id?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Geçersiz istek formatı.' }, 400);
  }

  const ticketCheck = normalizeTicketNumber(body.ticket_number);
  if (!ticketCheck.ok) {
    return c.json({ error: ticketCheck.error, code: 'INVALID_TICKET' }, 400);
  }

  const nameCheck = validateParticipantName(body.participant_name);
  if (!nameCheck.ok) {
    return c.json({ error: nameCheck.error, code: 'INVALID_NAME' }, 400);
  }

  // 3. Re-verify live active session and open participation round on backend
  const liveActive = await c.env.DB.prepare(`
    SELECT
      s.id AS session_id,
      s.name AS session_name,
      r.id AS round_id,
      r.round_number AS round_number
    FROM draw_sessions s
    LEFT JOIN draw_rounds r ON r.session_id = s.id AND r.status = 'open'
    WHERE s.is_active = 1 AND s.deleted_at IS NULL
    LIMIT 1
  `).first<{
    session_id: number;
    session_name: string;
    round_id: number | null;
    round_number: number | null;
  }>();

  if (!liveActive || !liveActive.round_id || !liveActive.round_number) {
    return c.json(
      {
        error: 'Şu anda aktif bir çekiliş bulunmamaktadır.',
        code: 'NO_ACTIVE_DRAW',
      },
      409
    );
  }

  // Prevent stale open pages from submitting to an old session or old round
  const hasExpectedSession = body.session_id !== undefined && body.session_id !== null && body.session_id !== '';
  const hasExpectedRound = body.round_id !== undefined && body.round_id !== null && body.round_id !== '';

  if (hasExpectedSession) {
    const parsedSessionId = Number(body.session_id);
    if (!Number.isInteger(parsedSessionId) || parsedSessionId <= 0) {
      return c.json({ error: 'Geçersiz oturum bilgisi.', code: 'INVALID_SESSION_ID' }, 400);
    }
  }

  if (hasExpectedRound) {
    const parsedRoundId = Number(body.round_id);
    if (!Number.isInteger(parsedRoundId) || parsedRoundId <= 0) {
      return c.json({ error: 'Geçersiz katılım dönemi bilgisi.', code: 'INVALID_ROUND_ID' }, 400);
    }
  }

  if (
    (hasExpectedSession && Number(body.session_id) !== liveActive.session_id) ||
    (hasExpectedRound && Number(body.round_id) !== liveActive.round_id)
  ) {
    return c.json(
      {
        error:
          'Aktif çekiliş oturumu güncellendi. Sayfa yeni oturuma geçirildi; katılmak için lütfen tekrar Katıl butonuna basın.',
        code: 'ACTIVE_SESSION_CHANGED',
        active: {
          session: { id: liveActive.session_id, name: liveActive.session_name },
          round: { id: liveActive.round_id, round_number: liveActive.round_number },
        },
      },
      409
    );
  }

  // 4. Atomic guarded INSERT (verifies s.is_active = 1 AND r.status = 'open' inside the INSERT itself)
  try {
    const insertRes = await c.env.DB.prepare(`
      INSERT INTO draw_entries (
        session_id,
        participation_round_id,
        ticket_number_original,
        ticket_number_normalized,
        participant_name,
        ip_hash
      )
      SELECT
        s.id,
        r.id,
        ?,
        ?,
        ?,
        ?
      FROM draw_sessions s
      INNER JOIN draw_rounds r ON r.session_id = s.id
      WHERE s.id = ?
        AND s.is_active = 1
        AND s.deleted_at IS NULL
        AND r.id = ?
        AND r.status = 'open'
    `)
      .bind(
        ticketCheck.original,
        ticketCheck.normalized,
        nameCheck.name,
        deviceHash,
        liveActive.session_id,
        liveActive.round_id
      )
      .run();

    if (!insertRes.meta.changes || insertRes.meta.changes < 1) {
      return c.json(
        {
          error: 'Şu anda aktif bir çekiliş bulunmamaktadır veya katılım dönemi kapandı.',
          code: 'ROUND_CLOSED',
        },
        409
      );
    }

    return c.json(
      {
        ok: true,
        message: 'Katılımınız başarıyla kaydedildi.',
      },
      201
    );
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (msg.includes('UNIQUE') || msg.includes('unique')) {
      return c.json(
        {
          error: 'Bu bilet numarası mevcut çekiliş döneminde zaten kaydedilmiş.',
          code: 'DUPLICATE_TICKET',
        },
        409
      );
    }
    return c.json({ error: 'Kaydınız işlenirken bir hata oluştu.' }, 500);
  }
});

// ── Admin Protected Endpoints (/api/draw/admin/*) ────────────────────────────
// Event Draw endpoints require primary admin auth_token + strict Origin/CSRF check
// (Presentation Mode operates without Developer PIN; general admin CRUD requires scope: 'developer').
drawRoutes.use('/admin', requireAuth({ scope: 'draw' }));
drawRoutes.use('/admin/*', requireAuth({ scope: 'draw' }));

const DEV_PIN_RATE_LIMIT = {
  maxFailures: 5,
  windowSeconds: 10 * 60,
  lockSeconds: 60,
};
const DEV_MODE_TTL_SECONDS = 60 * 60 * 2; // 2 hours

// POST /api/draw/admin/verify-dev-pin — Backend-verified Developer Mode PIN (Worker Secret DEVELOPER_PIN)
// Issues a signed, D1-tracked, revocable HttpOnly dev_mode_token cookie enforced by requireAuth({ scope: 'developer' }).
drawRoutes.post('/admin/verify-dev-pin', async (c) => {
  setNoStoreHeaders(c);

  const expectedPin = (c.env.DEVELOPER_PIN || '').trim();
  if (!expectedPin) {
    return c.json(
      {
        error: 'Geliştirici PIN kodu sunucuda tanımlı değil.',
        code: 'PIN_NOT_CONFIGURED',
      },
      503
    );
  }

  const actor = await getAdminActor(c);
  if (!actor.id) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const rawIp =
    c.req.header('CF-Connecting-IP') ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local';
  const salt = (c.env.JWT_SECRET || 'sastek-dev-pin').slice(0, 16);
  const bucketHash = (await sha256Hex(`devpin-rl:${salt}:${actor.id}:${rawIp}`)).slice(0, 32);
  const bucketKey = `devpin:${bucketHash}`;

  if (await isRateLimited(c.env.DB, bucketKey)) {
    return c.json(
      {
        error: 'Çok fazla hatalı PIN denemesi yapıldı. Lütfen 1 dakika bekleyip tekrar deneyin.',
        code: 'PIN_RATE_LIMITED',
      },
      429
    );
  }

  let body: { pin?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Geçersiz istek formatı.' }, 400);
  }

  const submittedPin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!submittedPin || submittedPin.length > 32) {
    return c.json({ error: 'PIN kodu giriniz.', code: 'PIN_REQUIRED' }, 400);
  }

  const [submittedHash, expectedHash] = await Promise.all([
    sha256Hex(`devpin:${salt}:${submittedPin}`),
    sha256Hex(`devpin:${salt}:${expectedPin}`),
  ]);

  if (!constantTimeEqualHex(submittedHash, expectedHash)) {
    await recordRateLimitFailure(c.env.DB, bucketKey, DEV_PIN_RATE_LIMIT);
    return c.json({ error: 'PIN hatalı.', code: 'INVALID_PIN' }, 401);
  }

  await clearRateLimit(c.env.DB, bucketKey);

  // Issue server-tracked, revocable developer mode session cookie
  const jti = crypto.randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + DEV_MODE_TTL_SECONDS;
  await c.env.DB.prepare(
    'INSERT INTO dev_sessions (jti, admin_id, expires_at) VALUES (?, ?, ?)'
  )
    .bind(jti, actor.id, expiresAt)
    .run();

  const devToken = await signScopedJwt(
    { sub: actor.id, scope: 'developer', jti },
    c.env.JWT_SECRET,
    DEV_MODE_TTL_SECONDS
  );

  setCookie(c, 'dev_mode_token', devToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    maxAge: DEV_MODE_TTL_SECONDS,
    path: '/',
  });

  return c.json({ ok: true });
});

// POST /api/draw/admin/exit-dev-mode — Server-side revoke dev_mode_token when returning to Presentation Mode
drawRoutes.post('/admin/exit-dev-mode', async (c) => {
  setNoStoreHeaders(c);

  const devToken = getCookie(c, 'dev_mode_token');
  if (devToken) {
    const devPayload = await verifyScopedJwt<DevModeTokenPayload>(devToken, c.env.JWT_SECRET);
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

  return c.json({ ok: true });
});

// GET /api/draw/admin/presentation — Strictly anonymous, projection-safe stage summary (NO personal names ever selected)
drawRoutes.get('/admin/presentation', async (c) => {
  setNoStoreHeaders(c);

  const sessionsRes = await c.env.DB.prepare(`
    SELECT
      s.id,
      s.name,
      s.is_active,
      lr.id AS current_round_id,
      lr.round_number AS current_round_number,
      lr.status AS current_round_status,
      (
        SELECT COUNT(*) FROM draw_entries e WHERE e.participation_round_id = lr.id
      ) AS current_entry_count,
      (
        SELECT COUNT(*) FROM draw_results dr_cnt
        WHERE dr_cnt.participation_round_id = lr.id
          AND dr_cnt.draw_type = 'real'
          AND dr_cnt.draw_status = 'completed'
      ) AS current_round_completed_real_draws,
      (
        SELECT COUNT(*) FROM draw_entries e2
        WHERE e2.participation_round_id = lr.id
          AND NOT EXISTS (
            SELECT 1 FROM draw_results dr_win
            WHERE dr_win.session_id = s.id
              AND dr_win.draw_type = 'real'
              AND dr_win.draw_status = 'completed'
              AND dr_win.winning_ticket_normalized = e2.ticket_number_normalized
          )
      ) AS current_round_remaining_eligible,
      dr.id AS current_round_real_draw_id,
      dr.draw_number AS current_round_draw_number,
      dr.draw_status AS current_round_draw_status,
      dr.winning_ticket_number AS current_round_winning_ticket
    FROM draw_sessions s
    LEFT JOIN draw_rounds lr
      ON lr.id = (
        SELECT r2.id FROM draw_rounds r2
        WHERE r2.session_id = s.id
        ORDER BY r2.round_number DESC
        LIMIT 1
      )
    LEFT JOIN draw_results dr
      ON dr.id = (
        SELECT dr2.id FROM draw_results dr2
        WHERE dr2.participation_round_id = lr.id
          AND dr2.draw_type = 'real'
        ORDER BY dr2.id DESC
        LIMIT 1
      )
    WHERE s.deleted_at IS NULL
    ORDER BY s.id ASC
  `).all<{
    id: number;
    name: string;
    is_active: number;
    current_round_id: number | null;
    current_round_number: number | null;
    current_round_status: 'open' | 'completed' | 'canceled' | null;
    current_entry_count: number;
    current_round_completed_real_draws: number;
    current_round_remaining_eligible: number;
    current_round_real_draw_id: number | null;
    current_round_draw_number: number | null;
    current_round_draw_status: 'completed' | 'canceled' | null;
    current_round_winning_ticket: string | null;
  }>();

  const sessions = sessionsRes.results || [];
  const activeSessionRaw = sessions.find((s) => Number(s.is_active) === 1) || null;

  let completedRoundWinners: Array<{ id: number; draw_number: number; winning_ticket_number: string }> = [];
  if (activeSessionRaw?.current_round_id) {
    const winnersRes = await c.env.DB.prepare(`
      SELECT id, draw_number, winning_ticket_number
      FROM draw_results
      WHERE participation_round_id = ?
        AND draw_type = 'real'
        AND draw_status = 'completed'
      ORDER BY draw_number ASC
    `)
      .bind(activeSessionRaw.current_round_id)
      .all<{ id: number; draw_number: number; winning_ticket_number: string }>();
    completedRoundWinners = winnersRes.results || [];
  }

  const activeSession = activeSessionRaw
    ? { ...activeSessionRaw, completed_round_winners: completedRoundWinners }
    : null;

  return c.json({
    active_session: activeSession,
    sessions,
  });
});

// GET /api/draw/admin/sessions — List all sessions with current round & entry stats
drawRoutes.get('/admin/sessions', async (c) => {
  setNoStoreHeaders(c);

  const sessionsRes = await c.env.DB.prepare(`
    SELECT
      s.id,
      s.name,
      s.is_active,
      s.created_at,
      s.updated_at,
      lr.id AS current_round_id,
      lr.round_number AS current_round_number,
      lr.status AS current_round_status,
      (
        SELECT COUNT(*) FROM draw_entries e WHERE e.participation_round_id = lr.id
      ) AS current_entry_count,
      (
        SELECT COUNT(*) FROM draw_results dr
        WHERE dr.session_id = s.id AND dr.draw_type = 'real' AND dr.draw_status = 'completed'
      ) AS completed_real_draws
    FROM draw_sessions s
    LEFT JOIN draw_rounds lr
      ON lr.id = (
        SELECT r2.id FROM draw_rounds r2
        WHERE r2.session_id = s.id
        ORDER BY r2.round_number DESC
        LIMIT 1
      )
    WHERE s.deleted_at IS NULL
    ORDER BY s.id ASC
  `).all();

  return c.json(sessionsRes.results || []);
});

// POST /api/draw/admin/sessions — Create a new session + initial participation round #1
drawRoutes.post('/admin/sessions', async (c) => {
  let body: { name?: unknown; activate?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Geçersiz istek formatı.' }, 400);
  }

  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 100) {
    return c.json({ error: 'Oturum adı 1 ile 100 karakter arasında olmalıdır.' }, 400);
  }

  const duplicate = await c.env.DB.prepare(
    'SELECT id FROM draw_sessions WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL LIMIT 1'
  )
    .bind(name)
    .first<{ id: number }>();

  if (duplicate) {
    return c.json({ error: `"${name}" adında bir oturum zaten mevcut.` }, 409);
  }

  const actor = await getAdminActor(c);
  const shouldActivate = Boolean(body.activate);

  const createBatch: D1PreparedStatement[] = [];
  if (shouldActivate) {
    createBatch.push(
      c.env.DB.prepare(`
        UPDATE draw_sessions
        SET is_active = 0, updated_at = datetime('now')
        WHERE is_active = 1
          AND NOT EXISTS (SELECT 1 FROM draw_sessions WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL)
      `).bind(name)
    );
  }

  createBatch.push(
    c.env.DB.prepare(`
      INSERT INTO draw_sessions (name, is_active, created_by_admin_id)
      SELECT ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM draw_sessions WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL)
    `).bind(name, shouldActivate ? 1 : 0, actor.id, name)
  );

  const sessionStmtIdx = createBatch.length - 1;

  createBatch.push(
    c.env.DB.prepare(`
      INSERT INTO draw_rounds (session_id, round_number, status)
      SELECT s.id, 1, 'open'
      FROM draw_sessions s
      WHERE LOWER(s.name) = LOWER(?) AND s.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM draw_rounds r WHERE r.session_id = s.id)
    `).bind(name)
  );

  createBatch.push(
    c.env.DB.prepare(`
      INSERT INTO draw_audit_logs (session_id, participation_round_id, action, details_json, admin_id, admin_username)
      SELECT s.id, r.id, ?, ?, ?, ?
      FROM draw_sessions s
      INNER JOIN draw_rounds r ON r.session_id = s.id AND r.round_number = 1
      WHERE LOWER(s.name) = LOWER(?) AND s.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM draw_audit_logs al
          WHERE al.session_id = s.id AND al.action IN ('session_created', 'session_created_and_activated')
        )
    `).bind(
      shouldActivate ? 'session_created_and_activated' : 'session_created',
      JSON.stringify({ session_name: name, round_number: 1, activated: shouldActivate }),
      actor.id,
      actor.username,
      name
    )
  );

  const createBatchRes = await c.env.DB.batch(createBatch);
  if (!createBatchRes[sessionStmtIdx]?.meta?.changes) {
    return c.json({ error: `"${name}" adında bir oturum zaten mevcut.` }, 409);
  }

  const createdRow = await c.env.DB.prepare(`
    SELECT s.id AS session_id, r.id AS round_id, s.is_active
    FROM draw_sessions s
    INNER JOIN draw_rounds r ON r.session_id = s.id AND r.round_number = 1
    WHERE LOWER(s.name) = LOWER(?) AND s.deleted_at IS NULL
    LIMIT 1
  `)
    .bind(name)
    .first<{ session_id: number; round_id: number; is_active: number }>();

  return c.json(
    {
      ok: true,
      session_id: createdRow?.session_id ?? Number(createBatchRes[sessionStmtIdx].meta.last_row_id),
      round_id: createdRow?.round_id ?? null,
      is_active: createdRow?.is_active ?? (shouldActivate ? 1 : 0),
    },
    201
  );
});

// DELETE /api/draw/admin/sessions/:id — Soft-remove an INACTIVE session while preserving all historical draw & audit records
drawRoutes.delete('/admin/sessions/:id', async (c) => {
  setNoStoreHeaders(c);

  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  const session = await c.env.DB.prepare(
    'SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL'
  )
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı veya zaten kaldırılmış.' }, 404);
  }

  if (session.is_active === 1) {
    return c.json(
      {
        error: 'Aktif oturum kaldırılamaz. Önce aktif oturumu pasife alın veya başka bir oturuma geçin.',
        code: 'ACTIVE_SESSION_CANNOT_BE_DELETED',
      },
      409
    );
  }

  const actor = await getAdminActor(c);

  // Atomic DB-guarded soft-delete:
  // 1. Succeeds ONLY if session is still inactive (is_active = 0) and not already deleted (deleted_at IS NULL)
  // 2. Writes at most ONE 'session_removed' audit row only if the session is now soft-deleted and has no prior removal log
  const delBatchRes = await c.env.DB.batch([
    c.env.DB.prepare(`
      UPDATE draw_sessions
      SET deleted_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ? AND is_active = 0 AND deleted_at IS NULL
    `).bind(sessionId),
    c.env.DB.prepare(`
      INSERT INTO draw_audit_logs (session_id, action, details_json, admin_id, admin_username)
      SELECT s.id, 'session_removed', ?, ?, ?
      FROM draw_sessions s
      WHERE s.id = ?
        AND s.deleted_at IS NOT NULL
        AND s.is_active = 0
        AND NOT EXISTS (
          SELECT 1 FROM draw_audit_logs al
          WHERE al.session_id = s.id AND al.action = 'session_removed'
        )
    `).bind(
      JSON.stringify({ session_name: session.name }),
      actor.id,
      actor.username,
      sessionId
    ),
  ]);

  if (!delBatchRes[0]?.meta?.changes) {
    const current = await c.env.DB.prepare('SELECT is_active, deleted_at FROM draw_sessions WHERE id = ?')
      .bind(sessionId)
      .first<{ is_active: number; deleted_at: string | null }>();

    if (current && !current.deleted_at && current.is_active === 1) {
      return c.json(
        {
          error: 'Aktif oturum kaldırılamaz. Önce aktif oturumu pasife alın veya başka bir oturuma geçin.',
          code: 'ACTIVE_SESSION_CANNOT_BE_DELETED',
        },
        409
      );
    }
    return c.json({ error: 'Oturum bulunamadı veya zaten kaldırılmış.' }, 404);
  }

  return c.json({
    ok: true,
    removed_session_id: sessionId,
  });
});

// POST /api/draw/admin/sessions/deactivate — Deactivate whichever session is active
drawRoutes.post('/admin/sessions/deactivate', async (c) => {
  const actor = await getAdminActor(c);
  const prev = await c.env.DB.prepare(
    'SELECT id, name FROM draw_sessions WHERE is_active = 1 LIMIT 1'
  ).first<{ id: number; name: string }>();

  await c.env.DB.prepare(
    "UPDATE draw_sessions SET is_active = 0, updated_at = datetime('now') WHERE is_active = 1"
  ).run();

  if (prev) {
    await c.env.DB.prepare(`
      INSERT INTO draw_audit_logs (session_id, action, details_json, admin_id, admin_username)
      VALUES (?, 'session_deactivated', ?, ?, ?)
    `)
      .bind(prev.id, JSON.stringify({ session_name: prev.name }), actor.id, actor.username)
      .run();
  }

  return c.json({ ok: true });
});

// POST /api/draw/admin/sessions/:id/activate — Atomically activate a single session
drawRoutes.post('/admin/sessions/:id/activate', async (c) => {
  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  const session = await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı.' }, 404);
  }

  const actor = await getAdminActor(c);

  // Ensure session has at least one round (if newly imported/created without round)
  // IMPORTANT: Never reopen a completed/canceled round!
  const latestRound = await c.env.DB.prepare(
    'SELECT * FROM draw_rounds WHERE session_id = ? ORDER BY round_number DESC LIMIT 1'
  )
    .bind(sessionId)
    .first<DrawRound>();

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(`
      UPDATE draw_sessions
      SET is_active = 0, updated_at = datetime('now')
      WHERE is_active = 1
        AND id != ?
        AND EXISTS (SELECT 1 FROM draw_sessions target WHERE target.id = ? AND target.deleted_at IS NULL)
    `).bind(sessionId, sessionId),
    c.env.DB.prepare(`
      UPDATE draw_sessions
      SET is_active = 1, updated_at = datetime('now')
      WHERE id = ? AND deleted_at IS NULL
    `).bind(sessionId),
  ];

  if (!latestRound) {
    statements.push(
      c.env.DB.prepare(`
        INSERT INTO draw_rounds (session_id, round_number, status)
        SELECT ?, 1, 'open'
        WHERE EXISTS (SELECT 1 FROM draw_sessions s WHERE s.id = ? AND s.deleted_at IS NULL)
      `).bind(sessionId, sessionId)
    );
  }

  statements.push(
    c.env.DB.prepare(`
      INSERT INTO draw_audit_logs (session_id, participation_round_id, action, details_json, admin_id, admin_username)
      SELECT s.id, ?, 'session_activated', ?, ?, ?
      FROM draw_sessions s
      WHERE s.id = ? AND s.deleted_at IS NULL AND s.is_active = 1
    `).bind(
      latestRound?.id ?? null,
      JSON.stringify({
        session_name: session.name,
        round_number: latestRound?.round_number ?? 1,
        round_status: latestRound?.status ?? 'open',
      }),
      actor.id,
      actor.username,
      sessionId
    )
  );

  const actBatchRes = await c.env.DB.batch(statements);
  if (!actBatchRes[1]?.meta?.changes) {
    return c.json({ error: 'Oturum bulunamadı veya kaldırılmış.' }, 404);
  }

  return c.json({
    ok: true,
    session_id: sessionId,
    round_status: latestRound?.status ?? 'open',
  });
});

// GET /api/draw/admin/sessions/:id — Full management view for a session
drawRoutes.get('/admin/sessions/:id', async (c) => {
  setNoStoreHeaders(c);

  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  const session = await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı.' }, 404);
  }

  const roundsRes = await c.env.DB.prepare(`
    SELECT
      r.*,
      (SELECT COUNT(*) FROM draw_entries e WHERE e.participation_round_id = r.id) AS entry_count
    FROM draw_rounds r
    WHERE r.session_id = ?
    ORDER BY r.round_number DESC
  `)
    .bind(sessionId)
    .all<DrawRound & { entry_count: number }>();

  const rounds = roundsRes.results || [];
  const requestedRoundId = c.req.query('round_id') ? Number(c.req.query('round_id')) : null;
  const selectedRound =
    (requestedRoundId ? rounds.find((r) => r.id === requestedRoundId) : null) || rounds[0] || null;

  let entries: Array<Pick<DrawEntry, 'id' | 'ticket_number_original' | 'ticket_number_normalized' | 'participant_name' | 'created_at'>> = [];
  let selectedRoundRealDraw: (DrawResult & { round_number?: number }) | null = null;
  let selectedRoundRealDraws: Array<DrawResult & { round_number: number }> = [];
  let wonEntryIds: number[] = [];

  if (selectedRound) {
    const entriesRes = await c.env.DB.prepare(`
      SELECT id, ticket_number_original, ticket_number_normalized, participant_name, created_at
      FROM draw_entries
      WHERE participation_round_id = ?
      ORDER BY id DESC
    `)
      .bind(selectedRound.id)
      .all<Pick<DrawEntry, 'id' | 'ticket_number_original' | 'ticket_number_normalized' | 'participant_name' | 'created_at'>>();

    entries = entriesRes.results || [];

    const searchQuery = (c.req.query('search') || '').trim();
    if (searchQuery) {
      const normQ = normalizeSearchText(searchQuery);
      entries = entries.filter((item) => {
        const hay = normalizeSearchText(
          `${item.ticket_number_original} ${item.ticket_number_normalized} ${item.participant_name}`
        );
        return hay.includes(normQ);
      });
    }

    const roundRealDrawsRes = await c.env.DB.prepare(`
      SELECT dr.*, r.round_number
      FROM draw_results dr
      INNER JOIN draw_rounds r ON r.id = dr.participation_round_id
      WHERE dr.participation_round_id = ? AND dr.draw_type = 'real'
      ORDER BY dr.id DESC
    `)
      .bind(selectedRound.id)
      .all<DrawResult & { round_number: number }>();

    selectedRoundRealDraws = roundRealDrawsRes.results || [];
    selectedRoundRealDraw = selectedRoundRealDraws[0] || null;

    // Session-level winner exclusion: any ticket already won in THIS session is ineligible for remaining draws in this session
    const sessionWinnersRes = await c.env.DB.prepare(`
      SELECT winning_ticket_normalized
      FROM draw_results
      WHERE session_id = ? AND draw_type = 'real' AND draw_status = 'completed'
    `)
      .bind(sessionId)
      .all<{ winning_ticket_normalized: string }>();

    const sessionWonTicketSet = new Set(
      (sessionWinnersRes.results || []).map((w) => String(w.winning_ticket_normalized))
    );

    const roundAllEntriesRes = await c.env.DB.prepare(
      'SELECT id, ticket_number_normalized FROM draw_entries WHERE participation_round_id = ?'
    )
      .bind(selectedRound.id)
      .all<{ id: number; ticket_number_normalized: string }>();

    wonEntryIds = (roundAllEntriesRes.results || [])
      .filter((e) => sessionWonTicketSet.has(String(e.ticket_number_normalized)))
      .map((e) => Number(e.id));
  }

  const totalEntriesInRound = selectedRound?.entry_count ?? 0;
  const completedRealDrawsInRound = selectedRoundRealDraws.filter((d) => d.draw_status === 'completed').length;
  const remainingEligibleCount = Math.max(0, totalEntriesInRound - wonEntryIds.length);

  const sessionDrawsRes = await c.env.DB.prepare(`
    SELECT
      dr.id,
      dr.session_id,
      dr.participation_round_id,
      r.round_number,
      dr.draw_number,
      dr.draw_type,
      dr.draw_status,
      dr.winning_ticket_number,
      dr.winning_participant_name,
      dr.participant_count,
      dr.participant_pool_hash,
      dr.started_at,
      dr.completed_at,
      dr.canceled_at,
      dr.cancel_reason,
      dr.created_by_admin_username,
      dr.canceled_by_admin_username
    FROM draw_results dr
    INNER JOIN draw_rounds r ON r.id = dr.participation_round_id
    WHERE dr.session_id = ?
    ORDER BY dr.id DESC
  `)
    .bind(sessionId)
    .all();

  return c.json({
    session,
    rounds,
    selected_round: selectedRound,
    total_entries_in_round: totalEntriesInRound,
    remaining_eligible_count: remainingEligibleCount,
    completed_real_draws_in_round: completedRealDrawsInRound,
    won_entry_ids: wonEntryIds,
    entries,
    selected_round_real_draw: selectedRoundRealDraw,
    selected_round_real_draws: selectedRoundRealDraws,
    session_draws: sessionDrawsRes.results || [],
  });
});

// POST /api/draw/admin/sessions/:id/draw — Execute Real Draw (atomic round lock) or Test Draw
drawRoutes.post('/admin/sessions/:id/draw', async (c) => {
  setNoStoreHeaders(c);

  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  let body: { draw_type?: unknown; round_id?: unknown; allow_repeat?: unknown; expected_real_draw_count?: unknown } = {};
  try {
    body = await c.req.json();
  } catch {
    // Allow empty body defaulting to 'real'
  }

  const drawType = body.draw_type === 'test' ? 'test' : body.draw_type === undefined || body.draw_type === 'real' ? 'real' : null;
  if (!drawType) {
    return c.json({ error: 'Geçersiz çekiliş türü (real veya test olmalıdır).' }, 400);
  }

  const allowRepeat = Boolean(body.allow_repeat);
  let expectedRealDrawCount: number | null = null;
  if (body.expected_real_draw_count !== undefined && body.expected_real_draw_count !== null && body.expected_real_draw_count !== '') {
    const parsedExpected = Number(body.expected_real_draw_count);
    if (!Number.isInteger(parsedExpected) || parsedExpected < 0) {
      return c.json({ error: 'Geçersiz beklenen çekiliş sayısı.' }, 400);
    }
    expectedRealDrawCount = parsedExpected;
  }

  if (body.round_id !== undefined && body.round_id !== null && body.round_id !== '') {
    const parsedRoundId = Number(body.round_id);
    if (!Number.isInteger(parsedRoundId) || parsedRoundId <= 0) {
      return c.json({ error: 'Geçersiz katılım dönemi ID.' }, 400);
    }
  }

  const session = await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı.' }, 404);
  }

  const actor = await getAdminActor(c);

  if (drawType === 'real') {
    // Retry up to 3 times ONLY if a last-millisecond participant entry arrives while reading the pool
    for (let attempt = 0; attempt < 3; attempt++) {
      const liveSession =
        attempt === 0
          ? session
          : await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
              .bind(sessionId)
              .first<DrawSession>();

      if (!liveSession || liveSession.is_active !== 1) {
        return c.json(
          {
            error: 'Gerçek çekiliş başlatmak için önce bu oturumu aktif oturum olarak seçmelisiniz.',
            code: 'SESSION_NOT_ACTIVE',
          },
          409
        );
      }

      const openRound = await c.env.DB.prepare(
        "SELECT * FROM draw_rounds WHERE session_id = ? AND status = 'open' ORDER BY round_number DESC LIMIT 1"
      )
        .bind(sessionId)
        .first<DrawRound>();

      if (!openRound) {
        const latestRound = await c.env.DB.prepare(
          'SELECT * FROM draw_rounds WHERE session_id = ? ORDER BY round_number DESC LIMIT 1'
        )
          .bind(sessionId)
          .first<DrawRound>();

        // ── MULTI-DRAW ON LOCKED (COMPLETED) ROUND ─────────────────────────
        // When allow_repeat === true and the latest round is locked ('completed'),
        // draw the next prize winner strictly from remaining entries that have NOT won
        // any completed real draw in this round. QR participation stays closed!
        if (allowRepeat && latestRound && latestRound.status === 'completed') {
          if (
            body.round_id !== undefined &&
            body.round_id !== null &&
            body.round_id !== '' &&
            Number(body.round_id) !== latestRound.id
          ) {
            return c.json(
              {
                error: 'Seçilen katılım dönemi güncel dönem değil. Lütfen ekranı yenileyin.',
                code: 'ROUND_MISMATCH',
              },
              409
            );
          }

          const priorCountRow = await c.env.DB.prepare(`
            SELECT COUNT(*) AS cnt
            FROM draw_results
            WHERE participation_round_id = ?
              AND draw_type = 'real'
              AND draw_status = 'completed'
          `)
            .bind(latestRound.id)
            .first<{ cnt: number }>();

          const existingCompletedCount = Number(priorCountRow?.cnt ?? 0);
          if (expectedRealDrawCount !== null && expectedRealDrawCount !== existingCompletedCount) {
            const latestResult = await c.env.DB.prepare(
              "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' ORDER BY id DESC LIMIT 1"
            )
              .bind(latestRound.id)
              .first<{ id: number }>();
            return c.json(
              {
                error: 'Bu dönem için yeni bir çekiliş zaten gerçekleştirilmiş. Ekran güncellendi.',
                code: 'DRAW_ALREADY_STARTED',
                existing_result_id: latestResult?.id ?? null,
              },
              409
            );
          }

          const eligibleRes = await c.env.DB.prepare(`
            SELECT e.id, e.ticket_number_original, e.ticket_number_normalized, e.participant_name
            FROM draw_entries e
            WHERE e.participation_round_id = ?
              AND NOT EXISTS (
                SELECT 1 FROM draw_results dr
                WHERE dr.session_id = e.session_id
                  AND dr.draw_type = 'real'
                  AND dr.draw_status = 'completed'
                  AND dr.winning_ticket_normalized = e.ticket_number_normalized
              )
            ORDER BY e.id ASC
          `)
            .bind(latestRound.id)
            .all<Pick<DrawEntry, 'id' | 'ticket_number_original' | 'ticket_number_normalized' | 'participant_name'>>();

          const eligibleEntries = eligibleRes.results || [];
          if (eligibleEntries.length === 0) {
            return c.json(
              {
                error: 'Bu katılım dönemindeki tüm biletler zaten kazandı. Yeni çekiliş için yeni katılım dönemi başlatın.',
                code: 'NO_ELIGIBLE_ENTRIES',
              },
              400
            );
          }

          const participantCount = eligibleEntries.length;
          const poolHash = await computePoolHash(eligibleEntries);
          const winnerIndex = secureRandomIndex(participantCount);
          const winner = eligibleEntries[winnerIndex];
          const wheelTickets = buildWheelTicketList(
            eligibleEntries.map((e) => e.ticket_number_original),
            winner.ticket_number_original,
            36
          );

          let repeatBatchRes: D1Result[];
          try {
            repeatBatchRes = await c.env.DB.batch([
              c.env.DB.prepare(`
                INSERT INTO draw_results (
                  session_id,
                  participation_round_id,
                  draw_number,
                  draw_type,
                  draw_status,
                  winning_entry_id,
                  winning_ticket_number,
                  winning_ticket_normalized,
                  winning_participant_name,
                  participant_count,
                  participant_pool_hash,
                  wheel_tickets_json,
                  created_by_admin_id,
                  created_by_admin_username
                )
                SELECT
                  ?,
                  ?,
                  (SELECT COALESCE(MAX(dr2.draw_number), 0) + 1 FROM draw_results dr2 WHERE dr2.session_id = ?),
                  'real',
                  'completed',
                  ?,
                  ?,
                  ?,
                  ?,
                  ?,
                  ?,
                  ?,
                  ?,
                  ?
                WHERE EXISTS (
                  SELECT 1 FROM draw_rounds r
                  INNER JOIN draw_sessions s ON s.id = r.session_id
                  WHERE r.id = ?
                    AND r.session_id = ?
                    AND r.status = 'completed'
                    AND s.is_active = 1
                    AND s.deleted_at IS NULL
                )
                AND (
                  SELECT COUNT(*) FROM draw_results dr_cnt
                  WHERE dr_cnt.participation_round_id = ?
                    AND dr_cnt.draw_type = 'real'
                    AND dr_cnt.draw_status = 'completed'
                ) = ?
                AND NOT EXISTS (
                  SELECT 1 FROM draw_results dr_dup
                  WHERE dr_dup.session_id = ?
                    AND dr_dup.draw_type = 'real'
                    AND dr_dup.draw_status = 'completed'
                    AND dr_dup.winning_ticket_normalized = ?
                )
              `).bind(
                sessionId,
                latestRound.id,
                sessionId,
                winner.id,
                winner.ticket_number_original,
                winner.ticket_number_normalized,
                winner.participant_name,
                participantCount,
                poolHash,
                JSON.stringify(wheelTickets),
                actor.id,
                actor.username,
                latestRound.id,
                sessionId,
                latestRound.id,
                existingCompletedCount,
                sessionId,
                winner.ticket_number_normalized
              ),
              c.env.DB.prepare(`
                INSERT INTO draw_audit_logs (
                  session_id, participation_round_id, draw_result_id, action, details_json, admin_id, admin_username
                )
                SELECT
                  dr.session_id,
                  dr.participation_round_id,
                  dr.id,
                  'draw_completed',
                  json_object(
                    'draw_number', dr.draw_number,
                    'round_number', ?,
                    'winning_ticket_number', dr.winning_ticket_number,
                    'participant_count', dr.participant_count,
                    'participant_pool_hash', dr.participant_pool_hash,
                    'repeat_draw_on_locked_round', 1
                  ),
                  ?,
                  ?
                FROM (
                  SELECT * FROM draw_results
                  WHERE participation_round_id = ?
                    AND draw_type = 'real'
                    AND draw_status = 'completed'
                    AND winning_entry_id = ?
                  ORDER BY id DESC
                  LIMIT 1
                ) dr
                WHERE NOT EXISTS (
                  SELECT 1 FROM draw_audit_logs al
                  WHERE al.draw_result_id = dr.id AND al.action = 'draw_completed'
                )
              `).bind(latestRound.round_number, actor.id, actor.username, latestRound.id, winner.id),
            ]);
          } catch (err: any) {
            const msg = String(err?.message || err || '');
            if (msg.includes('UNIQUE') || msg.includes('unique')) {
              const latestOnRace = await c.env.DB.prepare(
                "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' ORDER BY id DESC LIMIT 1"
              )
                .bind(latestRound.id)
                .first<{ id: number }>();
              return c.json(
                {
                  error: 'Eş zamanlı çekiliş isteği tespit edildi. Lütfen ekranı kontrol edin.',
                  code: 'DRAW_ALREADY_STARTED',
                  existing_result_id: latestOnRace?.id ?? null,
                },
                409
              );
            }
            return c.json(
              {
                error: 'Çekiliş kaydedilirken veritabanı hatası oluştu. Lütfen tekrar deneyin.',
                code: 'DRAW_DB_ERROR',
              },
              500
            );
          }

          if ((repeatBatchRes[0]?.meta?.changes ?? 0) === 1) {
            const savedResult = await c.env.DB.prepare(`
              SELECT id, draw_number
              FROM draw_results
              WHERE participation_round_id = ?
                AND draw_type = 'real'
                AND winning_entry_id = ?
              ORDER BY id DESC
              LIMIT 1
            `)
              .bind(latestRound.id, winner.id)
              .first<{ id: number; draw_number: number }>();

            const resultId = savedResult?.id ?? Number(repeatBatchRes[0].meta.last_row_id);
            const drawNumber = savedResult?.draw_number ?? existingCompletedCount + 1;

            return c.json({
              ok: true,
              stage: {
                id: resultId,
                session_id: sessionId,
                session_name: liveSession.name,
                participation_round_id: latestRound.id,
                round_number: latestRound.round_number,
                draw_number: drawNumber,
                draw_type: 'real',
                draw_status: 'completed',
                winning_ticket_number: winner.ticket_number_original,
                participant_count: participantCount,
                participant_pool_hash: poolHash,
                wheel_tickets: wheelTickets,
              },
            });
          }

          const latestAfterContention = await c.env.DB.prepare(
            "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' ORDER BY id DESC LIMIT 1"
          )
            .bind(latestRound.id)
            .first<{ id: number }>();

          return c.json(
            {
              error: 'Bu dönem için eş zamanlı bir çekiliş zaten başlatıldı. Lütfen ekranı kontrol edin.',
              code: 'DRAW_ALREADY_STARTED',
              existing_result_id: latestAfterContention?.id ?? null,
            },
            409
          );
        }

        if (latestRound) {
          const existingResult = await c.env.DB.prepare(
            "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' ORDER BY id DESC LIMIT 1"
          )
            .bind(latestRound.id)
            .first<{ id: number }>();

          if (existingResult) {
            return c.json(
              {
                error: 'Bu katılım döneminde gerçek çekiliş zaten gerçekleştirilmiş.',
                code: 'DRAW_ALREADY_COMPLETED',
                existing_result_id: existingResult.id,
              },
              409
            );
          }
        }

        return c.json(
          {
            error: 'Açık bir katılım dönemi bulunmuyor. Yeni çekiliş için yeni katılım dönemi başlatın.',
            code: 'NO_OPEN_ROUND',
          },
          409
        );
      }

      if (body.round_id !== undefined && body.round_id !== null && body.round_id !== '' && Number(body.round_id) !== openRound.id) {
        return c.json(
          {
            error: 'Seçilen katılım dönemi artık açık değil. Lütfen ekranı yenileyin.',
            code: 'ROUND_MISMATCH',
          },
          409
        );
      }

      // Read candidate pool snapshot deterministically (all entries for concurrency lock + session-level eligible pool)
      const allRoundEntriesRes = await c.env.DB.prepare(`
        SELECT id, ticket_number_original, ticket_number_normalized, participant_name
        FROM draw_entries
        WHERE participation_round_id = ?
        ORDER BY id ASC
      `)
        .bind(openRound.id)
        .all<Pick<DrawEntry, 'id' | 'ticket_number_original' | 'ticket_number_normalized' | 'participant_name'>>();

      const allRoundEntries = allRoundEntriesRes.results || [];
      if (allRoundEntries.length === 0) {
        return c.json(
          {
            error: 'Katılımcı havuzu boşken çekiliş başlatılamaz.',
            code: 'EMPTY_POOL',
          },
          400
        );
      }

      const priorSessionWinnersRes = await c.env.DB.prepare(`
        SELECT winning_ticket_normalized
        FROM draw_results
        WHERE session_id = ? AND draw_type = 'real' AND draw_status = 'completed'
      `)
        .bind(sessionId)
        .all<{ winning_ticket_normalized: string }>();

      const priorSessionWonSet = new Set(
        (priorSessionWinnersRes.results || []).map((r) => String(r.winning_ticket_normalized))
      );

      const entries = allRoundEntries.filter((e) => !priorSessionWonSet.has(String(e.ticket_number_normalized)));
      if (entries.length === 0) {
        return c.json(
          {
            error: 'Bu oturumda uygun (daha önce kazanmamış) bilet bulunmuyor. Yeni oturum açarak devam edebilirsiniz.',
            code: 'NO_ELIGIBLE_ENTRIES',
          },
          400
        );
      }

      const totalRoundEntryCount = allRoundEntries.length;
      const expectedMaxEntryId = allRoundEntries[totalRoundEntryCount - 1].id;
      const participantCount = entries.length;

      // Precompute cryptographic pool hash & unbiased CSPRNG winner over this exact eligible snapshot
      const poolHash = await computePoolHash(entries);
      const winnerIndex = secureRandomIndex(participantCount);
      const winner = entries[winnerIndex];
      const wheelTickets = buildWheelTicketList(
        entries.map((e) => e.ticket_number_original),
        winner.ticket_number_original,
        36
      );

      // SINGLE ATOMIC TRANSACTION (DB.batch):
      // Closes participation round + inserts permanent DrawResult + inserts AuditLog together.
      // Any mid-transaction error rolls back ALL statements so round status never gets stuck!
      let batchRes: D1Result[];
      try {
        batchRes = await c.env.DB.batch([
          c.env.DB.prepare(`
            UPDATE draw_rounds
            SET status = 'completed', completed_at = datetime('now')
            WHERE id = ?
              AND session_id = ?
              AND status = 'open'
              AND EXISTS (SELECT 1 FROM draw_sessions s WHERE s.id = ? AND s.is_active = 1 AND s.deleted_at IS NULL)
              AND (SELECT COUNT(*) FROM draw_entries e WHERE e.participation_round_id = ?) = ?
              AND COALESCE((SELECT MAX(e.id) FROM draw_entries e WHERE e.participation_round_id = ?), 0) = ?
              AND NOT EXISTS (SELECT 1 FROM draw_results dr WHERE dr.participation_round_id = ? AND dr.draw_type = 'real')
              AND NOT EXISTS (SELECT 1 FROM draw_results dr_s WHERE dr_s.session_id = ? AND dr_s.draw_type = 'real' AND dr_s.draw_status = 'completed' AND dr_s.winning_ticket_normalized = ?)
          `).bind(
            openRound.id,
            sessionId,
            sessionId,
            openRound.id,
            totalRoundEntryCount,
            openRound.id,
            expectedMaxEntryId,
            openRound.id,
            sessionId,
            winner.ticket_number_normalized
          ),
          c.env.DB.prepare(`
            INSERT INTO draw_results (
              session_id,
              participation_round_id,
              draw_number,
              draw_type,
              draw_status,
              winning_entry_id,
              winning_ticket_number,
              winning_ticket_normalized,
              winning_participant_name,
              participant_count,
              participant_pool_hash,
              wheel_tickets_json,
              created_by_admin_id,
              created_by_admin_username
            )
            SELECT
              ?,
              ?,
              (SELECT COALESCE(MAX(dr2.draw_number), 0) + 1 FROM draw_results dr2 WHERE dr2.session_id = ?),
              'real',
              'completed',
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?
            WHERE EXISTS (
              SELECT 1 FROM draw_rounds r
              INNER JOIN draw_sessions s ON s.id = r.session_id
              WHERE r.id = ?
                AND r.session_id = ?
                AND r.status = 'completed'
                AND s.is_active = 1
                AND s.deleted_at IS NULL
            )
            AND (SELECT COUNT(*) FROM draw_entries e WHERE e.participation_round_id = ?) = ?
            AND COALESCE((SELECT MAX(e.id) FROM draw_entries e WHERE e.participation_round_id = ?), 0) = ?
            AND NOT EXISTS (
              SELECT 1 FROM draw_results dr3
              WHERE dr3.participation_round_id = ? AND dr3.draw_type = 'real'
            )
            AND NOT EXISTS (
              SELECT 1 FROM draw_results dr4
              WHERE dr4.session_id = ? AND dr4.draw_type = 'real' AND dr4.draw_status = 'completed' AND dr4.winning_ticket_normalized = ?
            )
          `).bind(
            sessionId,
            openRound.id,
            sessionId,
            winner.id,
            winner.ticket_number_original,
            winner.ticket_number_normalized,
            winner.participant_name,
            participantCount,
            poolHash,
            JSON.stringify(wheelTickets),
            actor.id,
            actor.username,
            openRound.id,
            sessionId,
            openRound.id,
            totalRoundEntryCount,
            openRound.id,
            expectedMaxEntryId,
            openRound.id,
            sessionId,
            winner.ticket_number_normalized
          ),
          c.env.DB.prepare(`
            INSERT INTO draw_audit_logs (
              session_id, participation_round_id, draw_result_id, action, details_json, admin_id, admin_username
            )
            SELECT
              dr.session_id,
              dr.participation_round_id,
              dr.id,
              'draw_completed',
              json_object(
                'draw_number', dr.draw_number,
                'round_number', ?,
                'winning_ticket_number', dr.winning_ticket_number,
                'participant_count', dr.participant_count,
                'participant_pool_hash', dr.participant_pool_hash
              ),
              ?,
              ?
            FROM draw_results dr
            WHERE dr.participation_round_id = ?
              AND dr.draw_type = 'real'
              AND dr.participant_pool_hash = ?
              AND NOT EXISTS (
                SELECT 1 FROM draw_audit_logs al
                WHERE al.draw_result_id = dr.id AND al.action = 'draw_completed'
              )
          `).bind(openRound.round_number, actor.id, actor.username, openRound.id, poolHash),
        ]);
      } catch (err: any) {
        const msg = String(err?.message || err || '');
        if (msg.includes('UNIQUE') || msg.includes('unique')) {
          const existingOnRace = await c.env.DB.prepare(
            "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' LIMIT 1"
          )
            .bind(openRound.id)
            .first<{ id: number }>();

          return c.json(
            {
              error: 'Bu katılım dönemi için çekiliş zaten başlatılmış veya tamamlanmış.',
              code: 'DRAW_ALREADY_STARTED',
              existing_result_id: existingOnRace?.id ?? null,
            },
            409
          );
        }
        return c.json(
          {
            error:
              'Çekiliş kaydedilirken veritabanı hatası oluştu. Katılım dönemi açık tutuldu ve havuz korundu; lütfen tekrar deneyin.',
            code: 'DRAW_DB_ERROR',
          },
          500
        );
      }

      const roundLocked = (batchRes[0]?.meta?.changes ?? 0) === 1;
      const resultInserted = (batchRes[1]?.meta?.changes ?? 0) === 1;

      if (roundLocked && resultInserted) {
        const savedResult = await c.env.DB.prepare(
          "SELECT id, draw_number FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' LIMIT 1"
        )
          .bind(openRound.id)
          .first<{ id: number; draw_number: number }>();

        const resultId = savedResult?.id ?? Number(batchRes[1].meta.last_row_id);
        const drawNumber = savedResult?.draw_number ?? 1;

        // Return stage-safe payload (NO personal names in stage response!)
        return c.json({
          ok: true,
          stage: {
            id: resultId,
            session_id: sessionId,
            session_name: liveSession.name,
            participation_round_id: openRound.id,
            round_number: openRound.round_number,
            draw_number: drawNumber,
            draw_type: 'real',
            draw_status: 'completed',
            winning_ticket_number: winner.ticket_number_original,
            participant_count: participantCount,
            participant_pool_hash: poolHash,
            wheel_tickets: wheelTickets,
          },
        });
      }

      // Check if a concurrent request already completed the draw for this round
      const existingResult = await c.env.DB.prepare(
        "SELECT id FROM draw_results WHERE participation_round_id = ? AND draw_type = 'real' LIMIT 1"
      )
        .bind(openRound.id)
        .first<{ id: number }>();

      if (existingResult) {
        return c.json(
          {
            error: 'Bu katılım dönemi için çekiliş zaten başlatılmış veya tamamlanmış.',
            code: 'DRAW_ALREADY_STARTED',
            existing_result_id: existingResult.id,
          },
          409
        );
      }
      // Otherwise, a last-millisecond entry changed the open pool snapshot; loop retries cleanly!
    }

    return c.json(
      {
        error: 'Yoğun eş zamanlı katılım nedeniyle çekiliş kilidi alınamadı. Lütfen tekrar deneyin.',
        code: 'DRAW_CONTENTION_RETRY',
      },
      409
    );
  }

  // ── TEST DRAW (drawType === 'test') ──────────────────────────────────────────
  // Does NOT close participation round, does NOT alter entries or active session!
  const targetRound = body.round_id
    ? await c.env.DB.prepare('SELECT * FROM draw_rounds WHERE id = ? AND session_id = ?')
        .bind(Number(body.round_id), sessionId)
        .first<DrawRound>()
    : await c.env.DB.prepare(
        'SELECT * FROM draw_rounds WHERE session_id = ? ORDER BY round_number DESC LIMIT 1'
      )
        .bind(sessionId)
        .first<DrawRound>();

  if (!targetRound) {
    return c.json({ error: 'Test çekilişi için katılım dönemi bulunamadı.' }, 404);
  }

  const entriesRes = await c.env.DB.prepare(`
    SELECT e.id, e.ticket_number_original, e.ticket_number_normalized, e.participant_name
    FROM draw_entries e
    WHERE e.participation_round_id = ?
      AND NOT EXISTS (
        SELECT 1 FROM draw_results dr
        WHERE dr.session_id = e.session_id
          AND dr.draw_type = 'real'
          AND dr.draw_status = 'completed'
          AND dr.winning_ticket_normalized = e.ticket_number_normalized
      )
    ORDER BY e.id ASC
  `)
    .bind(targetRound.id)
    .all<Pick<DrawEntry, 'id' | 'ticket_number_original' | 'ticket_number_normalized' | 'participant_name'>>();

  const entries = entriesRes.results || [];
  if (entries.length === 0) {
    return c.json(
      {
        error:
          targetRound.status === 'completed'
            ? 'Test çekilişi için kalan uygun bilet bulunmuyor.'
            : 'Test çekilişi için havuzda en az 1 katılımcı bulunmalıdır.',
        code: targetRound.status === 'completed' ? 'NO_ELIGIBLE_ENTRIES' : 'EMPTY_POOL',
      },
      400
    );
  }

  const participantCount = entries.length;
  const poolHash = await computePoolHash(entries);
  const winnerIndex = secureRandomIndex(participantCount);
  const winner = entries[winnerIndex];
  const wheelTickets = buildWheelTicketList(
    entries.map((e) => e.ticket_number_original),
    winner.ticket_number_original,
    36
  );

  let testBatchRes: D1Result[];
  try {
    testBatchRes = await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO draw_results (
          session_id,
          participation_round_id,
          draw_number,
          draw_type,
          draw_status,
          winning_entry_id,
          winning_ticket_number,
          winning_ticket_normalized,
          winning_participant_name,
          participant_count,
          participant_pool_hash,
          wheel_tickets_json,
          created_by_admin_id,
          created_by_admin_username
        )
        VALUES (
          ?,
          ?,
          (SELECT COALESCE(MAX(dr2.draw_number), 0) + 1 FROM draw_results dr2 WHERE dr2.session_id = ?),
          'test',
          'completed',
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?
        )
      `).bind(
        sessionId,
        targetRound.id,
        sessionId,
        winner.id,
        winner.ticket_number_original,
        winner.ticket_number_normalized,
        winner.participant_name,
        participantCount,
        poolHash,
        JSON.stringify(wheelTickets),
        actor.id,
        actor.username
      ),
      c.env.DB.prepare(`
        INSERT INTO draw_audit_logs (
          session_id, participation_round_id, draw_result_id, action, details_json, admin_id, admin_username
        )
        SELECT
          dr.session_id,
          dr.participation_round_id,
          dr.id,
          'test_draw_completed',
          json_object(
            'draw_number', dr.draw_number,
            'round_number', ?,
            'winning_ticket_number', dr.winning_ticket_number,
            'participant_count', dr.participant_count,
            'round_remained_status', ?
          ),
          ?,
          ?
        FROM (
          SELECT * FROM draw_results
          WHERE session_id = ? AND participation_round_id = ? AND draw_type = 'test'
          ORDER BY id DESC
          LIMIT 1
        ) dr
      `).bind(
        targetRound.round_number,
        targetRound.status,
        actor.id,
        actor.username,
        sessionId,
        targetRound.id
      ),
    ]);
  } catch {
    return c.json(
      {
        error: 'Test çekilişi kaydedilirken veritabanı hatası oluştu. Lütfen tekrar deneyin.',
        code: 'DRAW_DB_ERROR',
      },
      500
    );
  }

  const resultId = Number(testBatchRes[0]?.meta?.last_row_id ?? 0);
  const savedTestRow = await c.env.DB.prepare('SELECT draw_number FROM draw_results WHERE id = ? LIMIT 1')
    .bind(resultId)
    .first<{ draw_number: number }>();
  const drawNumber = savedTestRow?.draw_number ?? 1;

  return c.json({
    ok: true,
    stage: {
      id: resultId,
      session_id: sessionId,
      session_name: session.name,
      participation_round_id: targetRound.id,
      round_number: targetRound.round_number,
      draw_number: drawNumber,
      draw_type: 'test',
      draw_status: 'completed',
      winning_ticket_number: winner.ticket_number_original,
      participant_count: participantCount,
      participant_pool_hash: poolHash,
      wheel_tickets: wheelTickets,
    },
  });
});

// GET /api/draw/admin/stage/:resultId — Projection-safe stage/winner view (persists across reload, NO names)
drawRoutes.get('/admin/stage/:resultId', async (c) => {
  setNoStoreHeaders(c);

  const resultId = Number(c.req.param('resultId'));
  if (!Number.isInteger(resultId) || resultId <= 0) {
    return c.json({ error: 'Geçersiz çekiliş sonucu ID.' }, 400);
  }

  const row = await c.env.DB.prepare(`
    SELECT
      dr.id,
      dr.session_id,
      s.name AS session_name,
      dr.participation_round_id,
      r.round_number,
      dr.draw_number,
      dr.draw_type,
      dr.draw_status,
      dr.winning_ticket_number,
      dr.participant_count,
      dr.participant_pool_hash,
      dr.wheel_tickets_json,
      dr.started_at,
      dr.completed_at,
      dr.canceled_at
    FROM draw_results dr
    INNER JOIN draw_sessions s ON s.id = dr.session_id
    INNER JOIN draw_rounds r ON r.id = dr.participation_round_id
    WHERE dr.id = ?
    LIMIT 1
  `)
    .bind(resultId)
    .first<{
      id: number;
      session_id: number;
      session_name: string;
      participation_round_id: number;
      round_number: number;
      draw_number: number;
      draw_type: 'real' | 'test';
      draw_status: 'completed' | 'canceled';
      winning_ticket_number: string;
      participant_count: number;
      participant_pool_hash: string;
      wheel_tickets_json: string;
      started_at: string;
      completed_at: string;
      canceled_at: string | null;
    }>();

  if (!row) {
    return c.json({ error: 'Çekiliş sonucu bulunamadı.' }, 404);
  }

  let wheelTickets: string[] = [];
  try {
    const parsed = JSON.parse(row.wheel_tickets_json);
    if (Array.isArray(parsed)) wheelTickets = parsed.map(String);
  } catch {
    wheelTickets = [row.winning_ticket_number];
  }

  return c.json({
    id: row.id,
    session_id: row.session_id,
    session_name: row.session_name,
    participation_round_id: row.participation_round_id,
    round_number: row.round_number,
    draw_number: row.draw_number,
    draw_type: row.draw_type,
    draw_status: row.draw_status,
    winning_ticket_number: row.winning_ticket_number,
    participant_count: row.participant_count,
    participant_pool_hash: row.participant_pool_hash,
    wheel_tickets: wheelTickets,
    started_at: row.started_at,
    completed_at: row.completed_at,
    canceled_at: row.canceled_at,
  });
});

// POST /api/draw/admin/sessions/:id/reset — Cancel/Reset previous draw (preserving record) & start empty new round
drawRoutes.post('/admin/sessions/:id/reset', async (c) => {
  setNoStoreHeaders(c);

  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  let body: { reason?: unknown; draw_result_id?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Geçersiz istek formatı.' }, 400);
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 500) {
    return c.json(
      {
        error: 'İptal / sıfırlama nedeni en az 3 karakter olarak girilmelidir.',
        code: 'REASON_REQUIRED',
      },
      400
    );
  }

  const session = await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı.' }, 404);
  }

  const actor = await getAdminActor(c);

  const hasExplicitResultId =
    body.draw_result_id !== undefined && body.draw_result_id !== null && body.draw_result_id !== '';
  if (hasExplicitResultId) {
    const parsedResId = Number(body.draw_result_id);
    if (!Number.isInteger(parsedResId) || parsedResId <= 0) {
      return c.json({ error: 'Geçersiz çekiliş sonucu ID.' }, 400);
    }
  }

  // Locate target real draw result to cancel (if one exists on the latest round or by draw_result_id)
  const targetResult = hasExplicitResultId
    ? await c.env.DB.prepare(
        "SELECT * FROM draw_results WHERE id = ? AND session_id = ? AND draw_type = 'real'"
      )
        .bind(Number(body.draw_result_id), sessionId)
        .first<DrawResult>()
    : await c.env.DB.prepare(
        "SELECT * FROM draw_results WHERE session_id = ? AND draw_type = 'real' AND draw_status = 'completed' ORDER BY id DESC LIMIT 1"
      )
        .bind(sessionId)
        .first<DrawResult>();

  if (hasExplicitResultId && !targetResult) {
    return c.json({ error: 'İptal edilecek çekiliş kaydı bulunamadı.', code: 'RESULT_NOT_FOUND' }, 404);
  }

  if (targetResult && targetResult.draw_status === 'canceled') {
    return c.json(
      {
        error: 'Bu çekiliş zaten iptal edilmiş durumda.',
        code: 'DRAW_ALREADY_CANCELED',
      },
      409
    );
  }

  if (!targetResult) {
    const openWithEntries = await c.env.DB.prepare(`
      SELECT r.id, COUNT(e.id) AS entry_count
      FROM draw_rounds r
      LEFT JOIN draw_entries e ON e.participation_round_id = r.id
      WHERE r.session_id = ? AND r.status = 'open'
      GROUP BY r.id
      LIMIT 1
    `)
      .bind(sessionId)
      .first<{ id: number; entry_count: number }>();

    if (!openWithEntries || openWithEntries.entry_count === 0) {
      return c.json(
        {
          error: 'İptal edilecek tamamlanmış bir çekiliş veya sıfırlanacak katılımcı kaydı bulunmuyor.',
          code: 'NOTHING_TO_RESET',
        },
        409
      );
    }
  }

  const maxRoundRow = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(round_number), 0) AS max_round FROM draw_rounds WHERE session_id = ?'
  )
    .bind(sessionId)
    .first<{ max_round: number }>();

  const nextRoundNumber = (maxRoundRow?.max_round ?? 0) + 1;

  const statements: D1PreparedStatement[] = [];

  // 1. Mark previous real draw result as canceled ONLY if session is not soft-deleted
  if (targetResult) {
    statements.push(
      c.env.DB.prepare(`
        UPDATE draw_results
        SET
          draw_status = 'canceled',
          canceled_at = datetime('now'),
          cancel_reason = ?,
          canceled_by_admin_id = ?,
          canceled_by_admin_username = ?
        WHERE id = ?
          AND session_id = ?
          AND draw_status = 'completed'
          AND EXISTS (SELECT 1 FROM draw_sessions s WHERE s.id = ? AND s.deleted_at IS NULL)
      `).bind(reason, actor.id, actor.username, targetResult.id, sessionId, sessionId)
    );
  }

  // 2. Mark the canceled draw's round as 'canceled' ONLY if no other completed real draw remains in that round
  //    (preserves 'completed' status for rounds that still hold earlier valid prize winners!)
  if (targetResult) {
    statements.push(
      c.env.DB.prepare(`
        UPDATE draw_rounds
        SET status = 'canceled', completed_at = COALESCE(completed_at, datetime('now'))
        WHERE id = ?
          AND session_id = ?
          AND EXISTS (SELECT 1 FROM draw_sessions s WHERE s.id = ? AND s.deleted_at IS NULL)
          AND NOT EXISTS (
            SELECT 1 FROM draw_results dr_alive
            WHERE dr_alive.participation_round_id = draw_rounds.id
              AND dr_alive.draw_type = 'real'
              AND dr_alive.draw_status = 'completed'
          )
      `).bind(targetResult.participation_round_id, sessionId, sessionId)
    );
  }

  statements.push(
    c.env.DB.prepare(`
      UPDATE draw_rounds
      SET status = 'canceled', completed_at = COALESCE(completed_at, datetime('now'))
      WHERE session_id = ?
        AND status = 'open'
        AND EXISTS (SELECT 1 FROM draw_sessions s WHERE s.id = ? AND s.deleted_at IS NULL)
    `).bind(sessionId, sessionId)
  );

  // 3. Create brand-new EMPTY participation round ONLY if session is not deleted
  statements.push(
    c.env.DB.prepare(`
      INSERT INTO draw_rounds (session_id, round_number, status)
      SELECT ?, ?, 'open'
      WHERE EXISTS (SELECT 1 FROM draw_sessions target WHERE target.id = ? AND target.deleted_at IS NULL)
    `).bind(sessionId, nextRoundNumber, sessionId)
  );

  // 4. Re-activate this session ONLY if not deleted (deactivating any other active session only if target is alive)
  statements.push(
    c.env.DB.prepare(`
      UPDATE draw_sessions
      SET is_active = 0, updated_at = datetime('now')
      WHERE is_active = 1
        AND id != ?
        AND EXISTS (SELECT 1 FROM draw_sessions target WHERE target.id = ? AND target.deleted_at IS NULL)
    `).bind(sessionId, sessionId)
  );
  const activateIdx = statements.length;
  statements.push(
    c.env.DB.prepare(`
      UPDATE draw_sessions
      SET is_active = 1, updated_at = datetime('now')
      WHERE id = ? AND deleted_at IS NULL
    `).bind(sessionId)
  );

  // 5. Append immutable audit log entry ONLY if session is not deleted
  statements.push(
    c.env.DB.prepare(`
      INSERT INTO draw_audit_logs (
        session_id, participation_round_id, draw_result_id, action, reason, details_json, admin_id, admin_username
      )
      SELECT s.id, ?, ?, 'draw_reset_and_new_round', ?, ?, ?, ?
      FROM draw_sessions s
      WHERE s.id = ? AND s.deleted_at IS NULL
    `).bind(
      targetResult?.participation_round_id ?? null,
      targetResult?.id ?? null,
      reason,
      JSON.stringify({
        canceled_draw_id: targetResult?.id ?? null,
        canceled_winning_ticket: targetResult?.winning_ticket_number ?? null,
        new_round_number: nextRoundNumber,
      }),
      actor.id,
      actor.username,
      sessionId
    )
  );

  let resetBatchRes: D1Result[];
  try {
    resetBatchRes = await c.env.DB.batch(statements);
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (msg.includes('UNIQUE') || msg.includes('unique')) {
      return c.json(
        {
          error: 'Sıfırlama işlemi eş zamanlı başka bir yönetici isteğiyle zaten tamamlandı.',
          code: 'CONCURRENT_RESET_CONFLICT',
        },
        409
      );
    }
    throw err;
  }

  if (!resetBatchRes[activateIdx]?.meta?.changes) {
    return c.json({ error: 'Oturum bulunamadı veya kaldırılmış.' }, 404);
  }

  const newRound = await c.env.DB.prepare(
    'SELECT * FROM draw_rounds WHERE session_id = ? AND round_number = ? LIMIT 1'
  )
    .bind(sessionId, nextRoundNumber)
    .first<DrawRound>();

  return c.json({
    ok: true,
    canceled_draw_id: targetResult?.id ?? null,
    new_round: newRound,
    is_active: 1,
  });
});

// POST /api/draw/admin/sessions/:id/new-round — Start a fresh empty participation round after a valid completed draw
drawRoutes.post('/admin/sessions/:id/new-round', async (c) => {
  setNoStoreHeaders(c);

  const sessionId = Number(c.req.param('id'));
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Geçersiz oturum ID.' }, 400);
  }

  let body: { reason?: unknown } = {};
  try {
    body = await c.req.json();
  } catch {
    // Optional body
  }

  const session = await c.env.DB.prepare('SELECT * FROM draw_sessions WHERE id = ? AND deleted_at IS NULL')
    .bind(sessionId)
    .first<DrawSession>();

  if (!session) {
    return c.json({ error: 'Oturum bulunamadı.' }, 404);
  }

  const openRound = await c.env.DB.prepare(
    "SELECT id, round_number FROM draw_rounds WHERE session_id = ? AND status = 'open' LIMIT 1"
  )
    .bind(sessionId)
    .first<{ id: number; round_number: number }>();

  if (openRound) {
    return c.json(
      {
        error: `Bu oturumda zaten açık bir katılım dönemi (${openRound.round_number}. Dönem) bulunuyor.`,
        code: 'OPEN_ROUND_EXISTS',
      },
      409
    );
  }

  const actor = await getAdminActor(c);
  const note = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 500) : null;

  const maxRoundRow = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(round_number), 0) AS max_round FROM draw_rounds WHERE session_id = ?'
  )
    .bind(sessionId)
    .first<{ max_round: number }>();

  const nextRoundNumber = (maxRoundRow?.max_round ?? 0) + 1;

  let newRoundBatchRes: D1Result[];
  try {
    newRoundBatchRes = await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO draw_rounds (session_id, round_number, status)
        SELECT ?, ?, 'open'
        WHERE EXISTS (SELECT 1 FROM draw_sessions target WHERE target.id = ? AND target.deleted_at IS NULL)
      `).bind(sessionId, nextRoundNumber, sessionId),
      c.env.DB.prepare(`
        UPDATE draw_sessions
        SET is_active = 0, updated_at = datetime('now')
        WHERE is_active = 1
          AND id != ?
          AND EXISTS (SELECT 1 FROM draw_sessions target WHERE target.id = ? AND target.deleted_at IS NULL)
      `).bind(sessionId, sessionId),
      c.env.DB.prepare(`
        UPDATE draw_sessions
        SET is_active = 1, updated_at = datetime('now')
        WHERE id = ? AND deleted_at IS NULL
      `).bind(sessionId),
      c.env.DB.prepare(`
        INSERT INTO draw_audit_logs (
          session_id, action, reason, details_json, admin_id, admin_username
        )
        SELECT s.id, 'new_round_started', ?, ?, ?, ?
        FROM draw_sessions s
        WHERE s.id = ? AND s.deleted_at IS NULL
      `).bind(
        note,
        JSON.stringify({ session_name: session.name, new_round_number: nextRoundNumber }),
        actor.id,
        actor.username,
        sessionId
      ),
    ]);
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (msg.includes('UNIQUE') || msg.includes('unique')) {
      return c.json(
        {
          error: 'Yeni katılım dönemi eş zamanlı başka bir istek tarafından zaten başlatıldı.',
          code: 'CONCURRENT_NEW_ROUND_CONFLICT',
        },
        409
      );
    }
    throw err;
  }

  if (!newRoundBatchRes[2]?.meta?.changes) {
    return c.json({ error: 'Oturum bulunamadı veya kaldırılmış.' }, 404);
  }

  const newRound = await c.env.DB.prepare(
    'SELECT * FROM draw_rounds WHERE session_id = ? AND round_number = ? LIMIT 1'
  )
    .bind(sessionId, nextRoundNumber)
    .first<DrawRound>();

  return c.json({
    ok: true,
    new_round: newRound,
    is_active: 1,
  });
});

// GET /api/draw/admin/history — Searchable & filterable Draw Ledger + Audit History
drawRoutes.get('/admin/history', async (c) => {
  setNoStoreHeaders(c);

  const sessionIdParam = c.req.query('session_id');
  const roundNumberParam = c.req.query('round_number');
  const drawTypeParam = c.req.query('draw_type') || 'all';
  const drawStatusParam = c.req.query('draw_status') || 'all';
  const searchParam = (c.req.query('search') || '').trim();

  const conditions: string[] = [];
  const binds: Array<string | number> = [];

  if (sessionIdParam && Number.isInteger(Number(sessionIdParam))) {
    conditions.push('dr.session_id = ?');
    binds.push(Number(sessionIdParam));
  }

  if (roundNumberParam && Number.isInteger(Number(roundNumberParam))) {
    conditions.push('r.round_number = ?');
    binds.push(Number(roundNumberParam));
  }

  if (drawTypeParam === 'real' || drawTypeParam === 'test') {
    conditions.push('dr.draw_type = ?');
    binds.push(drawTypeParam);
  }

  if (drawStatusParam === 'completed' || drawStatusParam === 'canceled') {
    conditions.push('dr.draw_status = ?');
    binds.push(drawStatusParam);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rowsRes = await c.env.DB.prepare(`
    SELECT
      dr.id,
      dr.session_id,
      s.name AS session_name,
      dr.participation_round_id,
      r.round_number,
      dr.draw_number,
      dr.draw_type,
      dr.draw_status,
      dr.winning_entry_id,
      dr.winning_ticket_number,
      dr.winning_ticket_normalized,
      dr.winning_participant_name,
      dr.participant_count,
      dr.participant_pool_hash,
      dr.started_at,
      dr.completed_at,
      dr.canceled_at,
      dr.cancel_reason,
      dr.created_by_admin_id,
      dr.created_by_admin_username,
      dr.canceled_by_admin_id,
      dr.canceled_by_admin_username
    FROM draw_results dr
    INNER JOIN draw_sessions s ON s.id = dr.session_id
    INNER JOIN draw_rounds r ON r.id = dr.participation_round_id
    ${whereClause}
    ORDER BY dr.id DESC
  `)
    .bind(...binds)
    .all<{
      id: number;
      session_id: number;
      session_name: string;
      participation_round_id: number;
      round_number: number;
      draw_number: number;
      draw_type: 'real' | 'test';
      draw_status: 'completed' | 'canceled';
      winning_entry_id: number;
      winning_ticket_number: string;
      winning_ticket_normalized: string;
      winning_participant_name: string;
      participant_count: number;
      participant_pool_hash: string;
      started_at: string;
      completed_at: string;
      canceled_at: string | null;
      cancel_reason: string | null;
      created_by_admin_id: number | null;
      created_by_admin_username: string | null;
      canceled_by_admin_id: number | null;
      canceled_by_admin_username: string | null;
    }>();

  let results = rowsRes.results || [];

  if (searchParam) {
    const normSearch = normalizeSearchText(searchParam);
    results = results.filter((row) => {
      const hay = normalizeSearchText(
        `${row.winning_ticket_number} ${row.winning_ticket_normalized} ${row.winning_participant_name} ${row.session_name} ${row.cancel_reason || ''}`
      );
      return hay.includes(normSearch);
    });
  }

  const auditConditions: string[] = [];
  const auditBinds: Array<string | number> = [];
  if (sessionIdParam && Number.isInteger(Number(sessionIdParam))) {
    auditConditions.push('a.session_id = ?');
    auditBinds.push(Number(sessionIdParam));
  }
  const auditWhere = auditConditions.length ? `WHERE ${auditConditions.join(' AND ')}` : '';

  const auditRes = await c.env.DB.prepare(`
    SELECT
      a.id,
      a.session_id,
      s.name AS session_name,
      a.participation_round_id,
      r.round_number,
      a.draw_result_id,
      a.action,
      a.reason,
      a.details_json,
      a.admin_id,
      a.admin_username,
      a.created_at
    FROM draw_audit_logs a
    LEFT JOIN draw_sessions s ON s.id = a.session_id
    LEFT JOIN draw_rounds r ON r.id = a.participation_round_id
    ${auditWhere}
    ORDER BY a.id DESC
    LIMIT 100
  `)
    .bind(...auditBinds)
    .all();

  return c.json({
    results,
    audit_logs: auditRes.results || [],
  });
});
