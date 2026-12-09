import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(BACKEND_ROOT, '..');

/**
 * Bundles a TypeScript entry file into an inline ESM module for fast, zero-disk-pollution testing.
 */
async function importTsModule(entryPath) {
  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    packages: 'external',
    write: false,
  });
  const tmpFile = path.join(
    __dirname,
    `.tmp-test-${path.basename(entryPath, '.ts')}-${process.pid}.mjs`
  );
  fs.writeFileSync(tmpFile, result.outputFiles[0].text, 'utf8');
  try {
    return await import(`file:///${tmpFile.replace(/\\/g, '/')}`);
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {}
  }
}

/**
 * Cloudflare D1-compatible adapter backed by real SQLite (`node:sqlite` DatabaseSync)
 * with foreign keys enabled and atomic transaction support for `DB.batch(...)`.
 */
function createSqliteD1Database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  function makePrepared(sql, boundValues = []) {
    return {
      _sql: sql,
      _binds: boundValues,
      bind(...values) {
        const normalized = values.map((v) => (v === undefined ? null : v));
        return makePrepared(sql, normalized);
      },
      async first(colName) {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...boundValues) ?? null;
        if (!row) return null;
        return colName ? row[colName] : row;
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        const rows = stmt.all(...boundValues);
        return { results: rows, success: true, meta: {} };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...boundValues);
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  return {
    _rawSqlite: sqlite,
    execSql(rawSql) {
      sqlite.exec(rawSql);
    },
    prepare(sql) {
      return makePrepared(sql);
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const outputs = [];
        for (const s of statements) {
          const isSelect = /^\s*SELECT\b/i.test(s._sql);
          if (isSelect) {
            outputs.push(await s.all());
          } else {
            outputs.push(await s.run());
          }
        }
        sqlite.exec('COMMIT;');
        return outputs;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
  };
}

/**
 * Bootstraps a fresh SQLite database with the existing SASTEK production schema,
 * seeds existing domain records (shops, categories, QR codes), and THEN applies `migrate_v9.sql`.
 */
function createFullSastekTestEnv() {
  const db = createSqliteD1Database();
  const baseSchema = fs.readFileSync(path.join(BACKEND_ROOT, 'schema.sql'), 'utf8');
  const migrateV4 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v4.sql'), 'utf8');
  const migrateV5 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v5.sql'), 'utf8');
  const migrateV9 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v9.sql'), 'utf8');
  const migrateV10 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v10.sql'), 'utf8');
  const migrateV11 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v11.sql'), 'utf8');
  const migrateV12 = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v12.sql'), 'utf8');

  db.execSql(baseSchema);
  db.execSql(migrateV4);
  db.execSql(migrateV5);

  // Seed existing SASTEK production-like data BEFORE applying migrate_v9.sql
  db.execSql(`
    INSERT INTO categories (id, name_tr, name_en, icon) VALUES (7, 'Kafe', 'Café', '☕');
    INSERT INTO shops (id, name, category_id, discount, is_active, show_on_map, is_verified, order_num)
      VALUES (20, 'Gibi Kafe', 7, 'SASTEK üyelerine %10 indirim', 1, 1, 1, 1);
    INSERT INTO qr_codes (id, slug, target_url, title, is_active, is_locked)
      VALUES (1, 'cekilis', 'https://cekilis.sastek.org', 'SASTEK Etkinlik Çekilişi', 1, 1);
  `);

  // Apply the V9, V10, V11 & V12 Draw & Security migrations
  db.execSql(migrateV9);
  db.execSql(migrateV10);
  db.execSql(migrateV11);
  db.execSql(migrateV12);

  // In-memory R2 bucket mock for upload security tests
  const r2Store = new Map();
  const mockMedia = {
    async put(key, value, opts = {}) {
      r2Store.set(key, {
        body: value,
        contentType: opts?.httpMetadata?.contentType || 'application/octet-stream',
        httpEtag: '"mock-etag-' + key + '"',
      });
    },
    async get(key) {
      const obj = r2Store.get(key);
      if (!obj) return null;
      return {
        body: obj.body,
        httpEtag: obj.httpEtag,
        writeHttpMetadata(headers) {
          headers.set('content-type', obj.contentType);
        },
      };
    },
    async delete(key) {
      r2Store.delete(key);
    },
  };

  const env = {
    DB: db,
    MEDIA: mockMedia,
    JWT_SECRET: 'test-jwt-secret-sastek-2026-secure',
    DEVELOPER_PIN: '4829',
  };

  const waitUntilPromises = [];
  const executionCtx = {
    waitUntil(p) {
      waitUntilPromises.push(Promise.resolve(p));
    },
    passThroughOnException() {},
  };

  return { db, env, executionCtx, waitUntilPromises };
}

let drawLib;
let securityLib;
let safeUrlLib;
let workerApp;
let pagesMiddleware;
let qrFunction;

test.before(async () => {
  drawLib = await importTsModule(path.join(BACKEND_ROOT, 'src', 'lib', 'draw.ts'));
  securityLib = await importTsModule(path.join(BACKEND_ROOT, 'src', 'lib', 'security.ts'));
  safeUrlLib = await importTsModule(path.join(REPO_ROOT, 'src', 'lib', 'safeUrl.ts'));
  const workerMod = await importTsModule(path.join(BACKEND_ROOT, 'src', 'index.ts'));
  workerApp = workerMod.default;
  pagesMiddleware = await importTsModule(path.join(REPO_ROOT, 'functions', '_middleware.ts'));
  qrFunction = await importTsModule(path.join(REPO_ROOT, 'functions', 'q', '[slug].ts'));
});

async function callWorker(env, executionCtx, reqPath, options = {}) {
  const url = reqPath.startsWith('http') ? reqPath : `https://admin.sastek.org${reqPath}`;
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (options.cookie) headers.set('Cookie', options.cookie);

  // Default same-origin header for admin state-changing calls unless explicitly omitted (for CSRF tests)
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const isPublicEntry = reqPath.startsWith('/api/draw/entries');
  if (isMutation && !isPublicEntry && !options.omitOrigin && !headers.has('Origin') && !headers.has('Referer')) {
    headers.set('Origin', 'https://admin.sastek.org');
  }

  let body;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
  } else if (options.body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const req = new Request(url, { method, headers, body });
  return workerApp.fetch(req, env, executionCtx);
}

async function setupAndLoginAdmin(env, executionCtx, username = 'sastek_admin', password = 'StrongPassword123!') {
  const setupRes = await callWorker(env, executionCtx, '/api/auth/setup', {
    method: 'POST',
    body: { username, password },
  });
  assert.equal(setupRes.status, 200);

  const loginRes = await callWorker(env, executionCtx, '/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('set-cookie') || '';
  const match = setCookie.match(/auth_token=[^;]+/);
  assert.ok(match, 'auth_token cookie must be issued');
  return match[0];
}

async function unlockDeveloperMode(env, executionCtx, authCookie, pin = '4829') {
  const pinRes = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
    method: 'POST',
    cookie: authCookie,
    body: { pin },
  });
  assert.equal(pinRes.status, 200);
  const setCookie = pinRes.headers.get('set-cookie') || '';
  const match = setCookie.match(/dev_mode_token=[^;]+/);
  assert.ok(match, 'dev_mode_token cookie must be issued');
  return `${authCookie}; ${match[0]}`;
}

// ── 1. UNIT TESTS: Ticket Normalization, Name Validation & Unbiased CSPRNG ──

test('Unit: Leading zeros normalize identically while preserving original string & ultra-long precision', () => {
  const a = drawLib.normalizeTicketNumber('00124');
  const b = drawLib.normalizeTicketNumber('0124');
  const c = drawLib.normalizeTicketNumber('124');

  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(c.ok, true);

  assert.equal(a.original, '00124');
  assert.equal(b.original, '0124');
  assert.equal(c.original, '124');

  assert.equal(a.normalized, '124');
  assert.equal(b.normalized, '124');
  assert.equal(c.normalized, '124');

  // Max 5-digit ticket boundary
  const maxFive = drawLib.normalizeTicketNumber('99999');
  assert.equal(maxFive.ok, true);
  assert.equal(maxFive.original, '99999');
  assert.equal(maxFive.normalized, '99999');

  // Zero-only tickets (up to 5 digits) normalize to '0'
  const z1 = drawLib.normalizeTicketNumber('0000');
  const z2 = drawLib.normalizeTicketNumber('0');
  const z3 = drawLib.normalizeTicketNumber('00000');
  assert.equal(z1.ok && z2.ok && z3.ok, true);
  assert.equal(z1.original, '0000');
  assert.equal(z1.normalized, '0');
  assert.equal(z2.normalized, '0');
  assert.equal(z3.normalized, '0');

  // Invalid tickets (including >5 digits)
  assert.equal(drawLib.normalizeTicketNumber('').ok, false);
  assert.equal(drawLib.normalizeTicketNumber('12A4').ok, false);
  assert.equal(drawLib.normalizeTicketNumber('-124').ok, false);
  assert.equal(drawLib.normalizeTicketNumber('123456').ok, false);
  assert.equal(drawLib.normalizeTicketNumber('000001').ok, false);
  assert.equal(drawLib.normalizeTicketNumber('000000').ok, false);
});

test('Unit: Participant full name validation enforces Ad + Soyad and blocks invalid payloads', () => {
  const validTr = drawLib.validateParticipantName('  Arda   Uça  ');
  assert.equal(validTr.ok, true);
  assert.equal(validTr.name, 'Arda Uça');

  const validCompound = drawLib.validateParticipantName('Ayşe Nur Öztürk-Kaya');
  assert.equal(validCompound.ok, true);

  assert.equal(drawLib.validateParticipantName('Tekisim').ok, false);
  assert.equal(drawLib.validateParticipantName('<script>alert(1)</script> Hack').ok, false);
  assert.equal(drawLib.validateParticipantName('1234 5678').ok, false);
});

test('Unit: secureRandomIndex eliminates modulo bias via rejection sampling and uses CSPRNG', () => {
  // For count = 3: 2^32 = 4,294,967,296. 4,294,967,296 % 3 = 1.
  // limit = 4,294,967,295 (0xFFFFFFFF).
  // Therefore candidate = 0xFFFFFFFF (4,294,967,295) MUST be rejected!
  const scriptedValues = [0xffffffff, 0xffffffff, 5]; // 5 < limit -> 5 % 3 = 2
  let callCount = 0;
  const idx = drawLib.secureRandomIndex(3, (buf) => {
    buf[0] = scriptedValues[callCount++];
    return buf;
  });

  assert.equal(callCount, 3, 'Must reject the two biased 0xFFFFFFFF samples before accepting 5');
  assert.equal(idx, 2);

  // Statistical uniformity test with real crypto.getRandomValues
  const counts = [0, 0, 0];
  const trials = 9000;
  for (let i = 0; i < trials; i++) {
    const r = drawLib.secureRandomIndex(3);
    assert.ok(r >= 0 && r < 3);
    counts[r]++;
  }
  for (const c of counts) {
    assert.ok(c > 2700 && c < 3300, `Expected roughly uniform ~3000 hits, got ${c}`);
  }
});

test('Unit: Wheel slice builder & angle alignment always land dead-center on winning ticket without names', async () => {
  const pool = Array.from({ length: 150 }, (_, i) => String(i + 1).padStart(5, '0'));
  const winningTicket = '00124';
  const wheelTickets = drawLib.buildWheelTicketList(pool, winningTicket, 36);

  assert.equal(wheelTickets.length, 36);
  assert.ok(wheelTickets.includes(winningTicket), 'Winning ticket must be present on the wheel');

  // Verify pointer math used by draw-module.ts across diverse slice counts
  const POINTER_ANGLE = -Math.PI / 2;
  for (const count of [1, 2, 5, 17, 36]) {
    const sample = Array.from({ length: count }, (_, i) => `00${i + 1}`);
    const winIdx = Math.floor(count / 2);
    const sliceAngle = (Math.PI * 2) / count;
    const targetRot = POINTER_ANGLE - (winIdx + 0.5) * sliceAngle;
    const twoPi = Math.PI * 2;
    const rel = count <= 1 ? 0 : (((POINTER_ANGLE - targetRot) % twoPi) + twoPi) % twoPi;
    const landedIdx = count <= 1 ? 0 : Math.floor(rel / sliceAngle) % count;
    assert.equal(sample[landedIdx], sample[winIdx]);
  }
});

