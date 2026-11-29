-- SASTEK D1 Migration V9: Event Draw (Çekiliş) Module
-- Run locally:  npx wrangler d1 execute sastek-db --local --file=migrate_v9.sql
-- Run remotely: npx wrangler d1 execute sastek-db --remote --file=migrate_v9.sql

-- 1. Draw Sessions (Etkinlik Oturumları)
CREATE TABLE IF NOT EXISTS draw_sessions (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  name                TEXT NOT NULL,
  is_active           INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_by_admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Enforce globally at most ONE active session at any moment
CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_sessions_single_active
  ON draw_sessions(is_active) WHERE is_active = 1;

-- 2. Participation Rounds (Bağımsız Katılım Dönemleri)
CREATE TABLE IF NOT EXISTS draw_rounds (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id    INTEGER NOT NULL REFERENCES draw_sessions(id) ON DELETE RESTRICT,
  round_number  INTEGER NOT NULL CHECK (round_number >= 1),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'canceled')),
  started_at    TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(session_id, round_number)
);

-- Enforce at most ONE open participation round per session
CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_rounds_single_open
  ON draw_rounds(session_id) WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_draw_rounds_session_num
  ON draw_rounds(session_id, round_number DESC);

-- 3. Draw Entries (Katılımcı ve Bilet Kayıtları)
CREATE TABLE IF NOT EXISTS draw_entries (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id                INTEGER NOT NULL REFERENCES draw_sessions(id) ON DELETE RESTRICT,
  participation_round_id    INTEGER NOT NULL REFERENCES draw_rounds(id) ON DELETE RESTRICT,
  ticket_number_original    TEXT NOT NULL,
  ticket_number_normalized  TEXT NOT NULL,
  participant_name          TEXT NOT NULL,
  ip_hash                   TEXT,
  created_at                TEXT NOT NULL DEFAULT (datetime('now')),
  -- Same normalized ticket can only be registered once per participation round
  UNIQUE(participation_round_id, ticket_number_normalized)
);

CREATE INDEX IF NOT EXISTS idx_draw_entries_round_id
  ON draw_entries(participation_round_id, id ASC);

CREATE INDEX IF NOT EXISTS idx_draw_entries_session_id
  ON draw_entries(session_id);

CREATE INDEX IF NOT EXISTS idx_draw_entries_ip_rate
  ON draw_entries(ip_hash, created_at);

-- 4. Draw Results (Gerçek ve Test Çekiliş Sonuçları)
CREATE TABLE IF NOT EXISTS draw_results (
  id                          INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id                  INTEGER NOT NULL REFERENCES draw_sessions(id) ON DELETE RESTRICT,
  participation_round_id      INTEGER NOT NULL REFERENCES draw_rounds(id) ON DELETE RESTRICT,
  draw_number                 INTEGER NOT NULL CHECK (draw_number >= 1),
  draw_type                   TEXT NOT NULL CHECK (draw_type IN ('real', 'test')),
  draw_status                 TEXT NOT NULL DEFAULT 'completed' CHECK (draw_status IN ('completed', 'canceled')),
  winning_entry_id            INTEGER NOT NULL REFERENCES draw_entries(id) ON DELETE RESTRICT,
  winning_ticket_number       TEXT NOT NULL,
  winning_ticket_normalized   TEXT NOT NULL,
  winning_participant_name    TEXT NOT NULL,
  participant_count           INTEGER NOT NULL CHECK (participant_count >= 1),
  participant_pool_hash       TEXT NOT NULL,
  wheel_tickets_json          TEXT NOT NULL,
  started_at                  TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at                TEXT NOT NULL DEFAULT (datetime('now')),
  canceled_at                 TEXT,
  cancel_reason               TEXT,
  created_by_admin_id         INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_by_admin_username   TEXT,
  canceled_by_admin_id        INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  canceled_by_admin_username  TEXT
);

-- Enforce at most ONE real draw per participation round (prevents double-draw & reuse of finished rounds)
CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_results_single_real_per_round
  ON draw_results(participation_round_id) WHERE draw_type = 'real';

-- Enforce strictly sequential unique draw_number within each session
CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_results_session_draw_num
  ON draw_results(session_id, draw_number);

CREATE INDEX IF NOT EXISTS idx_draw_results_session
  ON draw_results(session_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_draw_results_type_status
  ON draw_results(draw_type, draw_status, id DESC);

-- 5. Draw Audit Logs (İptal, Reset ve Yönetici İşlem Geçmişi)
CREATE TABLE IF NOT EXISTS draw_audit_logs (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id              INTEGER REFERENCES draw_sessions(id) ON DELETE RESTRICT,
  participation_round_id  INTEGER REFERENCES draw_rounds(id) ON DELETE RESTRICT,
  draw_result_id          INTEGER REFERENCES draw_results(id) ON DELETE RESTRICT,
  action                  TEXT NOT NULL,
  reason                  TEXT,
  details_json            TEXT,
  admin_id                INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  admin_username          TEXT,
  created_at              TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_draw_audit_logs_session
  ON draw_audit_logs(session_id, id DESC);
