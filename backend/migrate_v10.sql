-- SASTEK D1 Migration V10: Soft-delete support for Draw Sessions (Oturum Kaldırma)
-- Preserves all historical draw_results, draw_entries, and draw_audit_logs with ON DELETE RESTRICT intact.
-- Run locally:  npx wrangler d1 execute sastek-db --local --file=migrate_v10.sql
-- Run remotely: npx wrangler d1 execute sastek-db --remote --file=migrate_v10.sql

ALTER TABLE draw_sessions ADD COLUMN deleted_at TEXT;

CREATE INDEX IF NOT EXISTS idx_draw_sessions_deleted_at
  ON draw_sessions(deleted_at);