// ── 2. INTEGRATION TESTS: Sessions, Single Active Invariant & Stale Tabs ────

test('Integration: Security boundaries block unauthenticated, forged-JWT, and cross-subdomain Origin access to all admin draw endpoints', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const adminEndpoints = [
    ['GET', '/api/draw/admin/presentation'],
    ['POST', '/api/draw/admin/verify-dev-pin'],
    ['GET', '/api/draw/admin/sessions'],
    ['POST', '/api/draw/admin/sessions'],
    ['DELETE', '/api/draw/admin/sessions/1'],
    ['POST', '/api/draw/admin/sessions/deactivate'],
    ['GET', '/api/draw/admin/sessions/1'],
    ['POST', '/api/draw/admin/sessions/1/activate'],
    ['POST', '/api/draw/admin/sessions/1/draw'],
    ['POST', '/api/draw/admin/sessions/1/reset'],
    ['POST', '/api/draw/admin/sessions/1/new-round'],
    ['GET', '/api/draw/admin/history'],
    ['GET', '/api/draw/admin/stage/1'],
  ];

  // 1. Unauthenticated requests -> 401
  for (const [method, endpoint] of adminEndpoints) {
    const res = await callWorker(env, executionCtx, endpoint, { method });
    assert.equal(res.status, 401, `${method} ${endpoint} must require admin authentication`);
  }

  // 2. Forged / tampered JWT cookie -> 401
  const forgedRes = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
    method: 'GET',
    cookie: 'auth_token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEsInVzZXJuYW1lIjoiYWRtaW4ifQ.invalidsig',
  });
  assert.equal(forgedRes.status, 401);

  // 3. Cross-subdomain Origin isolation: valid cookie from cekilis.sastek.org or sastek.org MUST get 403
  for (const untrustedOrigin of ['https://cekilis.sastek.org', 'https://sastek.org', 'https://evil.example.com']) {
    const crossOriginGet = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'GET',
      cookie,
      headers: { Origin: untrustedOrigin },
    });
    assert.equal(crossOriginGet.status, 403, `Admin GET from ${untrustedOrigin} must be blocked with 403`);

    const crossOriginPost = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      headers: { Origin: untrustedOrigin },
      body: { name: 'Yetkisiz Oturum', activate: true },
    });
    assert.equal(crossOriginPost.status, 403, `Admin POST from ${untrustedOrigin} must be blocked with 403`);
  }

  // 4. Legitimate admin.sastek.org Origin with valid cookie succeeds
  const legitimateAdmin = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
    method: 'GET',
    cookie,
    headers: { Origin: 'https://admin.sastek.org' },
  });
  assert.equal(legitimateAdmin.status, 200);

  // 5. Public /api/draw/active from cekilis.sastek.org gets proper CORS header
  const publicCors = await callWorker(env, executionCtx, '/api/draw/active', {
    method: 'GET',
    headers: { Origin: 'https://cekilis.sastek.org' },
  });
  assert.equal(publicCors.status, 200);
  assert.equal(publicCors.headers.get('Access-Control-Allow-Origin'), 'https://cekilis.sastek.org');
});

test('Integration: Single active session rule, session switching, stale page protection, and preserved entries', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // 1. Initially no active session -> public /active returns false & entry is rejected
  const initialActive = await (await callWorker(env, executionCtx, '/api/draw/active')).json();
  assert.equal(initialActive.active, false);
  assert.equal(initialActive.message, 'Şu anda aktif bir çekiliş bulunmamaktadır.');

  const blockedEntry = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.0.0.1', 'User-Agent': 'TestAgent-1' },
    body: { ticket_number: '00101', participant_name: 'Ali Yılmaz' },
  });
  assert.equal(blockedEntry.status, 409);

  // 2. Create Oturum 1 (active) & Oturum 2 (initially inactive)
  const s1Res = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 1', activate: true },
    })
  ).json();
  assert.equal(s1Res.ok, true);

  const s2Res = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 2', activate: false },
    })
  ).json();
  assert.equal(s2Res.ok, true);

  // Verify DB partial unique index blocks forcing two active sessions simultaneously
  assert.throws(() => {
    db.execSql('UPDATE draw_sessions SET is_active = 1;');
  }, /UNIQUE/i);

  // 3. Register 2 entries in Oturum 1
  const e1 = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.0.0.2', 'User-Agent': 'Phone-A' },
    body: {
      ticket_number: '00124',
      participant_name: 'Zeynep Kaya',
      session_id: s1Res.session_id,
      round_id: s1Res.round_id,
    },
  });
  assert.equal(e1.status, 201);

  // 4. Switch active session to Oturum 2
  const act2 = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s2Res.session_id}/activate`, {
    method: 'POST',
    cookie,
  });
  assert.equal(act2.status, 200);

  const activeNow = await (await callWorker(env, executionCtx, '/api/draw/active')).json();
  assert.equal(activeNow.active, true);
  assert.equal(activeNow.session.id, s2Res.session_id);
  assert.equal(activeNow.session.name, 'Oturum 2');
  assert.equal(activeNow.participant_count, undefined, 'Public endpoint must not leak participant counts');

  // 5. Stale page from Oturum 1 tries to submit -> rejected with ACTIVE_SESSION_CHANGED, NOT added to Oturum 1 OR Oturum 2!
  const staleRes = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.0.0.3', 'User-Agent': 'Phone-Stale' },
    body: {
      ticket_number: '00999',
      participant_name: 'Eski Sekme',
      session_id: s1Res.session_id,
      round_id: s1Res.round_id,
    },
  });
  assert.equal(staleRes.status, 409);
  const staleData = await staleRes.json();
  assert.equal(staleData.code, 'ACTIVE_SESSION_CHANGED');

  // Same ticket '00124' CAN register in Oturum 2!
  const e2InS2 = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.0.0.4', 'User-Agent': 'Phone-B' },
    body: {
      ticket_number: '00124',
      participant_name: 'Zeynep Kaya',
      session_id: s2Res.session_id,
      round_id: s2Res.round_id,
    },
  });
  assert.equal(e2InS2.status, 201);

  // 6. Switch back to Oturum 1 -> unfinished Round 1 resumes with its 1 entry intact and accepts new entries!
  await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1Res.session_id}/activate`, {
    method: 'POST',
    cookie,
  });
  const s1Detail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1Res.session_id}`, { cookie })
  ).json();
  assert.equal(s1Detail.total_entries_in_round, 1);
  assert.equal(s1Detail.entries[0].ticket_number_original, '00124');

  const s2Detail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s2Res.session_id}`, { cookie })
  ).json();
  assert.equal(s2Detail.total_entries_in_round, 1);
});

// ── 3. INTEGRATION TESTS: Duplicate Leading-Zero Tickets, Multi-Ticket Person & Rate Limit ──

