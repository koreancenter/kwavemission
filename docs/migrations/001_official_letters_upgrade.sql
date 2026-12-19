-- ============================================================================
-- Migration: 001_official_letters_upgrade.sql
-- Adds revision tracking, updated_at, explicit issue_date, and show_seal flag
-- to official_letters without affecting existing records or secret_tokens.
--
-- Usage (local):
--   npx wrangler d1 execute kwavemission --local --file=docs/migrations/001_official_letters_upgrade.sql
-- Usage (remote / production):
--   npx wrangler d1 execute kwavemission --remote --file=docs/migrations/001_official_letters_upgrade.sql
--
-- Note: SQLite/D1 does not allow non-constant defaults (e.g. CURRENT_TIMESTAMP)
-- inside ALTER TABLE ... ADD COLUMN, so updated_at is added nullable and then
-- backfilled from created_at.
-- ============================================================================

ALTER TABLE official_letters ADD COLUMN updated_at DATETIME;
ALTER TABLE official_letters ADD COLUMN revision INTEGER DEFAULT 1;
ALTER TABLE official_letters ADD COLUMN issue_date TEXT;
ALTER TABLE official_letters ADD COLUMN show_seal INTEGER DEFAULT 1;

-- Backfill existing records cleanly
UPDATE official_letters
SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
WHERE updated_at IS NULL;

UPDATE official_letters
SET revision = COALESCE(revision, 1)
WHERE revision IS NULL;

UPDATE official_letters
SET issue_date = COALESCE(issue_date, substr(created_at, 1, 10))
WHERE issue_date IS NULL AND created_at IS NOT NULL;

UPDATE official_letters
SET show_seal = COALESCE(show_seal, 1)
WHERE show_seal IS NULL;
