-- Migration: 013_user_organization_links.sql
-- Description: Links operational user accounts (collector, recycler) to their
--              authoritative collection center or recycling facility for strict
--              server-side organization isolation.
-- Target: PostgreSQL 14+

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS collection_center_id UUID REFERENCES collection_centers(id) ON DELETE SET NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_collection_center ON users(collection_center_id);
CREATE INDEX IF NOT EXISTS idx_users_recycler ON users(recycler_id);