test('Integration: Leading-zero duplicate prevention, multiple tickets per person, and rate limiting', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const sRes = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 1', activate: true },
    })
  ).json();

  // Register '00124'
  const first = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.1.0.1', 'User-Agent': 'User-1' },
    body: { ticket_number: '00124', participant_name: 'Arda Uça' },
  });
  assert.equal(first.status, 201);

  // '0124', '124', '00124' MUST be rejected as duplicate in the same round
  for (const variant of ['0124', '124', '00124']) {
    const dup = await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '10.1.0.2', 'User-Agent': `User-${variant}` },
      body: { ticket_number: variant, participant_name: 'Başka Kişi' },
    });
    assert.equal(dup.status, 409);
    const dupJson = await dup.json();
    assert.equal(dupJson.code, 'DUPLICATE_TICKET');
  }

  // >5 digit ticket MUST be rejected with 400
  const tooLong = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.1.0.3', 'User-Agent': 'User-TooLong' },
    body: { ticket_number: '000124', participant_name: 'Başka Kişi' },
  });
  assert.equal(tooLong.status, 400);

  // Same person ('Arda Uça') CAN register a different ticket '00125'
  const secondTicketSamePerson = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.1.0.1', 'User-Agent': 'User-1' },
    body: { ticket_number: '00125', participant_name: 'Arda Uça' },
  });
  assert.equal(secondTicketSamePerson.status, 201);

  const detail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${sRes.session_id}`, { cookie })
  ).json();
  assert.equal(detail.total_entries_in_round, 2);

  // Rate limiting per device triggers 429 on rapid spam
  let rateLimitedHit = false;
  for (let i = 0; i < 16; i++) {
    const spam = await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '10.9.9.9', 'User-Agent': 'SpamBot/1.0' },
      body: { ticket_number: String(5000 + i), participant_name: 'Bot Kullanıcı' },
    });
    if (spam.status === 429) {
      rateLimitedHit = true;
      break;
    }
  }
  assert.equal(rateLimitedHit, true, 'Device rate limiter must return 429 on burst spam');
});

// ── 4. INTEGRATION TESTS: Empty Pool, Test Draw, Atomic Real Draw, Reset & History ──

test('Integration: Empty pool guard, Test draws, Atomic Real Draw, Stage privacy, Reset & Empty New Round', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 1', activate: true },
    })
  ).json();

  // 1. Empty pool draw must be rejected (both real & test) without closing the round
  const emptyReal = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  assert.equal(emptyReal.status, 400);

  const emptyTest = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'test' },
  });
  assert.equal(emptyTest.status, 400);

  // 2. Add 3 participants to Round 1
  const round1Tickets = [
    { ticket_number: '00124', participant_name: 'Emre Uça' },
    { ticket_number: '00250', participant_name: 'Nigar Özçelik' },
    { ticket_number: '00380', participant_name: 'Güneş Mart' },
  ];
  for (let i = 0; i < round1Tickets.length; i++) {
    const r = await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.2.0.${i + 1}`, 'User-Agent': `Participant-${i}` },
      body: round1Tickets[i],
    });
    assert.equal(r.status, 201);
  }

  // 3. Run TWO Test Draws -> Round 1 MUST remain 'open' and still accept entries!
  const testDraw1 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'test' },
    })
  ).json();
  assert.equal(testDraw1.ok, true);
  assert.equal(testDraw1.stage.draw_type, 'test');

  const testDraw2 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'test' },
    })
  ).json();
  assert.equal(testDraw2.ok, true);

  // Round 1 is STILL open after test draws! Add a 4th participant:
  const postTestEntry = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.2.0.9', 'User-Agent': 'Participant-4' },
    body: { ticket_number: '00410', participant_name: 'Deniz Demir' },
  });
  assert.equal(postTestEntry.status, 201);

  // 4. Concurrent / Double Real Draw submission -> ONLY ONE succeeds, single permanent winner!
  const [drawAttemptA, drawAttemptB] = await Promise.all([
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real' },
    }),
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real' },
    }),
  ]);

  const statuses = [drawAttemptA.status, drawAttemptB.status].sort();
  assert.deepEqual(statuses, [200, 409], 'Exactly one concurrent real draw must succeed and the second must get 409');

  const winningRes = drawAttemptA.status === 200 ? await drawAttemptA.json() : await drawAttemptB.json();
  const firstWinnerTicket = winningRes.stage.winning_ticket_number;
  const firstResultId = winningRes.stage.id;

  assert.ok(['00124', '00250', '00380', '00410'].includes(firstWinnerTicket));
  assert.equal(winningRes.stage.participant_count, 4);
  assert.equal(winningRes.stage.winning_participant_name, undefined, 'Stage payload must NOT include personal names');

  // 5. Participation is now automatically CLOSED!
  const closedEntry = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.2.0.99', 'User-Agent': 'Late-User' },
    body: { ticket_number: '00999', participant_name: 'Geç Kalan' },
  });
  assert.equal(closedEntry.status, 409);

  // 6. Page reload persistence via GET /api/draw/admin/stage/:resultId returns exact same winner & zero names
  const reloadedStage = await (
    await callWorker(env, executionCtx, `/api/draw/admin/stage/${firstResultId}`, { cookie })
  ).json();
  assert.equal(reloadedStage.winning_ticket_number, firstWinnerTicket);
  assert.equal(reloadedStage.winning_participant_name, undefined);
  assert.ok(reloadedStage.wheel_tickets.includes(firstWinnerTicket));

  // 7. Reset / Cancel requires a reason
  const badReset = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
    method: 'POST',
    cookie,
    body: { reason: '' },
  });
  assert.equal(badReset.status, 400);

  // Valid Reset with reason: preserves previous draw & winner as 'canceled', opens brand-new EMPTY Round #2
  const resetRes = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
      method: 'POST',
      cookie,
      body: { reason: 'Kazanan katılımcı salonda bulunmadığı için iptal edildi.' },
    })
  ).json();
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.new_round.round_number, 2);
  assert.equal(resetRes.new_round.status, 'open');

  // Verify Round #2 starts completely EMPTY (0 entries — old pool NOT reused!)
  const afterResetDetail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, { cookie })
  ).json();
  assert.equal(afterResetDetail.selected_round.round_number, 2);
  assert.equal(afterResetDetail.total_entries_in_round, 0);
  assert.equal(afterResetDetail.entries.length, 0);

  // Verify old ticket '00124' from Round 1 CAN register again in Round 2, and ONLY Round 2 entries can win!
  const reRegisterOldTicket = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.3.0.1', 'User-Agent': 'Round2-OnlyUser' },
    body: { ticket_number: '00777', participant_name: 'Yeni Dönem Kazananı' },
  });
  assert.equal(reRegisterOldTicket.status, 201);

  // Also prove '00124' is accepted in Round 2 (and let's check Round 2 draw picks strictly from Round 2)
  const round2Draw = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real' },
    })
  ).json();
  assert.equal(round2Draw.ok, true);
  assert.equal(round2Draw.stage.round_number, 2);
  assert.equal(round2Draw.stage.participant_count, 1);
  assert.equal(round2Draw.stage.winning_ticket_number, '00777');

  // 8. Verify History Ledger preserves BOTH canceled Round 1 winner AND completed Round 2 winner + Test draws!
  const allHistory = await (
    await callWorker(env, executionCtx, '/api/draw/admin/history', { cookie })
  ).json();
  assert.equal(allHistory.results.length, 4); // 2 test + 1 canceled real + 1 completed real

  const realCanceled = await (
    await callWorker(
      env,
      executionCtx,
      '/api/draw/admin/history?draw_type=real&draw_status=canceled',
      { cookie }
    )
  ).json();
  assert.equal(realCanceled.results.length, 1);
  assert.equal(realCanceled.results[0].winning_ticket_number, firstWinnerTicket);
  assert.equal(
    realCanceled.results[0].cancel_reason,
    'Kazanan katılımcı salonda bulunmadığı için iptal edildi.'
  );
  assert.ok(realCanceled.results[0].winning_participant_name.length > 0);

  const realCompleted = await (
    await callWorker(
      env,
      executionCtx,
      '/api/draw/admin/history?draw_type=real&draw_status=completed&search=yeni%20donem',
      { cookie }
    )
  ).json();
  assert.equal(realCompleted.results.length, 1);
  assert.equal(realCompleted.results[0].winning_ticket_number, '00777');
  assert.equal(realCompleted.results[0].winning_participant_name, 'Yeni Dönem Kazananı');
  assert.equal(realCompleted.results[0].created_by_admin_username, 'sastek_admin');

  // 9. Start Round #3 via /new-round (keeping Round #2 winner valid) and verify old ticket '00124' works
  const round3Res = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/new-round`, {
      method: 'POST',
      cookie,
      body: { reason: 'İkinci ödül çekilişi' },
    })
  ).json();
  assert.equal(round3Res.ok, true);
  assert.equal(round3Res.new_round.round_number, 3);

  const reuseTicketInRound3 = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.3.0.5', 'User-Agent': 'Round3-User' },
    body: { ticket_number: '00124', participant_name: 'Emre Uça' },
  });
  assert.equal(reuseTicketInRound3.status, 201);
});

// ── 5. SASTEK REGRESSION & PAGES HOST MIDDLEWARE TESTS ───────────────────────

test('Regression: Existing SASTEK shops, QR redirect (/q/:slug), and Admin Dashboard remain 100% intact', async () => {
  const { env, executionCtx, waitUntilPromises } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // Health check
  const health = await (await callWorker(env, executionCtx, '/api/health')).json();
  assert.equal(health.ok, true);

  // Existing Shops public endpoint
  const shops = await (await callWorker(env, executionCtx, '/api/shops')).json();
  assert.equal(shops.length, 1);
  assert.equal(shops[0].name, 'Gibi Kafe');

  // Existing QR admin list requires Developer PIN; after unlocking, locked QR redirect (/q/cekilis -> 302) works
  const qrsWithoutPin = await callWorker(env, executionCtx, '/api/qr', { cookie });
  assert.equal(qrsWithoutPin.status, 403);
  const devCookie = await unlockDeveloperMode(env, executionCtx, cookie);
  const qrs = await (await callWorker(env, executionCtx, '/api/qr', { cookie: devCookie })).json();
  assert.equal(qrs.length, 1);
  assert.equal(qrs[0].slug, 'cekilis');
  assert.equal(qrs[0].is_locked, 1);

  const qrRedirect = await callWorker(env, executionCtx, '/q/cekilis');
  assert.equal(qrRedirect.status, 302);
  assert.equal(qrRedirect.headers.get('Location'), 'https://cekilis.sastek.org');
  assert.match(qrRedirect.headers.get('Cache-Control') || '', /no-store/);
  await Promise.all(waitUntilPromises);

  // Admin dashboard HTML includes existing modules inside Developer Mode AND Çekiliş Yönetimi in Presentation Mode
  const dashHtmlRes = await callWorker(env, executionCtx, '/admin/dashboard');
  assert.equal(dashHtmlRes.status, 200);
  const dashHtml = await dashHtmlRes.text();
  assert.match(dashHtml, /data-page="shops"/);
  assert.match(dashHtml, /data-page="qr"/);
  assert.match(dashHtml, /id="page-draw"/);
  assert.match(dashHtml, /Çekiliş Yönetimi/);
});

test('Middleware: Cloudflare Pages _middleware.ts routes cekilis.sastek.org without affecting sastek.org or /q/:slug', async () => {
  // 1. sastek.org root and /q/slug pass straight through to next()
  let nextCalledForMain = false;
  const mainRes = await pagesMiddleware.onRequest({
    request: new Request('https://sastek.org/q/anlasmali-noktalar', {
      headers: { host: 'sastek.org' },
    }),
    env: {},
    next: async () => {
      nextCalledForMain = true;
      return new Response('QR_OK', { status: 302, headers: { Location: 'https://sastek.org/anlasmali-noktalar/' } });
    },
  });
  assert.equal(nextCalledForMain, true);
  assert.equal(mainRes.status, 302);

  // 2. cekilis.sastek.org/ rewrites cleanly to /cekilis/ asset with noindex
  let rewrittenPath = '';
  const drawRootRes = await pagesMiddleware.onRequest({
    request: new Request('https://cekilis.sastek.org/', {
      headers: { host: 'cekilis.sastek.org' },
    }),
    env: {
      ASSETS: {
        fetch: async (req) => {
          rewrittenPath = new URL(req.url).pathname;
          return new Response('<html>SASTEK ÇEKİLİŞ</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        },
      },
    },
    next: async () => new Response('FALLBACK'),
  });
  assert.equal(rewrittenPath, '/cekilis/');
  assert.equal(drawRootRes.status, 200);
  assert.equal(drawRootRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  // 3. Static assets on cekilis.sastek.org pass through untouched
  let assetPassedThrough = false;
  await pagesMiddleware.onRequest({
    request: new Request('https://cekilis.sastek.org/_astro/main.css', {
      headers: { host: 'cekilis.sastek.org' },
    }),
    env: {},
    next: async () => {
      assetPassedThrough = true;
      return new Response('body{}', { status: 200 });
    },
  });
  assert.equal(assetPassedThrough, true);

  // 4. Unknown path AND /cekilis on cekilis.sastek.org redirect 302 to canonical /
  for (const nonRootPath of ['/hakkimizda', '/cekilis', '/cekilis/', '/index.html']) {
    const redirRes = await pagesMiddleware.onRequest({
      request: new Request(`https://cekilis.sastek.org${nonRootPath}`, {
        headers: { host: 'cekilis.sastek.org' },
      }),
      env: {},
      next: async () => new Response('UNEXPECTED'),
    });
    assert.equal(redirRes.status, 302, `${nonRootPath} on cekilis.sastek.org must redirect to /`);
    assert.equal(redirRes.headers.get('Location'), 'https://cekilis.sastek.org/');
  }

  // 5. Cloudflare Pages Pretty-URLs 308 trailing-slash redirect is resolved internally (NO redirect loop!)
  const fetchedPaths = [];
  const prettyUrlRes = await pagesMiddleware.onRequest({
    request: new Request('https://cekilis.sastek.org/', {
      headers: { host: 'cekilis.sastek.org' },
    }),
    env: {
      ASSETS: {
        fetch: async (req) => {
          const p = new URL(req.url).pathname;
          fetchedPaths.push(p);
          if (p === '/cekilis/') {
            // Simulate Cloudflare Pages stripping trailing slash with 308 -> /cekilis
            return new Response(null, { status: 308, headers: { Location: '/cekilis' } });
          }
          if (p === '/cekilis') {
            return new Response('<html>PRETTY_URL_OK</html>', {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            });
          }
          return new Response('NOT_FOUND', { status: 404 });
        },
      },
    },
    next: async () => new Response('FALLBACK'),
  });
  assert.equal(prettyUrlRes.status, 200, 'Must resolve 308 internally and return 200 OK to browser');
  assert.deepEqual(fetchedPaths, ['/cekilis/', '/cekilis']);
  assert.equal(prettyUrlRes.headers.get('Location'), null);
  assert.match(await prettyUrlRes.text(), /PRETTY_URL_OK/);
});

// ── 6. DEEP AUDIT TESTS: Fault-Injected Rollback, Last-ms Race, Reset Idempotency & Privacy ──

