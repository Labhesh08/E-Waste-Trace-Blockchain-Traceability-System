-- Migration: 004_customer_workflow_adjustments.sql
-- Description: Allow optional model field on e-waste items and add composite indexes for fast customer queries
-- Target: PostgreSQL 14+ / Supabase

-- 1. Allow model to be optional on ewaste_items (satisfying Customer Module requirement)
ALTER TABLE ewaste_items ALTER COLUMN model DROP NOT NULL;

-- 2. Performance indexes for customer dashboard and item listings
CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_created 
    ON ewaste_items(owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pickup_requests_cust_created 
    ON pickup_requests(customer_id, created_at DESC);

-- 3. Composite index for customer status filtering
CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_status 
    ON ewaste_items(owner_id, current_status);
