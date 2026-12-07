-- SASTEK D1 Migration V11: Multi-Draw Support per Locked Participation Round
-- Allows running multiple real prize draws on the same locked participation round
-- while guaranteeing that the same ticket (winning_entry_id) can NEVER win twice
-- in the same participation round.
--
-- Run locally:  npx wrangler d1 execute sastek-db --local --file=migrate_v11.sql
-- Run remotely: npx wrangler d1 execute sastek-db --remote --file=migrate_v11.sql

-- 1. Remove the old 1-real-draw-per-round constraint
DROP INDEX IF EXISTS idx_draw_results_single_real_per_round;

-- 2. Enforce at DB level that the same entry/ticket cannot win more than one
--    completed real draw in the same participation round
CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_results_unique_real_winner_per_round
  ON draw_results(participation_round_id, winning_entry_id)
  WHERE draw_type = 'real' AND draw_status = 'completed';

-- 3. Speed up lookup of completed real draws within a round (for eligible pool & presentation summary)
CREATE INDEX IF NOT EXISTS idx_draw_results_round_real_status
  ON draw_results(participation_round_id, draw_type, draw_status, id DESC);