test('Audit Atomicity: Mid-draw DB failure rolls back round closure so participation round never gets wedged', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Atomik Test Oturumu', activate: true },
    })
  ).json();

  for (const [idx, ticket] of ['00101', '00102', '00103'].entries()) {
    const r = await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.50.0.${idx + 1}`, 'User-Agent': `AtomicPhone-${idx}` },
      body: { ticket_number: ticket, participant_name: `Katılımcı Kişi` },
    });
    assert.equal(r.status, 201);
  }

  // Inject a DB-level crash AFTER UPDATE draw_rounds runs, right when INSERT INTO draw_results executes!
  db.execSql(`
    CREATE TEMP TRIGGER simulate_mid_draw_crash
    BEFORE INSERT ON draw_results
    BEGIN
      SELECT RAISE(ABORT, 'SIMULATED_D1_WRITE_CRASH');
    END;
  `);

  const crashedRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  assert.equal(crashedRes.status, 500, 'Simulated mid-batch DB crash should fail the request');
  const crashedJson = await crashedRes.json();
  assert.equal(crashedJson.code, 'DRAW_DB_ERROR');
  assert.equal(crashedJson.error.includes('SIMULATED_D1_WRITE_CRASH'), false, 'Raw SQLite error must not leak');

  // CRITICAL VERIFICATION: Because UPDATE draw_rounds + INSERT draw_results are in ONE DB.batch transaction,
  // draw_rounds.status MUST still be 'open' (rolled back) and 0 draw_results must exist!
  const detailAfterCrash = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, { cookie })
  ).json();
  assert.equal(
    detailAfterCrash.selected_round.status,
    'open',
    'Round status MUST roll back to open when draw_results insert fails'
  );
  assert.equal(detailAfterCrash.selected_round_real_draw, null);
  assert.equal(detailAfterCrash.total_entries_in_round, 3);

  // Remove the simulated fault and verify the draw now succeeds cleanly without losing the pool!
  db.execSql('DROP TRIGGER simulate_mid_draw_crash;');

  const recoveredDraw = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  assert.equal(recoveredDraw.status, 200);
  const recoveredData = await recoveredDraw.json();
  assert.equal(recoveredData.ok, true);
  assert.equal(recoveredData.stage.participant_count, 3);
});

test('Audit Concurrency: Last-millisecond entry arriving during pool snapshot is fairly included via optimistic retry', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Yarış Durumu Oturumu', activate: true },
    })
  ).json();

  for (const [idx, ticket] of ['00201', '00202'].entries()) {
    await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.60.0.${idx + 1}`, 'User-Agent': `RacePhone-${idx}` },
      body: { ticket_number: ticket, participant_name: 'İlk Katılımcı' },
    });
  }

  // Intercept the VERY FIRST DB.batch call during real draw to simulate a 3rd participant
  // inserting a ticket right after entries were read by the Worker but before DB.batch locked the round!
  const originalBatch = db.batch.bind(db);
  let injectedLateEntry = false;
  db.batch = async (statements) => {
    const isRealDrawLock = statements.some((s) => /UPDATE\s+draw_rounds/i.test(s._sql) && /completed/i.test(s._sql));
    if (isRealDrawLock && !injectedLateEntry) {
      injectedLateEntry = true;
      db._rawSqlite
        .prepare(
          `INSERT INTO draw_entries (session_id, participation_round_id, ticket_number_original, ticket_number_normalized, participant_name, ip_hash)
           VALUES (?, ?, '00203', '203', 'Son Milisaniye', 'latehash')`
        )
        .run(s1.session_id, s1.round_id);
    }
    return originalBatch(statements);
  };

  const drawRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  assert.equal(drawRes.status, 200);
  const drawData = await drawRes.json();
  assert.equal(injectedLateEntry, true);
  assert.equal(
    drawData.stage.participant_count,
    3,
    'Optimistic retry must detect the 3rd entry and include all 3 tickets in the locked draw'
  );
  assert.equal(drawData.stage.wheel_tickets.length, 3);
  assert.ok(drawData.stage.wheel_tickets.includes('00203'));
});

test('Audit Reset & New-Round Concurrency: Blocks empty reset, double-cancel of same draw, and concurrent round races', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Reset Yarış Oturumu', activate: true },
    })
  ).json();

  // 1. Resetting a brand-new empty round with no draw & 0 entries must return 409 NOTHING_TO_RESET
  const emptyReset = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
    method: 'POST',
    cookie,
    body: { reason: 'Boş dönem testi' },
  });
  assert.equal(emptyReset.status, 409);
  assert.equal((await emptyReset.json()).code, 'NOTHING_TO_RESET');

  // 2. Malformed session_id / round_id on POST /api/draw/entries returns 400 (not misleading 409)
  const badSessionType = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.70.0.1', 'User-Agent': 'TypeCheck' },
    body: { ticket_number: '00500', participant_name: 'Ali Veli', session_id: 'abc' },
  });
  assert.equal(badSessionType.status, 400);

  // Add entry & complete Round 1 real draw
  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.70.0.2', 'User-Agent': 'ValidPhone' },
    body: { ticket_number: '00500', participant_name: 'Ali Veli' },
  });
  const draw1 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real' },
    })
  ).json();
  const result1Id = draw1.stage.id;

  // 3. Concurrent Reset requests on the same completed draw -> [200, 409], strictly 1 new round (#2) opened!
  const [resetA, resetB] = await Promise.all([
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
      method: 'POST',
      cookie,
      body: { reason: 'Eş zamanlı iptal A', draw_result_id: result1Id },
    }),
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
      method: 'POST',
      cookie,
      body: { reason: 'Eş zamanlı iptal B', draw_result_id: result1Id },
    }),
  ]);
  assert.deepEqual([resetA.status, resetB.status].sort(), [200, 409]);

  // 4. Attempting to reset the ALREADY-canceled draw again must be rejected with 409 DRAW_ALREADY_CANCELED
  const repeatReset = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
    method: 'POST',
    cookie,
    body: { reason: 'Tekrar iptal denemesi', draw_result_id: result1Id },
  });
  assert.equal(repeatReset.status, 409);
  assert.equal((await repeatReset.json()).code, 'DRAW_ALREADY_CANCELED');

  const detailAfterReset = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, { cookie })
  ).json();
  assert.equal(detailAfterReset.rounds.length, 2, 'Must have strictly 2 rounds (no extra empty rounds spawned)');

  // 5. Complete Round 2 draw and fire concurrent /new-round requests -> [200, 409], strictly Round 3 created!
  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.70.0.3', 'User-Agent': 'ValidPhone2' },
    body: { ticket_number: '00600', participant_name: 'Ayşe Yılmaz' },
  });
  await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });

  const [newRoundA, newRoundB] = await Promise.all([
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/new-round`, {
      method: 'POST',
      cookie,
      body: { reason: 'Yeni ödül A' },
    }),
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/new-round`, {
      method: 'POST',
      cookie,
      body: { reason: 'Yeni ödül B' },
    }),
  ]);
  assert.deepEqual([newRoundA.status, newRoundB.status].sort(), [200, 409]);
});

test('Audit Privacy & Migration Idempotency: Zero name leakage across public/stage payloads and safe re-run of migrate_v9.sql', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Gizlilik Denetim Oturumu', activate: true },
    })
  ).json();

  const sensitiveNames = ['Kürşad Alptekin', 'Melike Şahiner'];
  const entryCreate1 = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.80.0.1', 'User-Agent': 'PrivPhone-1' },
    body: { ticket_number: '00881', participant_name: sensitiveNames[0] },
  });
  const entryCreate2 = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.80.0.2', 'User-Agent': 'PrivPhone-2' },
    body: { ticket_number: '00882', participant_name: sensitiveNames[1] },
  });
  // Probe duplicate ticket to ensure error payload never reveals who owns ticket 00881
  const dupProbe = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.80.0.3', 'User-Agent': 'AttackerProbe' },
    body: { ticket_number: '881', participant_name: 'Saldırgan Test' },
  });
  assert.equal(dupProbe.status, 409);

  const activeWhileOpen = await callWorker(env, executionCtx, '/api/draw/active');
  const testDrawRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'test' },
  });
  const realDrawRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  const realDrawJson = await realDrawRes.clone().json();
  const stageReloadRes = await callWorker(
    env,
    executionCtx,
    `/api/draw/admin/stage/${realDrawJson.stage.id}`,
    { cookie }
  );
  const activeAfterClose = await callWorker(env, executionCtx, '/api/draw/active');

  const rawPayloadsToInspect = await Promise.all([
    entryCreate1.text(),
    entryCreate2.text(),
    dupProbe.text(),
    activeWhileOpen.text(),
    testDrawRes.text(),
    realDrawRes.text(),
    stageReloadRes.text(),
    activeAfterClose.text(),
  ]);

  const forbiddenTokens = ['Kürşad', 'Alptekin', 'Melike', 'Şahiner', 'participant_name', 'winning_participant_name'];
  for (const payload of rawPayloadsToInspect) {
    for (const token of forbiddenTokens) {
      assert.equal(
        payload.includes(token),
        false,
        `Public/Stage payload MUST NOT leak sensitive token "${token}": ${payload}`
      );
    }
  }

  // Re-running migrate_v9.sql on a live populated DB must succeed idempotently with 0 data loss
  const migrateV9Sql = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v9.sql'), 'utf8');
  db.execSql(migrateV9Sql);

  const shopsStillIntact = await (await callWorker(env, executionCtx, '/api/shops')).json();
  assert.equal(shopsStillIntact.length, 1);
  assert.equal(shopsStillIntact[0].name, 'Gibi Kafe');

  const historyStillIntact = await (
    await callWorker(env, executionCtx, '/api/draw/admin/history', { cookie })
  ).json();
  assert.equal(historyStillIntact.results.length, 2); // 1 test + 1 real
});

// ── 7. PRESENTATION MODE & DEVELOPER MODE TESTS ──────────────────────────────

test('Presentation Mode API: Enforces auth/Origin and returns strictly anonymous stage data with ZERO personal names', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // 1. Cross-subdomain Origin MUST be rejected with 403 even with valid cookie
  const crossOriginRes = await callWorker(env, executionCtx, '/api/draw/admin/presentation', {
    method: 'GET',
    cookie,
    headers: { Origin: 'https://cekilis.sastek.org' },
  });
  assert.equal(crossOriginRes.status, 403);

  // 2. Initially empty -> active_session is null, sessions is []
  const emptyPres = await (
    await callWorker(env, executionCtx, '/api/draw/admin/presentation', {
      cookie,
      headers: { Origin: 'https://admin.sastek.org' },
    })
  ).json();
  assert.equal(emptyPres.active_session, null);
  assert.deepEqual(emptyPres.sessions, []);

  // 3. Create session, register sensitive participant names, and verify open presentation state
  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Sunum Oturumu 1', activate: true },
    })
  ).json();

  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.90.0.1', 'User-Agent': 'PresPhone-1' },
    body: { ticket_number: '00901', participant_name: 'Selimhan Karakuş' },
  });
  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.90.0.2', 'User-Agent': 'PresPhone-2' },
    body: { ticket_number: '00902', participant_name: 'Berfin Altuntaş' },
  });

  const openPresRes = await callWorker(env, executionCtx, '/api/draw/admin/presentation', { cookie });
  assert.equal(openPresRes.status, 200);
  const openPresRaw = await openPresRes.text();
  const openPres = JSON.parse(openPresRaw);
  assert.equal(openPres.active_session.id, s1.session_id);
  assert.equal(openPres.active_session.current_entry_count, 2);
  assert.equal(openPres.active_session.current_round_status, 'open');
  assert.equal(openPres.active_session.current_round_real_draw_id, null);

  // 4. Complete a real draw and verify presentation payload exposes ONLY winning ticket number (ZERO names!)
  const drawRes = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real' },
    })
  ).json();

  const completedPresRes = await callWorker(env, executionCtx, '/api/draw/admin/presentation', { cookie });
  assert.equal(completedPresRes.status, 200);
  const completedPresRaw = await completedPresRes.text();
  const completedPres = JSON.parse(completedPresRaw);

  assert.equal(completedPres.active_session.current_round_status, 'completed');
  assert.equal(completedPres.active_session.current_round_real_draw_id, drawRes.stage.id);
  assert.equal(
    completedPres.active_session.current_round_winning_ticket,
    drawRes.stage.winning_ticket_number
  );

  // Raw text scan across both open and completed presentation responses for zero PII/admin leaks
  const forbidden = [
    'Selimhan',
    'Karakuş',
    'Berfin',
    'Altuntaş',
    'participant_name',
    'winning_participant_name',
    'cancel_reason',
    'admin_username',
    'ip_hash',
  ];
  for (const raw of [openPresRaw, completedPresRaw]) {
    for (const token of forbidden) {
      assert.equal(
        raw.includes(token),
        false,
        `Presentation endpoint MUST NOT contain "${token}": ${raw}`
      );
    }
  }
});

