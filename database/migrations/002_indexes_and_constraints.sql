-- Migration: 002_indexes_and_constraints.sql
-- Description: Performance indexes, uniqueness constraints, and search optimizations
-- Target: PostgreSQL 14+ / Supabase

-- ============================================================================
-- 1. E-WASTE ITEMS INDEXES
-- ============================================================================
-- Fast public tracking code lookup
CREATE UNIQUE INDEX IF NOT EXISTS idx_ewaste_items_waste_code 
    ON ewaste_items(waste_code);

-- Lookup items owned by a specific customer
CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_id 
    ON ewaste_items(owner_id);

-- Filter by lifecycle status (dashboard queues, active items)
CREATE INDEX IF NOT EXISTS idx_ewaste_items_current_status 
    ON ewaste_items(current_status);

-- Filter by hardware category
CREATE INDEX IF NOT EXISTS idx_ewaste_items_device_type 
    ON ewaste_items(device_type);

-- Partial index for items currently active (non-recycled, non-cancelled)
CREATE INDEX IF NOT EXISTS idx_ewaste_items_active_pipeline 
    ON ewaste_items(current_status) 
    WHERE current_status NOT IN ('recycled', 'cancelled');

-- ============================================================================
-- 2. PICKUP REQUESTS INDEXES
-- ============================================================================
-- Operational queries: collector queues & dispatch assignments
CREATE INDEX IF NOT EXISTS idx_pickup_requests_assigned_collector 
    ON pickup_requests(assigned_collector_id) 
    WHERE assigned_collector_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pickup_requests_collection_center 
    ON pickup_requests(collection_center_id) 
    WHERE collection_center_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pickup_requests_status 
    ON pickup_requests(status);

CREATE INDEX IF NOT EXISTS idx_pickup_requests_customer_id 
    ON pickup_requests(customer_id);

CREATE INDEX IF NOT EXISTS idx_pickup_requests_item_id 
    ON pickup_requests(ewaste_item_id);

-- Prevent multiple pending/active pickup requests for the same item simultaneously
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_active_pickup_per_item
    ON pickup_requests(ewaste_item_id)
    WHERE status IN ('requested', 'assigned', 'scheduled');

-- ============================================================================
-- 3. JOURNEY EVENTS INDEXES (Timeline & Blockchain Queries)
-- ============================================================================
-- Chronological event retrieval for public journey visualization
CREATE INDEX IF NOT EXISTS idx_journey_events_item_timeline 
    ON journey_events(ewaste_item_id, occurred_at ASC);

-- Queue for background blockchain worker polling
CREATE INDEX IF NOT EXISTS idx_journey_events_blockchain_status 
    ON journey_events(blockchain_status) 
    WHERE blockchain_status IN ('not_submitted', 'pending');

-- Cryptographic integrity lookup
CREATE INDEX IF NOT EXISTS idx_journey_events_data_hash 
    ON journey_events(data_hash);

CREATE INDEX IF NOT EXISTS idx_journey_events_tx_hash 
    ON journey_events(blockchain_transaction_hash) 
    WHERE blockchain_transaction_hash IS NOT NULL;

-- ============================================================================
-- 4. MATERIAL RECOVERIES INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_material_recoveries_item 
    ON material_recoveries(ewaste_item_id);

CREATE INDEX IF NOT EXISTS idx_material_recoveries_recycler 
    ON material_recoveries(recycler_id);

CREATE INDEX IF NOT EXISTS idx_material_recoveries_type 
    ON material_recoveries(material_type);

-- ============================================================================
-- 5. RECYCLING CERTIFICATES INDEXES
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_number 
    ON recycling_certificates(certificate_number);

CREATE INDEX IF NOT EXISTS idx_certificates_verification_hash 
    ON recycling_certificates(verification_hash);

CREATE INDEX IF NOT EXISTS idx_certificates_recycler 
    ON recycling_certificates(recycler_id);

-- ============================================================================
-- 6. BLOCKCHAIN TRANSACTIONS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_blockchain_tx_event 
    ON blockchain_transactions(journey_event_id);

CREATE INDEX IF NOT EXISTS idx_blockchain_tx_hash 
    ON blockchain_transactions(transaction_hash) 
    WHERE transaction_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_blockchain_tx_status 
    ON blockchain_transactions(transaction_status);

CREATE INDEX IF NOT EXISTS idx_blockchain_tx_network 
    ON blockchain_transactions(network_name, transaction_status);
