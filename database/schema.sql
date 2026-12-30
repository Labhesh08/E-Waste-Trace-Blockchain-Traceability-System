-- Consolidated Database Schema for E-Waste Journey Tracker
-- Engine: PostgreSQL 14+ / Supabase
-- Can be run in Supabase SQL Editor as a single script or via migrations (database/migrations/)

-- ============================================================================
-- 0. EXTENSIONS & UTILITIES
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Migration tracking
CREATE TABLE IF NOT EXISTS schema_migrations (
    id SERIAL PRIMARY KEY,
    version VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checksum VARCHAR(64) NOT NULL
);

-- ============================================================================
-- 1. USERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    role VARCHAR(50) NOT NULL CHECK (role IN ('customer', 'collector', 'transporter', 'recycler', 'admin')),
    phone VARCHAR(32),
    city VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_email_normalized CHECK (email = LOWER(email))
);

CREATE TRIGGER set_timestamp_users
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 2. COLLECTION CENTERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS collection_centers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    contact_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_collection_centers
BEFORE UPDATE ON collection_centers
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 3. RECYCLERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS recyclers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_name VARCHAR(255) NOT NULL,
    registration_or_license_reference VARCHAR(100) UNIQUE NOT NULL,
    address TEXT NOT NULL,
    contact_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    verification_status VARCHAR(50) NOT NULL DEFAULT 'pending' 
        CHECK (verification_status IN ('pending', 'verified', 'suspended', 'revoked')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_recyclers
BEFORE UPDATE ON recyclers
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

ALTER TABLE users ADD COLUMN IF NOT EXISTS recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL;

-- ============================================================================
-- 4. E-WASTE ITEMS
-- ============================================================================
CREATE TABLE IF NOT EXISTS ewaste_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    waste_code VARCHAR(64) UNIQUE NOT NULL,
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL,
    device_type VARCHAR(50) NOT NULL CHECK (device_type IN ('laptop', 'mobile_phone')),
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100),
    serial_number VARCHAR(128),
    approximate_weight_grams INTEGER CHECK (approximate_weight_grams IS NULL OR approximate_weight_grams > 0),
    condition TEXT NOT NULL,
    description TEXT,
    public_tracking_token VARCHAR(64) UNIQUE,
    tracking_token_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    tracking_token_created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    current_status VARCHAR(50) NOT NULL DEFAULT 'registered' CHECK (
        current_status IN (
            'registered',
            'pickup_requested',
            'collected',
            'in_transit',
            'received_by_recycler',
            'inspected',
            'dismantled',
            'materials_recovered',
            'recycled',
            'cancelled'
        )
    ),
    blockchain_transaction_hash VARCHAR(128),
    blockchain_block_number BIGINT,
    blockchain_status VARCHAR(50) NOT NULL DEFAULT 'not_submitted',
    blockchain_network VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_ewaste_items
BEFORE UPDATE ON ewaste_items
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 5. PICKUP REQUESTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS pickup_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    collection_center_id UUID REFERENCES collection_centers(id) ON DELETE SET NULL,
    assigned_collector_id UUID REFERENCES users(id) ON DELETE SET NULL,
    requested_pickup_date DATE,
    pickup_address TEXT NOT NULL,
    operational_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(50) NOT NULL DEFAULT 'requested' CHECK (
        status IN ('requested', 'assigned', 'scheduled', 'collected', 'received_at_hub', 'cancelled', 'rejected')
    ),
    reassignment_reason TEXT,
    collected_at TIMESTAMPTZ,
    received_at_hub_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_pickup_requests
BEFORE UPDATE ON pickup_requests
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 6. JOURNEY EVENTS (Immutable Append-Only Audit Trail)
-- ============================================================================
CREATE TABLE IF NOT EXISTS journey_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    event_type VARCHAR(100) NOT NULL,
    previous_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    collection_center_id UUID REFERENCES collection_centers(id) ON DELETE SET NULL,
    recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL,
    location_description TEXT,
    event_description TEXT NOT NULL,
    evidence_reference VARCHAR(255),
    data_hash VARCHAR(64) NOT NULL,
    blockchain_transaction_hash VARCHAR(128),
    blockchain_block_number BIGINT,
    blockchain_network VARCHAR(64),
    blockchain_status VARCHAR(50) NOT NULL DEFAULT 'not_submitted' CHECK (
        blockchain_status IN ('not_submitted', 'pending', 'confirmed', 'failed')
    ),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 7. MATERIAL RECOVERIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS material_recoveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
    material_type VARCHAR(100) NOT NULL,
    quantity_grams INTEGER NOT NULL CHECK (quantity_grams > 0),
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_material_recoveries
BEFORE UPDATE ON material_recoveries
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 8. RECYCLING CERTIFICATES
-- ============================================================================
CREATE TABLE IF NOT EXISTS recycling_certificates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
    certificate_number VARCHAR(100) UNIQUE NOT NULL,
    completion_date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_processed_weight_grams INTEGER CHECK (total_processed_weight_grams IS NULL OR total_processed_weight_grams > 0),
    certificate_file_reference TEXT,
    verification_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_certificate_ewaste_item UNIQUE (ewaste_item_id)
);