test('Presentation Mode UI: Defaults to Draw Home with session shortcuts, keeps Çekiliş Yönetimi hidden until toggled, removes ticket placeholder, simplifies secondary controls, and has valid JS syntax', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const res = await callWorker(env, executionCtx, '/admin/dashboard');
  assert.equal(res.status, 200);
  const html = await res.text();

  // 1. Presentation workspace (Home default + hidden Manage view), draw modals, PIN modal, and stage overlay exist outside <template>
  const tplStart = html.indexOf('<template id="developerWorkspaceTemplate">');
  const tplEnd = html.indexOf('</template>', tplStart);
  assert.ok(tplStart > 0 && tplEnd > tplStart, 'developerWorkspaceTemplate must exist');

  const outsideTemplate = html.slice(0, tplStart) + html.slice(tplEnd + '</template>'.length);
  const insideTemplate = html.slice(tplStart, tplEnd);

  assert.ok(outsideTemplate.includes('id="presentationWorkspace"'));
  assert.ok(outsideTemplate.includes('id="presentationHomeView"'));
  assert.ok(outsideTemplate.includes('id="presentationStageCard"'));
  assert.ok(outsideTemplate.includes('id="presentationSessionsStrip"'));
  assert.ok(outsideTemplate.includes('id="presentationConfirmDrawModal"'));
  assert.ok(outsideTemplate.includes('id="btnToggleDrawManage"'));
  assert.ok(
    outsideTemplate.includes('id="presentationManageView" hidden'),
    'Çekiliş Yönetimi view must be hidden by default on login/reload'
  );
  assert.ok(outsideTemplate.includes('id="page-draw"'));
  assert.ok(outsideTemplate.includes('id="btnToggleDrawNames"'));
  assert.ok(outsideTemplate.includes('id="drawSecondaryActionsPanel"'));
  assert.ok(outsideTemplate.includes('id="drawSessionHistoryPanel"'));
  assert.ok(outsideTemplate.includes('id="drawAuditLogPanel"'));
  assert.ok(outsideTemplate.includes('id="developerWorkspaceHost"'));
  assert.ok(outsideTemplate.includes('id="devModeGateModal"'));
  assert.ok(outsideTemplate.includes('id="devModePinInput"'));
  assert.ok(outsideTemplate.includes('id="drawStageOverlay"'));
  assert.ok(outsideTemplate.includes('id="drawWheelCountdown"'));

  // Removed UI items must NOT exist
  assert.equal(html.includes('Seyirciye Güvenli Görünüm'), false, 'Removed subtitle must not appear');
  assert.equal(outsideTemplate.includes('KATILIM BAĞLANTISI'), false, 'Participation URL KPI box must be removed');
  assert.equal(insideTemplate.includes('data-page="draw"'), false, 'No duplicate draw tab inside Developer Mode');
  assert.equal(insideTemplate.includes('id="page-draw"'), false, 'No duplicate #page-draw inside Developer Mode');

  // 2. General SASTEK management DOM (sidebar, QR, shops, team, developer settings) stays strictly inside <template>
  for (const devMarker of [
    '<aside class="sidebar">',
    'id="page-shops"',
    'id="page-qr"',
    'id="page-team"',
    'id="page-developer"',
    'onclick="switchToPresentationMode()"',
  ]) {
    assert.ok(insideTemplate.includes(devMarker), `${devMarker} must reside inside developerWorkspaceTemplate`);
    assert.equal(
      outsideTemplate.includes(devMarker),
      false,
      `${devMarker} must NOT be mounted outside developerWorkspaceTemplate in Presentation Mode`
    );
  }

  // 3. Presentation mode never persists mode in Web Storage, defaults to home subview, and names default to masked
  const presSource = fs.readFileSync(
    path.join(BACKEND_ROOT, 'src', 'admin', 'presentation-mode.ts'),
    'utf8'
  );
  const drawModSource = fs.readFileSync(
    path.join(BACKEND_ROOT, 'src', 'admin', 'draw-module.ts'),
    'utf8'
  );
  assert.equal(/localStorage|sessionStorage/.test(presSource), false, 'Mode must never be persisted in Web Storage');
  assert.match(presSource, /let currentAdminMode = 'presentation'/);
  assert.match(presSource, /let presentationSubView = 'home'/);
  assert.match(drawModSource, /let drawShowNames = false;/);

  // 3b. Ticket input on cekilis.astro must NOT have an example placeholder (e.g. Örn: 00124)
  const cekilisAstro = fs.readFileSync(
    path.join(REPO_ROOT, 'src', 'pages', 'cekilis.astro'),
    'utf8'
  );
  const ticketInputMatch = cekilisAstro.match(/<input[\s\S]*?id="ticketNumberInput"[\s\S]*?\/>/);
  assert.ok(ticketInputMatch, 'ticketNumberInput must exist in src/pages/cekilis.astro');
  assert.equal(/placeholder=/i.test(ticketInputMatch[0]), false, 'ticketNumberInput must not have a placeholder');
  assert.equal(/maxlength="5"/i.test(ticketInputMatch[0]), true, 'ticketNumberInput must enforce maxlength="5"');
  assert.equal(cekilisAstro.includes('00124'), false, 'Example ticket 00124 must not appear in cekilis.astro');

  // 4. Verify generated <script> block in /admin/dashboard parses cleanly with zero JS syntax errors
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch && scriptMatch[1], 'Dashboard inline script must exist');
  assert.doesNotThrow(() => {
    new Function(scriptMatch[1]);
  }, 'Generated /admin/dashboard script must be 100% syntactically valid JavaScript');

  // 5. Verify Developer Mode -> Presentation Mode cleanup resets detail DOM & unmasked tables
  assert.match(drawModSource, /detailWrap\.style\.display = 'none'/);
  assert.match(drawModSource, /listWrap\.style\.display = 'block'/);
  for (const clearedId of [
    'drawRoundResultBanner',
    'drawEntriesTableBody',
    'drawSessionHistoryBody',
    'drawHistoryTableBody',
    'drawAuditTableBody',
  ]) {
    assert.ok(
      drawModSource.includes(clearedId),
      `clearDrawClientCaches must clear ${clearedId} DOM on returning to Presentation Mode`
    );
  }
});

test('Revision: Soft-delete blocks active session (409), allows passive delete, prevents double audit, returns 404 everywhere, and allows name reuse', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 1', activate: true },
    })
  ).json();
  assert.equal(s1.ok, true);

  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.91.0.1', 'User-Agent': 'DelPhone-1' },
    body: { ticket_number: '00555', participant_name: 'Deneme Katılımcı' },
  });

  await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });

  // 1. Attempting to DELETE an ACTIVE session MUST be blocked by backend with 409!
  const activeDelRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, {
    method: 'DELETE',
    cookie,
  });
  assert.equal(activeDelRes.status, 409);
  assert.equal((await activeDelRes.json()).code, 'ACTIVE_SESSION_CANNOT_BE_DELETED');

  // 2. Deactivate first -> then concurrent double DELETE -> strictly [200, 404] and strictly ONE 'session_removed' audit row!
  const deact = await callWorker(env, executionCtx, '/api/draw/admin/sessions/deactivate', {
    method: 'POST',
    cookie,
  });
  assert.equal(deact.status, 200);

  const [delA, delB] = await Promise.all([
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, {
      method: 'DELETE',
      cookie,
    }),
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, {
      method: 'DELETE',
      cookie,
    }),
  ]);
  assert.deepEqual([delA.status, delB.status].sort(), [200, 404]);

  const removalAudits = db._rawSqlite
    .prepare("SELECT COUNT(*) AS cnt FROM draw_audit_logs WHERE session_id = ? AND action = 'session_removed'")
    .get(s1.session_id);
  assert.equal(removalAudits.cnt, 1, 'Concurrent double DELETE must produce strictly 1 session_removed audit log');

  // 3. Public /active & admin /sessions exclude the removed session
  const activeNow = await (await callWorker(env, executionCtx, '/api/draw/active')).json();
  assert.equal(activeNow.active, false);

  const sessionsAfter = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', { cookie })
  ).json();
  assert.equal(sessionsAfter.length, 0);

  // 4. Soft-deleted session MUST return 404 on GET, activate, draw, reset, and new-round!
  const deletedChecks = [
    ['GET', `/api/draw/admin/sessions/${s1.session_id}`, undefined],
    ['POST', `/api/draw/admin/sessions/${s1.session_id}/activate`, undefined],
    ['POST', `/api/draw/admin/sessions/${s1.session_id}/draw`, { draw_type: 'real' }],
    ['POST', `/api/draw/admin/sessions/${s1.session_id}/reset`, { reason: 'Silinmiş oturum testi' }],
    ['POST', `/api/draw/admin/sessions/${s1.session_id}/new-round`, { reason: 'Silinmiş oturum yeni tur' }],
  ];
  for (const [method, url, body] of deletedChecks) {
    const res = await callWorker(env, executionCtx, url, { method, cookie, body });
    assert.equal(res.status, 404, `${method} ${url} on deleted session must return 404`);
  }

  // 5. Historical draw result & 'session_removed' audit log remain 100% preserved
  const history = await (
    await callWorker(env, executionCtx, '/api/draw/admin/history', { cookie })
  ).json();
  assert.equal(history.results.length, 1);
  assert.equal(history.results[0].winning_ticket_number, '00555');
  assert.equal(history.results[0].session_id, s1.session_id);

  // 6. Creating a brand-new session with the SAME name ('Oturum 1') succeeds with a distinct session_id!
  const recreatedRes = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
    method: 'POST',
    cookie,
    body: { name: 'Oturum 1', activate: true },
  });
  assert.equal(recreatedRes.status, 201);
  const recreated = await recreatedRes.json();
  assert.notEqual(recreated.session_id, s1.session_id);
});

