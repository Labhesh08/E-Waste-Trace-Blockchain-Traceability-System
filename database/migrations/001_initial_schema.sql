-- Migration: 001_initial_schema.sql
-- Description: Core tables, UUID extensions, and automatic timestamp trigger for E-Waste Journey Tracker
-- Target: PostgreSQL 14+ / Supabase

-- 1. Enable standard extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Generic function for updating timestamp
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Migration Tracking Table (Self-bootstrapping)
CREATE TABLE IF NOT EXISTS schema_migrations (
    id SERIAL PRIMARY KEY,
    version VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checksum VARCHAR(64) NOT NULL
);

-- ============================================================================
-- 1. USERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255), -- Nullable only if explicitly supporting third-party OAuth later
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
-- 2. COLLECTION CENTERS TABLE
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
-- 3. RECYCLERS TABLE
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

-- ============================================================================
-- 4. EWASTE ITEMS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS ewaste_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    waste_code VARCHAR(64) UNIQUE NOT NULL, -- Human-readable unique code e.g. EW-2025-LAP-0891
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Retain item record even if user profile is purged
    device_type VARCHAR(50) NOT NULL CHECK (device_type IN ('laptop', 'mobile_phone')),
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    serial_number VARCHAR(128), -- Optional, with privacy controls (not exposed publicly)
    approximate_weight_grams INTEGER CHECK (approximate_weight_grams IS NULL OR approximate_weight_grams > 0),
    condition TEXT NOT NULL,
    description TEXT,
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_ewaste_items
BEFORE UPDATE ON ewaste_items
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 5. PICKUP REQUESTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS pickup_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    collection_center_id UUID REFERENCES collection_centers(id) ON DELETE SET NULL, -- Nullable until assigned
    assigned_collector_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Nullable until assigned
    requested_pickup_date DATE,
    pickup_address TEXT NOT NULL,
    operational_details JSONB NOT NULL DEFAULT '{}'::jsonb, -- Phone, gate code, instructions (protected from public)
    status VARCHAR(50) NOT NULL DEFAULT 'requested' CHECK (
        status IN ('requested', 'assigned', 'scheduled', 'collected', 'cancelled', 'rejected')
    ),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_pickup_requests
BEFORE UPDATE ON pickup_requests
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- ============================================================================
-- 6. JOURNEY EVENTS TABLE (Append-Only Audit Trail)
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
    data_hash VARCHAR(64) NOT NULL, -- SHA-256 hash of event payload
    blockchain_transaction_hash VARCHAR(128),
    blockchain_network VARCHAR(64),
    blockchain_status VARCHAR(50) NOT NULL DEFAULT 'not_submitted' CHECK (
        blockchain_status IN ('not_submitted', 'pending', 'confirmed', 'failed')
    ),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Note: No updated_at trigger on journey_events because events are strictly immutable/append-only.

-- ============================================================================
-- 7. MATERIAL RECOVERIES TABLE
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
-- 8. RECYCLING CERTIFICATES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS recycling_certificates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
    recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
    certificate_number VARCHAR(100) UNIQUE NOT NULL,
    completion_date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_processed_weight_grams INTEGER CHECK (total_processed_weight_grams IS NULL OR total_processed_weight_grams > 0),
    certificate_file_reference TEXT,
    verification_hash VARCHAR(64) NOT NULL, -- SHA-256
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_certificate_ewaste_item UNIQUE (ewaste_item_id) -- Prevent duplicate certificates for the same item
);

-- ============================================================================
-- 9. BLOCKCHAIN TRANSACTIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS blockchain_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_event_id UUID NOT NULL REFERENCES journey_events(id) ON DELETE RESTRICT,
    network_name VARCHAR(50) NOT NULL,
    chain_id BIGINT,
    contract_address VARCHAR(66) NOT NULL,
    transaction_hash VARCHAR(128),
    transaction_status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (
        transaction_status IN ('pending', 'submitted', 'confirmed', 'failed')
    ),
    block_number BIGINT,
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_blockchain_tx_event_network UNIQUE (journey_event_id, network_name)
);

CREATE TRIGGER set_timestamp_blockchain_transactions
BEFORE UPDATE ON blockchain_transactions
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();