-- ============================================================================
-- 8b. RECYCLING INSPECTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS recycling_inspections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
    inspector_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    inspection_result VARCHAR(50) NOT NULL CHECK (inspection_result IN ('accepted', 'rejected', 'requires_review')),
    device_condition TEXT NOT NULL,
    device_category VARCHAR(50) NOT NULL CHECK (device_category IN ('laptop', 'mobile_phone')),
    measured_weight_grams INTEGER CHECK (measured_weight_grams IS NULL OR measured_weight_grams > 0),
    reusable_components JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT,
    evidence_reference VARCHAR(255),
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 8c. DISMANTLING RECORDS
-- ============================================================================
CREATE TABLE IF NOT EXISTS dismantling_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
    dismantled_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    components_separated JSONB NOT NULL DEFAULT '[]'::jsonb,
    hazardous_materials_safeguarded BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    dismantled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 9. BLOCKCHAIN TRANSACTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS blockchain_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_event_id UUID REFERENCES journey_events(id) ON DELETE RESTRICT,
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE CASCADE,
    network_name VARCHAR(50) NOT NULL,
    chain_id BIGINT,
    contract_address VARCHAR(66) NOT NULL,
    transaction_hash VARCHAR(128),
    event_id_hash VARCHAR(66),
    data_hash VARCHAR(66),
    transaction_status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (
        transaction_status IN ('pending', 'submitted', 'confirmed', 'failed')
    ),
    block_number BIGINT,
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    last_error TEXT,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_blockchain_transactions
BEFORE UPDATE ON blockchain_transactions
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 10. SHIPMENTS (Inter-Facility & Recycler Logistics Movement)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shipments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_reference VARCHAR(64) UNIQUE NOT NULL,
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    origin_collection_center_id UUID NOT NULL REFERENCES collection_centers(id) ON DELETE RESTRICT,
    destination_recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL,
    destination_collection_center_id UUID REFERENCES collection_centers(id) ON DELETE SET NULL,
    assigned_transporter_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    vehicle_number VARCHAR(50),
    status VARCHAR(50) NOT NULL DEFAULT 'prepared' CHECK (
        status IN ('prepared', 'dispatched', 'in_transit', 'delivered', 'received', 'cancelled')
    ),
    dispatched_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    received_by UUID REFERENCES users(id) ON DELETE SET NULL,
    handoff_notes TEXT,
    operational_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_destination_set CHECK (
        (destination_recycler_id IS NOT NULL AND destination_collection_center_id IS NULL) OR
        (destination_recycler_id IS NULL AND destination_collection_center_id IS NOT NULL)
    )
);

CREATE TRIGGER set_timestamp_shipments
BEFORE UPDATE ON shipments
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 11. INDEXES
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_ewaste_items_waste_code ON ewaste_items(waste_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ewaste_items_public_tracking_token ON ewaste_items(public_tracking_token) WHERE public_tracking_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ewaste_items_token_revocation ON ewaste_items(public_tracking_token, tracking_token_revoked);
CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_id ON ewaste_items(owner_id);
CREATE INDEX IF NOT EXISTS idx_ewaste_items_current_status ON ewaste_items(current_status);
CREATE INDEX IF NOT EXISTS idx_ewaste_items_device_type ON ewaste_items(device_type);

CREATE INDEX IF NOT EXISTS idx_pickup_requests_assigned_collector ON pickup_requests(assigned_collector_id) WHERE assigned_collector_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pickup_requests_collection_center ON pickup_requests(collection_center_id) WHERE collection_center_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pickup_requests_status ON pickup_requests(status);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_customer_id ON pickup_requests(customer_id);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_item_id ON pickup_requests(ewaste_item_id);

CREATE INDEX IF NOT EXISTS idx_journey_events_item_timeline ON journey_events(ewaste_item_id, occurred_at ASC);
CREATE INDEX IF NOT EXISTS idx_journey_events_blockchain_status ON journey_events(blockchain_status) WHERE blockchain_status IN ('not_submitted', 'pending');
CREATE INDEX IF NOT EXISTS idx_journey_events_data_hash ON journey_events(data_hash);

CREATE INDEX IF NOT EXISTS idx_material_recoveries_item ON material_recoveries(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_material_recoveries_recycler ON material_recoveries(recycler_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_number ON recycling_certificates(certificate_number);
CREATE INDEX IF NOT EXISTS idx_certificates_verification_hash ON recycling_certificates(verification_hash);

CREATE INDEX IF NOT EXISTS idx_blockchain_tx_event ON blockchain_transactions(journey_event_id);
CREATE INDEX IF NOT EXISTS idx_blockchain_tx_hash ON blockchain_transactions(transaction_hash) WHERE transaction_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_created ON ewaste_items(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_cust_created ON pickup_requests(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_status ON ewaste_items(owner_id, current_status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_active_shipment_per_item
    ON shipments(ewaste_item_id)
    WHERE status IN ('prepared', 'dispatched', 'in_transit');
CREATE INDEX IF NOT EXISTS idx_shipments_transporter ON shipments(assigned_transporter_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_origin ON shipments(origin_collection_center_id);
CREATE INDEX IF NOT EXISTS idx_shipments_dest_recycler ON shipments(destination_recycler_id);
CREATE INDEX IF NOT EXISTS idx_shipments_created ON shipments(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_users_recycler_id ON users(recycler_id) WHERE recycler_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ewaste_items_recycler_id ON ewaste_items(recycler_id) WHERE recycler_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_recycling_inspections_item ON recycling_inspections(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_recycling_inspections_recycler ON recycling_inspections(recycler_id);
CREATE INDEX IF NOT EXISTS idx_dismantling_records_item ON dismantling_records(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_dismantling_records_recycler ON dismantling_records(recycler_id);