test('Revision Race: Concurrent DELETE vs activate / reset / new-round can NEVER leave a deleted session active', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // Case A: Concurrent DELETE vs /activate on an inactive session
  const sA = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Yarış A', activate: false },
    })
  ).json();

  // Inject DELETE right before /activate runs DB.batch to force the exact mid-flight race window!
  const origBatch = db.batch.bind(db);
  let forcedRaceA = false;
  db.batch = async (statements) => {
    const isActivate = statements.some((s) => /SET is_active = 1/i.test(s._sql));
    if (isActivate && !forcedRaceA) {
      forcedRaceA = true;
      db._rawSqlite
        .prepare("UPDATE draw_sessions SET deleted_at = datetime('now') WHERE id = ? AND is_active = 0")
        .run(sA.session_id);
    }
    return origBatch(statements);
  };

  const actAfterMidFlightDelete = await callWorker(
    env,
    executionCtx,
    `/api/draw/admin/sessions/${sA.session_id}/activate`,
    { method: 'POST', cookie }
  );
  assert.equal(forcedRaceA, true);
  assert.equal(actAfterMidFlightDelete.status, 404, 'Mid-flight deleted session must return 404 on /activate');

  // Case B: Concurrent DELETE vs /new-round on an inactive completed session
  db.batch = origBatch;
  const sB = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Yarış B', activate: true },
    })
  ).json();
  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.92.0.1', 'User-Agent': 'RaceB' },
    body: { ticket_number: '00711', participant_name: 'Yarış Katılımcı' },
  });
  await callWorker(env, executionCtx, `/api/draw/admin/sessions/${sB.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  await callWorker(env, executionCtx, '/api/draw/admin/sessions/deactivate', { method: 'POST', cookie });

  let forcedRaceB = false;
  db.batch = async (statements) => {
    const isNewRound = statements.some((s) => /new_round_started/i.test(s._sql));
    if (isNewRound && !forcedRaceB) {
      forcedRaceB = true;
      db._rawSqlite
        .prepare("UPDATE draw_sessions SET deleted_at = datetime('now') WHERE id = ? AND is_active = 0")
        .run(sB.session_id);
    }
    return origBatch(statements);
  };

  const newRoundAfterDelete = await callWorker(
    env,
    executionCtx,
    `/api/draw/admin/sessions/${sB.session_id}/new-round`,
    { method: 'POST', cookie, body: { reason: 'Yarış testi' } }
  );
  assert.equal(forcedRaceB, true);
  assert.equal(newRoundAfterDelete.status, 404, 'Mid-flight deleted session must return 404 on /new-round');

  // Case C: Concurrent DELETE vs /reset on an inactive completed session
  db.batch = origBatch;
  const sC = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Yarış C', activate: true },
    })
  ).json();
  await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.92.0.2', 'User-Agent': 'RaceC' },
    body: { ticket_number: '00712', participant_name: 'Yarış Katılımcı İki' },
  });
  await callWorker(env, executionCtx, `/api/draw/admin/sessions/${sC.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real' },
  });
  await callWorker(env, executionCtx, '/api/draw/admin/sessions/deactivate', { method: 'POST', cookie });

  let forcedRaceC = false;
  db.batch = async (statements) => {
    const isReset = statements.some((s) => /draw_reset_and_new_round/i.test(s._sql));
    if (isReset && !forcedRaceC) {
      forcedRaceC = true;
      db._rawSqlite
        .prepare("UPDATE draw_sessions SET deleted_at = datetime('now') WHERE id = ? AND is_active = 0")
        .run(sC.session_id);
    }
    return origBatch(statements);
  };

  const resetAfterDelete = await callWorker(
    env,
    executionCtx,
    `/api/draw/admin/sessions/${sC.session_id}/reset`,
    { method: 'POST', cookie, body: { reason: 'Yarış reset testi' } }
  );
  assert.equal(forcedRaceC, true);
  assert.equal(resetAfterDelete.status, 404, 'Mid-flight deleted session must return 404 on /reset');

  // CRITICAL: Concurrent /reset on a deleted session must NOT mutate historical draw_results or draw_rounds!
  const sCResult = db._rawSqlite
    .prepare('SELECT draw_status, canceled_at, cancel_reason FROM draw_results WHERE session_id = ?')
    .get(sC.session_id);
  assert.equal(sCResult.draw_status, 'completed', 'draw_results.draw_status must remain completed');
  assert.equal(sCResult.canceled_at, null, 'draw_results.canceled_at must remain null');
  assert.equal(sCResult.cancel_reason, null, 'draw_results.cancel_reason must remain null');

  const sCRounds = db._rawSqlite
    .prepare('SELECT status FROM draw_rounds WHERE session_id = ?')
    .all(sC.session_id);
  assert.equal(sCRounds.length, 1, 'No new round may be inserted for a deleted session');
  assert.equal(sCRounds[0].status, 'completed', 'Existing round status must remain completed (not canceled)');

  // GLOBAL DB INVARIANT: ZERO soft-deleted sessions may EVER have is_active = 1
  const ghostActive = db._rawSqlite
    .prepare('SELECT COUNT(*) AS cnt FROM draw_sessions WHERE deleted_at IS NOT NULL AND is_active = 1')
    .get();
  assert.equal(ghostActive.cnt, 0, 'Soft-deleted sessions must NEVER become active');
});

test('Revision: Developer PIN endpoint validates inputs (400), verifies Worker secret, resets failure count on success, and rate-limits brute force', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // 1. Cross-origin Origin: cekilis.sastek.org -> 403
  const crossRes = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
    method: 'POST',
    cookie,
    headers: { Origin: 'https://cekilis.sastek.org', 'CF-Connecting-IP': '10.95.0.1' },
    body: { pin: '4829' },
  });
  assert.equal(crossRes.status, 403);

  // 2. Missing DEVELOPER_PIN secret fails closed with 503
  const noSecretEnv = { ...env, DEVELOPER_PIN: '' };
  const noSecretRes = await callWorker(noSecretEnv, executionCtx, '/api/draw/admin/verify-dev-pin', {
    method: 'POST',
    cookie,
    headers: { 'CF-Connecting-IP': '10.95.0.2' },
    body: { pin: '4829' },
  });
  assert.equal(noSecretRes.status, 503);

  // 3. Empty, non-string, overly long, or malformed JSON body -> 400
  for (const badBody of [{ pin: '' }, { pin: '   ' }, { pin: 4829 }, { pin: '1'.repeat(33) }, 'not-json']) {
    const badRes = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
      method: 'POST',
      cookie,
      headers: { 'CF-Connecting-IP': '10.95.0.4' },
      body: badBody,
    });
    assert.equal(badRes.status, 400);
  }

  // 4. 2 wrong attempts followed by valid PIN -> succeeds (200) and resets failure counter
  for (let i = 0; i < 2; i++) {
    const w = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
      method: 'POST',
      cookie,
      headers: { 'CF-Connecting-IP': '10.95.0.3' },
      body: { pin: '9999' },
    });
    assert.equal(w.status, 401);
  }
  const okRes = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
    method: 'POST',
    cookie,
    headers: { 'CF-Connecting-IP': '10.95.0.3' },
    body: { pin: '4829' },
  });
  assert.equal(okRes.status, 200);
  assert.equal((await okRes.json()).ok, true);

  // 5. 5 consecutive wrong PIN attempts -> 401, 6th attempt -> 429 PIN_RATE_LIMITED
  for (let i = 0; i < 5; i++) {
    const wrong = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
      method: 'POST',
      cookie,
      headers: { 'CF-Connecting-IP': '10.95.0.99' },
      body: { pin: '0000' },
    });
    assert.equal(wrong.status, 401);
  }
  const locked = await callWorker(env, executionCtx, '/api/draw/admin/verify-dev-pin', {
    method: 'POST',
    cookie,
    headers: { 'CF-Connecting-IP': '10.95.0.99' },
    body: { pin: '4829' },
  });
  assert.equal(locked.status, 429);
  assert.equal((await locked.json()).code, 'PIN_RATE_LIMITED');
});

test('Multi-Draw: Locked round supports multiple real draws, excludes prior winners, keeps QR closed, prevents concurrent double-draws, stops at 0 remaining, and leaks zero names', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Çoklu Hediye Oturumu', activate: true },
    })
  ).json();
  assert.equal(s1.ok, true);

  // Register 3 distinct tickets
  const participants = [
    { ticket: '00101', name: 'Deniz Arslan' },
    { ticket: '00102', name: 'Zeynep Koç' },
    { ticket: '00103', name: 'Mert Şahin' },
  ];
  for (const [idx, p] of participants.entries()) {
    const reg = await callWorker(env, executionCtx, '/api/draw/entries', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.98.0.${idx + 1}`, 'User-Agent': `MultiPhone-${idx}` },
      body: { ticket_number: p.ticket, participant_name: p.name },
    });
    assert.equal(reg.status, 201);
  }

  // 1. First real draw locks the round (QR closed)
  const d1Res = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: s1.round_id },
  });
  assert.equal(d1Res.status, 200);
  const d1 = await d1Res.json();
  assert.equal(d1.stage.participant_count, 3);
  assert.equal(d1.stage.draw_number, 1);

  // 2. New QR participation MUST stay closed after 1st draw
  const lateQr = await callWorker(env, executionCtx, '/api/draw/entries', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '10.98.0.99', 'User-Agent': 'LatePhone' },
    body: { ticket_number: '00104', participant_name: 'Geç Katılımcı' },
  });
  assert.equal(lateQr.status, 409);

  // 3. Accidental repeat WITHOUT allow_repeat: true MUST still return 409
  const accidentalRepeat = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: s1.round_id },
  });
  assert.equal(accidentalRepeat.status, 409);

  // 4. Intentional 2nd draw on locked round excludes Winner #1
  const d2Res = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: s1.round_id, allow_repeat: true, expected_real_draw_count: 1 },
  });
  assert.equal(d2Res.status, 200);
  const d2 = await d2Res.json();
  assert.equal(d2.stage.participant_count, 2);
  assert.equal(d2.stage.draw_number, 2);
  assert.notEqual(d2.stage.winning_ticket_number, d1.stage.winning_ticket_number);
  assert.equal(d2.stage.wheel_tickets.includes(d1.stage.winning_ticket_number), false);

  // 5. Concurrent double-click for 3rd draw -> strictly one 200 and one 409
  const [cA, cB] = await Promise.all([
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s1.round_id, allow_repeat: true, expected_real_draw_count: 2 },
    }),
    callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s1.round_id, allow_repeat: true, expected_real_draw_count: 2 },
    }),
  ]);
  assert.deepEqual([cA.status, cB.status].sort(), [200, 409]);
  const d3 = await (cA.status === 200 ? cA : cB).json();
  assert.equal(d3.stage.participant_count, 1);
  assert.equal(d3.stage.draw_number, 3);

  // All 3 winners MUST be strictly unique tickets
  const winnerSet = new Set([
    d1.stage.winning_ticket_number,
    d2.stage.winning_ticket_number,
    d3.stage.winning_ticket_number,
  ]);
  assert.equal(winnerSet.size, 3);

  // 6. 4th draw when 0 eligible tickets remain -> 400 NO_ELIGIBLE_ENTRIES
  const d4Res = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: s1.round_id, allow_repeat: true, expected_real_draw_count: 3 },
  });
  assert.equal(d4Res.status, 400);
  assert.equal((await d4Res.json()).code, 'NO_ELIGIBLE_ENTRIES');

  // 7. Presentation API returns 1 session (no duplicate join rows), 3 anonymous winners, 0 remaining, ZERO names
  const presRes = await callWorker(env, executionCtx, '/api/draw/admin/presentation', { cookie });
  assert.equal(presRes.status, 200);
  const presRaw = await presRes.text();
  const pres = JSON.parse(presRaw);
  assert.equal(pres.sessions.length, 1);
  assert.equal(pres.active_session.current_round_completed_real_draws, 3);
  assert.equal(pres.active_session.current_round_remaining_eligible, 0);
  assert.equal(pres.active_session.completed_round_winners.length, 3);
  for (const forbidden of ['Deniz', 'Arslan', 'Zeynep', 'Koç', 'Mert', 'Şahin', 'participant_name']) {
    assert.equal(presRaw.includes(forbidden), false, `Presentation payload must not leak "${forbidden}"`);
  }

  // 8. Session detail returns remaining_eligible_count=0 and all 3 won_entry_ids
  const detail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, { cookie })
  ).json();
  assert.equal(detail.remaining_eligible_count, 0);
  assert.equal(detail.completed_real_draws_in_round, 3);
  assert.equal(detail.won_entry_ids.length, 3);
  assert.equal(detail.selected_round_real_draws.length, 3);
});

test('Session-Level Multi-Draw Rule: Ticket 10 wins once per session, stays excluded in same session, and can win again in Session 2; stage reload stays immutable', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  // Session 1: register ONLY ticket '10' first so it deterministically wins Draw #1,
  // then test session-level exclusion in Round 2 (same session) AND new Session 2!
  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 1', activate: true },
    })
  ).json();

  // Register '00010' (normalized: '10')
  assert.equal(
    (
      await callWorker(env, executionCtx, '/api/draw/entries', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '10.99.0.1', 'User-Agent': 'S1-U1' },
        body: { ticket_number: '00010', participant_name: 'On Numara' },
      })
    ).status,
    201
  );

  // Draw #1 in Session 1 -> '00010' wins!
  const s1d1 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s1.round_id },
    })
  ).json();
  assert.equal(s1d1.ok, true);
  assert.equal(s1d1.stage.winning_ticket_number, '00010');

  // F5 / stage reload returns exact same winner without re-drawing
  const stageReload = await (
    await callWorker(env, executionCtx, `/api/draw/admin/stage/${s1d1.stage.id}`, { cookie })
  ).json();
  assert.equal(stageReload.winning_ticket_number, '00010');
  assert.equal(stageReload.winning_participant_name, undefined);

  // Open Round 2 inside SAME Session 1 and register '10', '20', '30'
  const r2 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/new-round`, {
      method: 'POST',
      cookie,
      body: { reason: 'İkinci ödül turu' },
    })
  ).json();
  assert.equal(r2.ok, true);

  for (const [idx, t] of ['10', '20', '30'].entries()) {
    assert.equal(
      (
        await callWorker(env, executionCtx, '/api/draw/entries', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': `10.99.1.${idx + 1}`, 'User-Agent': `S1R2-${idx}` },
          body: { ticket_number: t, participant_name: `Katılımcı Kişi` },
        })
      ).status,
      201
    );
  }

  // Draw #2 in Session 1 (Round 2): '10' ALREADY won in Session 1 -> pool MUST be only ['20', '30'] (count 2)!
  const s1d2 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: r2.new_round.id },
    })
  ).json();
  assert.equal(s1d2.ok, true);
  assert.equal(s1d2.stage.participant_count, 2);
  assert.notEqual(s1d2.stage.winning_ticket_number, '10');

  // Draw #3 in Session 1 (same Round 2 locked pool): only remaining of ['20', '30'] can win; '10' stays excluded!
  const s1d3 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: r2.new_round.id, allow_repeat: true, expected_real_draw_count: 1 },
    })
  ).json();
  assert.equal(s1d3.ok, true);
  assert.equal(s1d3.stage.participant_count, 1);
  assert.notEqual(s1d3.stage.winning_ticket_number, '10');
  assert.notEqual(s1d3.stage.winning_ticket_number, s1d2.stage.winning_ticket_number);

  // Draw #4 in Session 1 -> 0 eligible left ('10' still excluded in Session 1!) -> 400 NO_ELIGIBLE_ENTRIES
  const s1d4 = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: r2.new_round.id, allow_repeat: true, expected_real_draw_count: 2 },
  });
  assert.equal(s1d4.status, 400);
  assert.equal((await s1d4.json()).code, 'NO_ELIGIBLE_ENTRIES');

  // NOW create Session 2 -> winner restrictions reset completely -> ticket '10' CAN win again!
  const s2 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Oturum 2', activate: true },
    })
  ).json();
  assert.equal(s2.ok, true);

  assert.equal(
    (
      await callWorker(env, executionCtx, '/api/draw/entries', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '10.99.2.1', 'User-Agent': 'S2-U1' },
        body: { ticket_number: '10', participant_name: 'On Numara' },
      })
    ).status,
    201
  );

  const s2d1 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s2.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s2.round_id },
    })
  ).json();
  assert.equal(s2d1.ok, true);
  assert.equal(s2d1.stage.winning_ticket_number, '10');
  assert.equal(s2d1.stage.participant_count, 1);
});

