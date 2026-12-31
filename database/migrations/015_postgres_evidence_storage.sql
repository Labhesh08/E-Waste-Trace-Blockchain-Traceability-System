-- Migration: 015_postgres_evidence_storage.sql
-- Description: Adds PostgreSQL BYTEA persistent evidence storage (Option A —
--              zero-cost, no-card, Render-ephemeral-disk-free) with FORCE RLS
--              workspace isolation, atomic metadata/binary persistence, and
--              automatic cascade cleanup on workspace expiry or reset.
-- Target: PostgreSQL 14+

-- 1. Track active storage driver per attachment (preserves local & s3/r2 compatibility)
ALTER TABLE evidence_attachments
    ADD COLUMN IF NOT EXISTS storage_driver VARCHAR(16) NOT NULL DEFAULT 'local'
    CHECK (storage_driver IN ('local', 's3', 'postgres'));

-- 2. Binary evidence blob table linked 1:1 with evidence_attachments
CREATE TABLE IF NOT EXISTS evidence_blobs (
    evidence_id UUID PRIMARY KEY REFERENCES evidence_attachments(id) ON DELETE CASCADE,
    workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
        DEFAULT auth.current_workspace_id(),
    content BYTEA NOT NULL
        CHECK (octet_length(content) > 0 AND octet_length(content) <= 10485760),
    byte_size INTEGER NOT NULL
        CHECK (byte_size > 0 AND byte_size <= 10485760),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_evidence_blobs_workspace_id
    ON evidence_blobs(workspace_id);

-- 3. Enable & FORCE Row Level Security with restrictive workspace isolation
ALTER TABLE evidence_blobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_blobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_evidence_blobs_workspace_isolation ON evidence_blobs;
CREATE POLICY p_evidence_blobs_workspace_isolation ON evidence_blobs AS RESTRICTIVE
    FOR ALL
    USING (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())
    WITH CHECK (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id());

DROP POLICY IF EXISTS p_evidence_blobs_app_access ON evidence_blobs;
CREATE POLICY p_evidence_blobs_app_access ON evidence_blobs AS PERMISSIVE
    FOR ALL
    USING (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())
    WITH CHECK (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id());

-- 4. Grant least-privilege runtime access if ewaste_runtime exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ewaste_runtime') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE evidence_blobs TO ewaste_runtime;
    END IF;
END
$$;
