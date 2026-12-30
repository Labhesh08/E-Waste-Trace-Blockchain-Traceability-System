-- Migration: 005_collection_and_transport.sql
-- Description: Expand pickup_requests status for hub receipt, add operational timestamp columns, and create shipments table
-- Target: PostgreSQL 14+ / Supabase

-- 1. Expand pickup_requests status check constraint to include received_at_hub
ALTER TABLE pickup_requests DROP CONSTRAINT IF EXISTS pickup_requests_status_check;
ALTER TABLE pickup_requests ADD CONSTRAINT pickup_requests_status_check 
    CHECK (status IN ('requested', 'assigned', 'scheduled', 'collected', 'received_at_hub', 'cancelled', 'rejected'));

-- 2. Add operational timestamps and reassignment tracking to pickup_requests
ALTER TABLE pickup_requests ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ;
ALTER TABLE pickup_requests ADD COLUMN IF NOT EXISTS received_at_hub_at TIMESTAMPTZ;
ALTER TABLE pickup_requests ADD COLUMN IF NOT EXISTS reassignment_reason TEXT;

-- 3. Create shipments table for inter-facility and recycler custody movement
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

-- Trigger for auto-updating updated_at timestamp on shipments
CREATE TRIGGER set_timestamp_shipments
BEFORE UPDATE ON shipments
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

-- Enable Row Level Security on shipments table
ALTER TABLE shipments ENABLE ROW LEVEL SECURITY;

-- 4. Shipment performance indexes & duplicate active prevention
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_active_shipment_per_item
    ON shipments(ewaste_item_id)
    WHERE status IN ('prepared', 'dispatched', 'in_transit');

CREATE INDEX IF NOT EXISTS idx_shipments_transporter ON shipments(assigned_transporter_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_origin ON shipments(origin_collection_center_id);
CREATE INDEX IF NOT EXISTS idx_shipments_dest_recycler ON shipments(destination_recycler_id);
CREATE INDEX IF NOT EXISTS idx_shipments_created ON shipments(created_at DESC);
