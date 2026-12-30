-- Migration: 009_consumer_centric_platform_and_complaints.sql
-- Description: Consumer-centric platform enhancements, complaints management system, 
--              category-specific technical specifications, and device ownership history.
-- Target: PostgreSQL 14+ / Supabase

-- 1. Ensure current_status check constraint supports 'pickup_accepted'
ALTER TABLE ewaste_items DROP CONSTRAINT IF EXISTS ewaste_items_current_status_check;
ALTER TABLE ewaste_items ADD CONSTRAINT ewaste_items_current_status_check
    CHECK (current_status IN (
        'registered',
        'pickup_requested',
        'pickup_accepted',
        'collected',
        'received_at_hub',
        'prepared_for_transport',
        'in_transit',
        'received_by_recycler',
        'inspected',
        'dismantled',
        'materials_recovered',
        'recycled',
        'refurbished',
        'repaired_for_reuse',
        'completed',
        'cancelled'
    ));

-- 2. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_code VARCHAR(64) UNIQUE NOT NULL,
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE SET NULL,
    category VARCHAR(64) NOT NULL CHECK (category IN (
        'device_not_collected',
        'device_not_received_by_recycler',
        'lifecycle_status_not_updated',
        'suspicious_custody_transfer',
        'recycling_completion_not_confirmed',
        'incorrect_recycling_record',
        'suspected_misuse_or_diversion',
        'blockchain_integrity_mismatch',
        'other'
    )),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN (
        'SUBMITTED',
        'UNDER_REVIEW',
        'EVIDENCE_REQUESTED',
        'AWAITING_RECYCLER_RESPONSE',
        'INVESTIGATION_IN_PROGRESS',
        'RESOLVED',
        'ESCALATED',
        'CLOSED'
    )),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL,
    recycler_response TEXT,
    recycler_responded_at TIMESTAMPTZ,
    investigator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    investigation_findings TEXT,
    resolution_notes TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_complaints
BEFORE UPDATE ON complaints
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

CREATE INDEX IF NOT EXISTS idx_complaints_customer_id ON complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_ewaste_item_id ON complaints(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_code ON complaints(complaint_code);

-- 3. Complaint Evidence Table
CREATE TABLE IF NOT EXISTS complaint_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    evidence_type VARCHAR(50) NOT NULL DEFAULT 'document' CHECK (evidence_type IN ('document', 'photograph', 'receipt', 'custody_slip', 'other')),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_complaint_evidence_complaint_id ON complaint_evidence(complaint_id);

-- 4. Dynamic Device Specifications Table
CREATE TABLE IF NOT EXISTS device_specifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE CASCADE,
    spec_type VARCHAR(50) NOT NULL CHECK (spec_type IN ('smartphone', 'laptop', 'tablet', 'small_electronics', 'other')),
    declared_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_customer_declared BOOLEAN NOT NULL DEFAULT true,
    is_verified BOOLEAN NOT NULL DEFAULT false,
    verified_specs JSONB DEFAULT NULL,
    verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_device_specifications
BEFORE UPDATE ON device_specifications
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

CREATE INDEX IF NOT EXISTS idx_device_specs_item_id ON device_specifications(ewaste_item_id);

-- 5. Device Ownership History Table
CREATE TABLE IF NOT EXISTS ownership_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE CASCADE,
    previous_owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    new_owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    transfer_reason VARCHAR(100) NOT NULL DEFAULT 'custody_relinquishment',
    transfer_authorized_by UUID REFERENCES users(id) ON DELETE SET NULL,
    transfer_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_chain_tx_hash VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ownership_history_item_id ON ownership_history(ewaste_item_id);

-- 6. Row Level Security Configuration
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_specifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ownership_history ENABLE ROW LEVEL SECURITY;

-- Complaints policies
CREATE POLICY complaints_customer_select ON complaints
    FOR SELECT USING (auth.uid() = customer_id);

CREATE POLICY complaints_customer_insert ON complaints
    FOR INSERT WITH CHECK (auth.uid() = customer_id);

CREATE POLICY complaints_authority_all ON complaints
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role IN ('authority', 'admin'))
    );

CREATE POLICY complaints_recycler_select ON complaints
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users u 
            WHERE u.id = auth.uid() 
            AND u.role = 'recycler' 
            AND (u.recycler_id = complaints.recycler_id OR complaints.recycler_id IS NULL)
        )
    );
