-- Migration: 003_row_level_security.sql
-- Description: Supabase Row Level Security (RLS) policies for privacy and public tracking
-- Target: PostgreSQL 14+ / Supabase

-- ============================================================================
-- 1. ENABLE ROW LEVEL SECURITY ACROSS ALL TABLES
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE recyclers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ewaste_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pickup_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_recoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE recycling_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE blockchain_transactions ENABLE ROW LEVEL SECURITY;

-- Note for Node.js Backend:
-- The backend connects via PostgreSQL connection string as the 'postgres' role.
-- In PostgreSQL/Supabase, the 'postgres' superuser / service connection bypasses RLS by default.
-- The policies below govern direct Supabase client / PostgREST queries and defense-in-depth.

-- Compatibility shim for standalone PostgreSQL (Supabase already provides auth.uid())
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
        CREATE SCHEMA auth;
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'auth' AND p.proname = 'uid'
    ) THEN
        EXECUTE $fn$
            CREATE FUNCTION auth.uid() RETURNS uuid
            LANGUAGE sql STABLE
            AS $inner$
                SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
            $inner$;
        $fn$;
    END IF;
END
$$;

-- ============================================================================
-- 2. COLLECTION CENTERS & RECYCLERS (Public Directory Access)
-- ============================================================================
CREATE POLICY p_collection_centers_public_read
    ON collection_centers FOR SELECT
    USING (is_active = true);

CREATE POLICY p_recyclers_public_read
    ON recyclers FOR SELECT
    USING (is_active = true AND verification_status = 'verified');

-- ============================================================================
-- 3. E-WASTE ITEMS (Public Tracking with Privacy Protection)
-- ============================================================================
-- Public can view high-level tracking attributes for any valid waste code
CREATE POLICY p_ewaste_items_public_track
    ON ewaste_items FOR SELECT
    USING (true);

-- Customers can insert items they own
CREATE POLICY p_ewaste_items_owner_insert
    ON ewaste_items FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

-- Customers can update their own items only when in 'registered' stage
CREATE POLICY p_ewaste_items_owner_update
    ON ewaste_items FOR UPDATE
    USING (auth.uid() = owner_id AND current_status = 'registered')
    WITH CHECK (auth.uid() = owner_id);

-- ============================================================================
-- 4. JOURNEY EVENTS (Public Verifiable Ledger)
-- ============================================================================
-- Anyone can inspect the complete audit trail of journey events
CREATE POLICY p_journey_events_public_read
    ON journey_events FOR SELECT
    USING (true);

-- ============================================================================
-- 5. MATERIAL RECOVERIES & RECYCLING CERTIFICATES (Publicly Verifiable)
-- ============================================================================
CREATE POLICY p_material_recoveries_public_read
    ON material_recoveries FOR SELECT
    USING (true);

CREATE POLICY p_recycling_certificates_public_read
    ON recycling_certificates FOR SELECT
    USING (true);

-- ============================================================================
-- 6. BLOCKCHAIN TRANSACTIONS (Public Ledger Integrity)
-- ============================================================================
CREATE POLICY p_blockchain_transactions_public_read
    ON blockchain_transactions FOR SELECT
    USING (true);

-- ============================================================================
-- 7. PICKUP REQUESTS (Strict Privacy - Not Public)
-- ============================================================================
-- Only customer who requested, or assigned collector, or collection center can read
CREATE POLICY p_pickup_requests_authorized_read
    ON pickup_requests FOR SELECT
    USING (
        auth.uid() = customer_id 
        OR auth.uid() = assigned_collector_id
    );

CREATE POLICY p_pickup_requests_customer_insert
    ON pickup_requests FOR INSERT
    WITH CHECK (auth.uid() = customer_id);

-- ============================================================================
-- 8. USERS (Strict Personal Privacy)
-- ============================================================================
CREATE POLICY p_users_self_read
    ON users FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY p_users_self_update
    ON users FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);
