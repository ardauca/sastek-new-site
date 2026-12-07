-- SASTEK D1 Migration V12:
-- 1. Upgrade multi-draw winner uniqueness from round-level to SESSION-level
--    (same normalized ticket can win at most ONCE per session across all draws/rounds,
--     and resets cleanly when a new session is created).
-- 2. Add D1-backed distributed auth rate limiting (`auth_rate_limits`).
-- 3. Add server-side Developer Mode session tracking (`dev_sessions`) for `dev_mode_token` revocation.
--
-- Run locally:  npx wrangler d1 execute sastek-db --local --file=migrate_v12.sql
-- Run remotely: npx wrangler d1 execute sastek-db --remote --file=migrate_v12.sql

-- 1. Session-level unique winner constraint (replaces round-level index from V11)
DROP INDEX IF EXISTS idx_draw_results_unique_real_winner_per_round;

CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_results_unique_real_winner_per_session
  ON draw_results(session_id, winning_ticket_normalized)
  WHERE draw_type = 'real' AND draw_status = 'completed';

CREATE INDEX IF NOT EXISTS idx_draw_results_session_real_status
  ON draw_results(session_id, draw_type, draw_status, id DESC);

-- 2. Distributed rate-limiting table for admin login & Developer PIN verification
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key      TEXT PRIMARY KEY,
  failed_count    INTEGER NOT NULL DEFAULT 0,
  first_failed_at INTEGER NOT NULL,
  locked_until    INTEGER,
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_locked
  ON auth_rate_limits(locked_until);

-- 3. Server-side Developer Mode sessions (enables true server-side revocation on exit/logout)
CREATE TABLE IF NOT EXISTS dev_sessions (
  jti         TEXT PRIMARY KEY,
  admin_id    INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  revoked_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_dev_sessions_admin
  ON dev_sessions(admin_id, revoked_at, expires_at);
