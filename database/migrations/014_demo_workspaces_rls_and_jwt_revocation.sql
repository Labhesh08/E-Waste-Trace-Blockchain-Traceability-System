-- Migration: 014_demo_workspaces_rls_and_jwt_revocation.sql
-- Description: Isolated per-visitor demo workspaces, JWT revocation ledger,
--              least-privilege runtime role (ewaste_runtime), and FORCE ROW LEVEL SECURITY
--              tenant isolation across all workspace-scoped tables (SEC-02 + SEC-05).
-- Target: PostgreSQL 14+

-- ============================================================================
-- 1. DEMO WORKSPACES TABLE (Per-Visitor Isolated Synthetic Tenants)
-- ============================================================================
CREATE TABLE IF NOT EXISTS demo_workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_code VARCHAR(32) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'expired', 'purged')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    seeded_at TIMESTAMPTZ,
    purged_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_demo_workspaces_status_expires
    ON demo_workspaces(status, expires_at);

-- ============================================================================
-- 2. JWT REVOCATION TABLE (Closes SEC-05 Token Revocation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE,
    reason VARCHAR(64) NOT NULL DEFAULT 'logout',
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at
    ON revoked_tokens(expires_at);

-- ============================================================================
-- 3. RLS SESSION CONTEXT HELPERS (Transaction-Local via set_config(..., true))
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
        CREATE SCHEMA auth;
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION auth.current_workspace_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_workspace_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION auth.current_user_role() RETURNS text
LANGUAGE sql STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_user_role', true), '');
$$;

CREATE OR REPLACE FUNCTION auth.is_rls_bypass() RETURNS boolean
LANGUAGE sql STABLE
AS $$
    SELECT current_setting('app.bypass_rls', true) = 'true';
$$;

-- ============================================================================
-- 4. ADD workspace_id WITH TRANSACTION-LOCAL DEFAULT TO TENANT-SCOPED TABLES
--    NULL = real platform data; UUID = isolated single visitor demo workspace.
--    Because DEFAULT reads app.current_workspace_id, existing route INSERTs
--    automatically tag rows with the active visitor workspace.
-- ============================================================================
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE ewaste_items
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE pickup_requests
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE shipments
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE journey_events
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE material_recoveries
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE recycling_certificates
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE complaints
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE evidence_attachments
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

ALTER TABLE blockchain_outbox
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES demo_workspaces(id) ON DELETE CASCADE
    DEFAULT auth.current_workspace_id();

CREATE INDEX IF NOT EXISTS idx_users_workspace_id ON users(workspace_id);
CREATE INDEX IF NOT EXISTS idx_ewaste_items_workspace_id ON ewaste_items(workspace_id);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_workspace_id ON pickup_requests(workspace_id);
CREATE INDEX IF NOT EXISTS idx_shipments_workspace_id ON shipments(workspace_id);
CREATE INDEX IF NOT EXISTS idx_journey_events_workspace_id ON journey_events(workspace_id);
CREATE INDEX IF NOT EXISTS idx_material_recoveries_workspace_id ON material_recoveries(workspace_id);
CREATE INDEX IF NOT EXISTS idx_recycling_certificates_workspace_id ON recycling_certificates(workspace_id);
CREATE INDEX IF NOT EXISTS idx_complaints_workspace_id ON complaints(workspace_id);
CREATE INDEX IF NOT EXISTS idx_evidence_attachments_workspace_id ON evidence_attachments(workspace_id);
CREATE INDEX IF NOT EXISTS idx_blockchain_outbox_workspace_id ON blockchain_outbox(workspace_id);

-- ============================================================================
-- 5. ENABLE & FORCE ROW LEVEL SECURITY + RESTRICTIVE WORKSPACE ISOLATION
--    Even the table owner cannot bypass RLS when FORCE ROW LEVEL SECURITY is set.
--    Note: PostgreSQL superusers always bypass RLS; connect runtime via ewaste_runtime.
-- ============================================================================
DO $$
DECLARE
    tbl text;
    scoped_tables text[] := ARRAY[
        'users',
        'ewaste_items',
        'pickup_requests',
        'shipments',
        'journey_events',
        'material_recoveries',
        'recycling_certificates',
        'complaints',
        'evidence_attachments',
        'blockchain_outbox'
    ];
BEGIN
    FOREACH tbl IN ARRAY scoped_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);

        EXECUTE format('DROP POLICY IF EXISTS p_%s_workspace_isolation ON %I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY p_%s_workspace_isolation ON %I AS RESTRICTIVE
             FOR ALL
             USING (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())
             WITH CHECK (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS p_%s_app_access ON %I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY p_%s_app_access ON %I AS PERMISSIVE
             FOR ALL
             USING (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())
             WITH CHECK (auth.is_rls_bypass() OR workspace_id IS NOT DISTINCT FROM auth.current_workspace_id())',
            tbl, tbl
        );
    END LOOP;
END
$$;

-- Restrict demo_workspaces itself to own workspace or explicit bypass
ALTER TABLE demo_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_workspaces FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_demo_workspaces_isolation ON demo_workspaces;
CREATE POLICY p_demo_workspaces_isolation ON demo_workspaces AS RESTRICTIVE
    FOR ALL
    USING (auth.is_rls_bypass() OR id = auth.current_workspace_id())
    WITH CHECK (auth.is_rls_bypass() OR id = auth.current_workspace_id());

DROP POLICY IF EXISTS p_demo_workspaces_app_access ON demo_workspaces;
CREATE POLICY p_demo_workspaces_app_access ON demo_workspaces AS PERMISSIVE
    FOR ALL
    USING (auth.is_rls_bypass() OR id = auth.current_workspace_id())
    WITH CHECK (auth.is_rls_bypass() OR id = auth.current_workspace_id());

-- Enable & force RLS on blockchain_transactions so unbypassed runtime sessions only access safely
ALTER TABLE blockchain_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE blockchain_transactions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_blockchain_transactions_app_access ON blockchain_transactions;
CREATE POLICY p_blockchain_transactions_app_access ON blockchain_transactions AS PERMISSIVE
    FOR ALL
    USING (
        auth.is_rls_bypass()
        OR EXISTS (
            SELECT 1 FROM journey_events je
            WHERE je.id = blockchain_transactions.journey_event_id
        )
    )
    WITH CHECK (auth.is_rls_bypass() OR auth.current_workspace_id() IS NULL OR EXISTS (
        SELECT 1 FROM journey_events je
        WHERE je.id = blockchain_transactions.journey_event_id
    ));

-- Enable & force RLS on complaint_evidence scoped via parent complaints row
ALTER TABLE complaint_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_evidence FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_complaint_evidence_app_access ON complaint_evidence;
CREATE POLICY p_complaint_evidence_app_access ON complaint_evidence AS PERMISSIVE
    FOR ALL
    USING (
        auth.is_rls_bypass()
        OR EXISTS (
            SELECT 1 FROM complaints c
            WHERE c.id = complaint_evidence.complaint_id
        )
    )
    WITH CHECK (
        auth.is_rls_bypass()
        OR EXISTS (
            SELECT 1 FROM complaints c
            WHERE c.id = complaint_evidence.complaint_id
        )
    );

-- ============================================================================
-- 6. LEAST-PRIVILEGE RUNTIME DATABASE ROLE (ewaste_runtime, NOBYPASSRLS)
--    Created as NOLOGIN (zero hardcoded passwords) when the migrating role has
--    CREATEROLE privilege. On locked-down hosts (or non-CREATEROLE migration
--    users), run database/provision-runtime-role.sql once as the DB admin.
--    Because FORCE ROW LEVEL SECURITY is enabled above, non-superuser table
--    owners (such as ewaste_app) are also strictly bound by all RLS policies.
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ewaste_runtime') THEN
        BEGIN
            CREATE ROLE ewaste_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
        EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skipping CREATE ROLE ewaste_runtime (insufficient privilege); run database/provision-runtime-role.sql as DB admin.';
        END;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ewaste_runtime') THEN
        GRANT USAGE ON SCHEMA public TO ewaste_runtime;
        GRANT USAGE ON SCHEMA auth TO ewaste_runtime;
        GRANT EXECUTE ON FUNCTION auth.uid() TO ewaste_runtime;
        GRANT EXECUTE ON FUNCTION auth.current_workspace_id() TO ewaste_runtime;
        GRANT EXECUTE ON FUNCTION auth.current_user_role() TO ewaste_runtime;
        GRANT EXECUTE ON FUNCTION auth.is_rls_bypass() TO ewaste_runtime;

        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ewaste_runtime;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ewaste_runtime;

        ALTER DEFAULT PRIVILEGES IN SCHEMA public
            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ewaste_runtime;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public
            GRANT USAGE, SELECT ON SEQUENCES TO ewaste_runtime;

        REVOKE INSERT, UPDATE, DELETE ON TABLE schema_migrations FROM ewaste_runtime;
    END IF;
END
$$;