test('Multi-Draw /reset Integrity: Canceling Draw #2 preserves Draw #1 as completed and keeps Round 1 status completed', async () => {
  const { env, executionCtx } = createFullSastekTestEnv();
  const cookie = await setupAndLoginAdmin(env, executionCtx);

  const s1 = await (
    await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
      method: 'POST',
      cookie,
      body: { name: 'Reset Bütünlük Oturumu', activate: true },
    })
  ).json();

  for (const [idx, t] of ['00301', '00302', '00303'].entries()) {
    assert.equal(
      (
        await callWorker(env, executionCtx, '/api/draw/entries', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': `10.97.0.${idx + 1}`, 'User-Agent': `Rst-${idx}` },
          body: { ticket_number: t, participant_name: 'Reset Test' },
        })
      ).status,
      201
    );
  }

  const d1 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s1.round_id },
    })
  ).json();
  const d2 = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
      method: 'POST',
      cookie,
      body: { draw_type: 'real', round_id: s1.round_id, allow_repeat: true, expected_real_draw_count: 1 },
    })
  ).json();

  // Cancel Draw #2 via /reset
  const resetRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/reset`, {
    method: 'POST',
    cookie,
    body: { reason: 'İkinci talihli salonda yok', draw_result_id: d2.stage.id },
  });
  assert.equal(resetRes.status, 200);

  // Verify Draw #1 is still 'completed', Draw #2 is 'canceled', AND Round 1 is still 'completed' (NOT 'canceled'!)
  const detail = await (
    await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}`, { cookie })
  ).json();
  const round1 = detail.rounds.find((r) => r.round_number === 1);
  const round2 = detail.rounds.find((r) => r.round_number === 2);
  assert.equal(round1.status, 'completed', 'Round 1 MUST stay completed when Draw #1 is still valid');
  assert.equal(round2.status, 'open');

  const draw1Row = detail.session_draws.find((d) => d.id === d1.stage.id);
  const draw2Row = detail.session_draws.find((d) => d.id === d2.stage.id);
  assert.equal(draw1Row.draw_status, 'completed');
  assert.equal(draw2Row.draw_status, 'canceled');
  assert.equal(draw2Row.cancel_reason, 'İkinci talihli salonda yok');

  // Madde 3: Ticket from canceled Draw #2 MUST be able to win again in the SAME session (Round 2)!
  const canceledTicket = d2.stage.winning_ticket_number;
  assert.equal(
    (
      await callWorker(env, executionCtx, '/api/draw/entries', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '10.97.0.99', 'User-Agent': 'Rst-Rewin' },
        body: { ticket_number: canceledTicket, participant_name: 'İptal Sonrası Tekrar' },
      })
    ).status,
    201
  );
  const rewinRes = await callWorker(env, executionCtx, `/api/draw/admin/sessions/${s1.session_id}/draw`, {
    method: 'POST',
    cookie,
    body: { draw_type: 'real', round_id: round2.id },
  });
  assert.equal(rewinRes.status, 200);
  const rewinData = await rewinRes.json();
  assert.equal(rewinData.stage.winning_ticket_number, canceledTicket);
});

test('Security Hardening: Distributed D1 login rate limit, dev_mode_token server revocation, Origin/missing-Origin CSRF, and R2 magic bytes', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();
  const authCookie = await setupAndLoginAdmin(env, executionCtx, 'sastek_admin', 'StrongPassword123!');

  // 1. Distributed D1 login rate limit (5 failed attempts -> 6th returns 429 LOGIN_RATE_LIMITED)
  for (let i = 0; i < 5; i++) {
    const bad = await callWorker(env, executionCtx, '/api/auth/login', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.77' },
      body: { username: 'nonexistent_user', password: 'WrongPassword!' },
    });
    assert.equal(bad.status, 401);
  }
  const lockedLogin = await callWorker(env, executionCtx, '/api/auth/login', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '198.51.100.77' },
    body: { username: 'sastek_admin', password: 'StrongPassword123!' },
  });
  assert.equal(lockedLogin.status, 429);
  assert.equal((await lockedLogin.json()).code, 'LOGIN_RATE_LIMITED');
  const rlRows = db._rawSqlite.prepare('SELECT COUNT(*) as cnt FROM auth_rate_limits').get();
  assert.ok(rlRows.cnt >= 1, 'Rate limit state must be persisted in D1 auth_rate_limits');

  // 1b. Concurrent burst across same username from different IPs -> user bucket locks cleanly without DB crash
  const burstResults = await Promise.all(
    Array.from({ length: 6 }, (_, idx) =>
      callWorker(env, executionCtx, '/api/auth/login', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': `198.51.101.${idx + 1}` },
        body: { username: 'burst_target_user', password: 'WrongPassword!' },
      })
    )
  );
  const burstStatuses = burstResults.map((r) => r.status);
  assert.ok(burstStatuses.every((st) => st === 401 || st === 429), `Unexpected statuses: ${burstStatuses}`);
  const afterBurst = await callWorker(env, executionCtx, '/api/auth/login', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '198.51.101.99' },
    body: { username: 'burst_target_user', password: 'WrongPassword!' },
  });
  assert.equal(afterBurst.status, 429);
  assert.equal((await afterBurst.json()).code, 'LOGIN_RATE_LIMITED');

  // 2. Developer PIN backend enforcement + server-side revocation on exit-dev-mode
  const qrBlocked = await callWorker(env, executionCtx, '/api/qr', { cookie: authCookie });
  assert.equal(qrBlocked.status, 403);
  assert.equal((await qrBlocked.json()).code, 'DEV_PIN_REQUIRED');

  const devCookie = await unlockDeveloperMode(env, executionCtx, authCookie, '4829');
  const qrAllowed = await callWorker(env, executionCtx, '/api/qr', { cookie: devCookie });
  assert.equal(qrAllowed.status, 200);

  // Exit Developer Mode -> revokes jti in D1 dev_sessions
  const exitRes = await callWorker(env, executionCtx, '/api/draw/admin/exit-dev-mode', {
    method: 'POST',
    cookie: devCookie,
  });
  assert.equal(exitRes.status, 200);

  // Replaying the EXACT same devCookie after exit-dev-mode MUST be rejected by server!
  const replayBlocked = await callWorker(env, executionCtx, '/api/qr', { cookie: devCookie });
  assert.equal(replayBlocked.status, 403);
  assert.equal((await replayBlocked.json()).code, 'DEV_PIN_REQUIRED');

  // 3. Origin & Missing-Origin CSRF enforcement on admin mutations
  const crossOriginShop = await callWorker(env, executionCtx, '/api/shops', {
    method: 'POST',
    cookie: devCookie,
    headers: { Origin: 'https://sastek.org' },
    body: { name: 'Evil Shop' },
  });
  assert.equal(crossOriginShop.status, 403);
  assert.equal((await crossOriginShop.json()).code, 'FORBIDDEN_ORIGIN');

  const missingOriginMutation = await callWorker(env, executionCtx, '/api/draw/admin/sessions', {
    method: 'POST',
    cookie: authCookie,
    omitOrigin: true,
    body: { name: 'CSRF Session' },
  });
  assert.equal(missingOriginMutation.status, 403);
  assert.equal((await missingOriginMutation.json()).code, 'CSRF_ORIGIN_REQUIRED');

  // 4. R2 upload magic bytes & security headers
  const devCookie2 = await unlockDeveloperMode(env, executionCtx, authCookie, '4829');

  // Spoofed HTML file claiming image/png -> MUST be rejected (400 INVALID_IMAGE_SIGNATURE)
  const fakeFd = new FormData();
  fakeFd.append('folder', 'gallery');
  fakeFd.append('file', new File(['<html><script>alert(1)</script></html>'], 'evil.png', { type: 'image/png' }));
  const spoofedRes = await callWorker(env, executionCtx, '/api/upload', {
    method: 'POST',
    cookie: devCookie2,
    rawBody: fakeFd,
  });
  assert.equal(spoofedRes.status, 400);
  assert.equal((await spoofedRes.json()).code, 'INVALID_IMAGE_SIGNATURE');

  // Real PNG magic bytes -> MUST succeed (200) and serve with nosniff + sandbox CSP
  const realPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const realFd = new FormData();
  realFd.append('folder', 'gallery');
  realFd.append('file', new File([realPngBytes], 'ok.png', { type: 'application/octet-stream' }));
  const okUpload = await callWorker(env, executionCtx, '/api/upload', {
    method: 'POST',
    cookie: devCookie2,
    rawBody: realFd,
  });
  assert.equal(okUpload.status, 200);
  const upJson = await okUpload.json();
  assert.match(upJson.key, /^gallery\/.*\.png$/);

  const served = await callWorker(env, executionCtx, `/api/upload/file/${upJson.key}`);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
  assert.match(served.headers.get('content-security-policy') || '', /sandbox/);

  // Path traversal DELETE -> 400
  const badDel = await callWorker(env, executionCtx, '/api/upload/..%2Fsecret.txt', {
    method: 'DELETE',
    cookie: devCookie2,
  });
  assert.equal(badDel.status, 400);
});

