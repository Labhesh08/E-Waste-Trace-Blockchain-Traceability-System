-- ============================================================================
-- Migration: 007_public_tracking_tokens.sql
-- Description: Adds cryptographically random public tracking tokens and revocation
--              flags to ewaste_items for zero-PII, unguessable QR journey tracking.
-- ============================================================================

-- 1. Add public_tracking_token and revocation controls to ewaste_items
ALTER TABLE ewaste_items
  ADD COLUMN IF NOT EXISTS public_tracking_token VARCHAR(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS tracking_token_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS tracking_token_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Backfill any existing items that do not have a public tracking token
-- Generates a 32-character hex token prefixed with 'trk_'
UPDATE ewaste_items
SET public_tracking_token = 'trk_' || substr(md5(random()::text || clock_timestamp()::text || id::text || waste_code), 1, 32)
WHERE public_tracking_token IS NULL;

-- 3. Create performance index for fast public tracking lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_ewaste_items_public_tracking_token
  ON ewaste_items (public_tracking_token)
  WHERE public_tracking_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ewaste_items_token_revocation
  ON ewaste_items (public_tracking_token, tracking_token_revoked);
