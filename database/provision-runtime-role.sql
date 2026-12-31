-- ============================================================================
-- One-time PostgreSQL Admin Bootstrap: Least-Privilege Runtime Role (SEC-02)
-- Run as the database owner / superuser (e.g., Neon console admin role).
-- NEVER commit real passwords here. Set the password out-of-band with:
--   ALTER ROLE ewaste_runtime WITH LOGIN PASSWORD '<STRONG_RANDOM_SECRET>';
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ewaste_runtime') THEN
        CREATE ROLE ewaste_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
    END IF;
END
$$;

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