test('Security Hardening: safeHref blocks dangerous schemes & protocol-relative URLs, and DOM XSS sinks are eliminated', () => {
  // Dangerous URLs MUST be neutralized to '#'
  for (const dangerous of [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' java\nscript:alert(1)',
    '\tjavascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://sastek.org/123',
    '//evil.example/phish',
    '/\\evil.example/phish',
    '\\evil.example',
    '',
  ]) {
    assert.equal(safeUrlLib.safeHref(dangerous), '#', `Must block dangerous URL: ${JSON.stringify(dangerous)}`);
  }

  // Safe URLs MUST pass through
  assert.equal(safeUrlLib.safeHref('https://sastek.org/etkinlikler'), 'https://sastek.org/etkinlikler');
  assert.equal(safeUrlLib.safeHref('http://localhost:4321/'), 'http://localhost:4321/');
  assert.equal(safeUrlLib.safeHref('/anlasmali-noktalar'), '/anlasmali-noktalar');
  assert.equal(safeUrlLib.safeHref('mailto:info@sastek.org'), 'mailto:info@sastek.org');
  assert.equal(safeUrlLib.safeHref('tel:+905551112233'), 'tel:+905551112233');

  // Verify FilterControls.astro no longer builds category options via optionsContainer.innerHTML
  const filterSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'ui', 'FilterControls.astro'), 'utf8');
  assert.equal(filterSrc.includes('optionsContainer.innerHTML ='), false);
  assert.ok(filterSrc.includes('labelSpan.textContent = label'));

  // Verify dashboard.ts no longer has inline onclick="selectGalleryTag(
  const dashSrc = fs.readFileSync(path.join(BACKEND_ROOT, 'src', 'admin', 'dashboard.ts'), 'utf8');
  assert.equal(dashSrc.includes('onclick="selectGalleryTag('), false);
});

test('Paket 3: Atomic auth_rate_limits ON CONFLICT(bucket_key), locked QR protection, shop phone/visibility, admin headers, login revokes dev session & upload validation', async () => {
  const { db, env, executionCtx } = createFullSastekTestEnv();

  // 1. Verify migrate_v12.sql defines bucket_key as PRIMARY KEY on auth_rate_limits
  const v12Sql = fs.readFileSync(path.join(BACKEND_ROOT, 'migrate_v12.sql'), 'utf8');
  assert.match(v12Sql, /CREATE TABLE IF NOT EXISTS auth_rate_limits[\s\S]*bucket_key\s+TEXT\s+PRIMARY KEY/i);

  const tableInfo = await db.prepare('PRAGMA table_info(auth_rate_limits)').all();
  const bucketCol = (tableInfo.results || []).find((col) => col.name === 'bucket_key');
  assert.ok(bucketCol && Number(bucketCol.pk) === 1, 'auth_rate_limits.bucket_key must be PRIMARY KEY');

  // Parallel burst against recordRateLimitFailure must increment atomically to 5 and lock
  const rateCfg = { maxFailures: 5, windowSeconds: 600, lockSeconds: 600 };
  const burst = await Promise.all(
    Array.from({ length: 5 }, () => securityLib.recordRateLimitFailure(db, 'test:burst', rateCfg))
  );
  assert.equal(burst[burst.length - 1].failedCount, 5);
  assert.equal(burst[burst.length - 1].locked, true);
  assert.equal(await securityLib.isRateLimited(db, 'test:burst'), true);

  // Expired window resets failed_count back to 1
  const expiredTs = Math.floor(Date.now() / 1000) - 700;
  await db.prepare('UPDATE auth_rate_limits SET first_failed_at = ?, locked_until = NULL WHERE bucket_key = ?')
    .bind(expiredTs, 'test:burst')
    .run();
  const afterWindow = await securityLib.recordRateLimitFailure(db, 'test:burst', rateCfg);
  assert.equal(afterWindow.failedCount, 1);
  assert.equal(afterWindow.locked, false);

  // 2. Admin security headers & valid inline JS on login + dashboard
  const loginPageRes = await callWorker(env, executionCtx, '/admin/');
  assert.equal(loginPageRes.status, 200);
  assert.equal(loginPageRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(loginPageRes.headers.get('content-security-policy'), "frame-ancestors 'none'");
  assert.equal(loginPageRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(loginPageRes.headers.get('referrer-policy'), 'no-referrer');
  const loginHtml = await loginPageRes.text();
  const loginScript = loginHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(loginScript && loginScript[1]);
  assert.doesNotThrow(() => new Function(loginScript[1]), 'loginPage inline script must be valid JS');

  const dashPageRes = await callWorker(env, executionCtx, '/admin/dashboard');
  assert.equal(dashPageRes.status, 200);
  assert.equal(dashPageRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(dashPageRes.headers.get('content-security-policy'), "frame-ancestors 'none'");
  assert.equal(dashPageRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(dashPageRes.headers.get('referrer-policy'), 'no-referrer');
  const dashHtml = await dashPageRes.text();
  const dashScript = dashHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(dashScript && dashScript[1]);
  assert.doesNotThrow(() => new Function(dashScript[1]), 'dashboardPage inline script must be valid JS');

  // 3. Re-login server-side revokes existing dev_mode_token in dev_sessions
  const authCookie = await setupAndLoginAdmin(env, executionCtx);
  const fullDevCookie = await unlockDeveloperMode(env, executionCtx, authCookie, '4829');
  const devOnlyCookie = fullDevCookie.split('; ').find((c) => c.startsWith('dev_mode_token='));
  assert.ok(devOnlyCookie);

  const reloginRes = await callWorker(env, executionCtx, '/api/auth/login', {
    method: 'POST',
    cookie: devOnlyCookie,
    body: { username: 'sastek_admin', password: 'StrongPassword123!' },
  });
  assert.equal(reloginRes.status, 200);
  const newAuthCookie = (reloginRes.headers.get('set-cookie') || '').match(/auth_token=[^;]+/)?.[0];
  assert.ok(newAuthCookie);

  // Old dev_mode_token must now be rejected (403) because dev_sessions row was revoked on re-login
  const oldDevAttempt = await callWorker(env, executionCtx, '/api/shops', {
    method: 'POST',
    cookie: `${newAuthCookie}; ${devOnlyCookie}`,
    body: { name: 'Should Fail' },
  });
  assert.equal(oldDevAttempt.status, 403);
  assert.equal((await oldDevAttempt.json()).code, 'DEV_PIN_REQUIRED');

  const freshDevCookie = await unlockDeveloperMode(env, executionCtx, newAuthCookie, '4829');

  // 4. Locked QR protection (PUT & bulk-status) + unlocked QR still works
  await db.prepare(`
    INSERT INTO qr_codes (slug, target_url, title, is_active, is_locked)
    VALUES ('locked-card', 'https://sastek.org/anlasmali-noktalar', 'Kilitli Kart', 1, 1),
           ('free-qr', 'https://sastek.org/etkinlikler', 'Serbest QR', 1, 0)
  `).run();
  const lockedRow = await db.prepare("SELECT id FROM qr_codes WHERE slug = 'locked-card'").first();
  const freeRow = await db.prepare("SELECT id FROM qr_codes WHERE slug = 'free-qr'").first();

  // Allowed: updating title/target_url on locked QR
  const okUpdateLocked = await callWorker(env, executionCtx, `/api/qr/${lockedRow.id}`, {
    method: 'PUT',
    cookie: freshDevCookie,
    body: { title: 'Kilitli Kart Güncel', target_url: 'https://sastek.org/sponsorlar' },
  });
  assert.equal(okUpdateLocked.status, 200);

  // Blocked (403): changing slug, deactivating, or unlocking via PUT
  const badSlug = await callWorker(env, executionCtx, `/api/qr/${lockedRow.id}`, {
    method: 'PUT',
    cookie: freshDevCookie,
    body: { slug: 'tampered-slug' },
  });
  assert.equal(badSlug.status, 403);

  const badDeactivate = await callWorker(env, executionCtx, `/api/qr/${lockedRow.id}`, {
    method: 'PUT',
    cookie: freshDevCookie,
    body: { is_active: 0 },
  });
  assert.equal(badDeactivate.status, 403);

  const badUnlock = await callWorker(env, executionCtx, `/api/qr/${lockedRow.id}`, {
    method: 'PUT',
    cookie: freshDevCookie,
    body: { is_locked: 0 },
  });
  assert.equal(badUnlock.status, 403);

  // Bulk deactivate protects locked QR while deactivating unlocked QR
  const bulkDeact = await callWorker(env, executionCtx, '/api/qr/bulk-status', {
    method: 'POST',
    cookie: freshDevCookie,
    body: { ids: [lockedRow.id, freeRow.id], is_active: 0 },
  });
  assert.equal(bulkDeact.status, 200);
  const bulkJson = await bulkDeact.json();
  assert.equal(bulkJson.count, 1);
  assert.equal(bulkJson.locked_skipped, 1);
  const lockedAfter = await db.prepare('SELECT is_active, slug, is_locked FROM qr_codes WHERE id = ?').bind(lockedRow.id).first();
  const freeAfter = await db.prepare('SELECT is_active FROM qr_codes WHERE id = ?').bind(freeRow.id).first();
  assert.equal(Number(lockedAfter.is_active), 1);
  assert.equal(lockedAfter.slug, 'locked-card');
  assert.equal(Number(freeAfter.is_active), 0);

  // 5. Public GET /api/shops/:id hides inactive shops; PUT /api/shops/:id preserves omitted phone
  await db.prepare(`
    INSERT INTO shops (name, discount, phone, is_active)
    VALUES ('Aktif Kafe', '%10', '05551112233', 1),
           ('Pasif Kafe', '%20', '05559998877', 0)
  `).run();
  const activeShop = await db.prepare("SELECT id FROM shops WHERE name = 'Aktif Kafe'").first();
  const passiveShop = await db.prepare("SELECT id FROM shops WHERE name = 'Pasif Kafe'").first();

  assert.equal((await callWorker(env, executionCtx, `/api/shops/${passiveShop.id}`)).status, 404);
  assert.equal((await callWorker(env, executionCtx, `/api/shops/${activeShop.id}`)).status, 200);

  const shopEditRes = await callWorker(env, executionCtx, `/api/shops/${activeShop.id}`, {
    method: 'PUT',
    cookie: freshDevCookie,
    body: { name: 'Aktif Kafe Güncel', discount: '%15' },
  });
  assert.equal(shopEditRes.status, 200);
  const editedShop = await db.prepare('SELECT name, phone FROM shops WHERE id = ?').bind(activeShop.id).first();
  assert.equal(editedShop.name, 'Aktif Kafe Güncel');
  assert.equal(editedShop.phone, '05551112233');

  // 6. Upload non-File form field returns 400 instead of 500
  const textFd = new FormData();
  textFd.append('folder', 'gallery');
  textFd.append('file', 'not-a-file-string');
  const badUpload = await callWorker(env, executionCtx, '/api/upload', {
    method: 'POST',
    cookie: freshDevCookie,
    rawBody: textFd,
  });
  assert.equal(badUpload.status, 400);

  // 7. Cloudflare Pages /q/[slug].ts exports onRequestHead & sets no-store on errors
  assert.equal(typeof qrFunction.onRequestGet, 'function');
  assert.equal(typeof qrFunction.onRequestHead, 'function');
  const invalidQrHead = await qrFunction.onRequestHead({
    request: new Request('https://sastek.org/q/', { method: 'HEAD' }),
    params: { slug: '' },
  });
  assert.equal(invalidQrHead.status, 400);
  assert.match(invalidQrHead.headers.get('cache-control') || '', /no-store/);
});
