-- Migration: 008_device_registry_and_investigations.sql
-- Description: Device identity registry (expanded categories, IMEI 1/2, asset tag), chain-of-custody transfer tracking,
--              rule-based suspicious activity alerts, investigation cases, external observations, and immutable investigator audit logs.
-- Target: PostgreSQL 14+ / Supabase

-- 1. Expand device_type check constraint on ewaste_items
ALTER TABLE ewaste_items DROP CONSTRAINT IF EXISTS ewaste_items_device_type_check;
ALTER TABLE ewaste_items ADD CONSTRAINT ewaste_items_device_type_check 
    CHECK (device_type IN ('laptop', 'mobile_phone', 'tablet', 'server', 'networking_equipment', 'other'));

-- 2. Add device identity registry and custody columns to ewaste_items
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS imei_1 VARCHAR(32);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS imei_2 VARCHAR(32);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS asset_identifier VARCHAR(128);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS tamper_seal_id VARCHAR(128);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS submitting_organization VARCHAR(255);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS custody_organization VARCHAR(255);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS is_imei_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS conflict_flag BOOLEAN NOT NULL DEFAULT false;

-- 3. Expand current_status check constraint on ewaste_items
ALTER TABLE ewaste_items DROP CONSTRAINT IF EXISTS ewaste_items_current_status_check;
ALTER TABLE ewaste_items ADD CONSTRAINT ewaste_items_current_status_check
    CHECK (current_status IN (
        'registered',
        'pickup_requested',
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

-- 4. Add custody handoff tracking columns to journey_events
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS previous_custodian_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS receiving_custodian_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS authorized_operator_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS organization_name VARCHAR(255);
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS transfer_confirmed_at TIMESTAMPTZ;
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS confirmation_notes TEXT;
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS tamper_seal_intact BOOLEAN;

-- 5. Expand users role check constraint to include 'authority'
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('customer', 'collector', 'transporter', 'recycler', 'admin', 'authority'));

-- 6. Suspicious Activity Alerts Table
CREATE TABLE IF NOT EXISTS suspicious_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_code VARCHAR(50) UNIQUE NOT NULL,
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE SET NULL,
    rule_code VARCHAR(64) NOT NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    trigger_event_id UUID REFERENCES journey_events(id) ON DELETE SET NULL,
    evidence_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    evidence_quality VARCHAR(50) NOT NULL DEFAULT 'high',
    source_system VARCHAR(100) NOT NULL DEFAULT 'rules_engine',
    status VARCHAR(50) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'under_review', 'escalated', 'resolved', 'false_positive')),
    assigned_investigator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    resolution_notes TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_suspicious_alerts
BEFORE UPDATE ON suspicious_alerts
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

ALTER TABLE suspicious_alerts ENABLE ROW LEVEL SECURITY;

-- 7. Investigation Cases Table
CREATE TABLE IF NOT EXISTS investigation_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number VARCHAR(64) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_investigation', 'escalated', 'closed_resolved', 'closed_dismissed')),
    severity VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    primary_ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE SET NULL,
    lead_investigator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    case_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER set_timestamp_investigation_cases
BEFORE UPDATE ON investigation_cases
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();

ALTER TABLE investigation_cases ENABLE ROW LEVEL SECURITY;

-- 8. Device Observations Feed Table (Lawful or Simulated external feeds)
CREATE TABLE IF NOT EXISTS device_observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE SET NULL,
    imei VARCHAR(32),
    serial_number VARCHAR(128),
    observation_source VARCHAR(100) NOT NULL,
    is_simulated BOOLEAN NOT NULL DEFAULT true,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    location_recorded VARCHAR(255),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE device_observations ENABLE ROW LEVEL SECURITY;

-- 9. Immutable Investigator Audit Logs Table
CREATE TABLE IF NOT EXISTS investigator_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    investigator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id UUID NOT NULL,
    unmasked_identifier_viewed VARCHAR(128),
    justification_reason TEXT,
    ip_address VARCHAR(64),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE investigator_audit_logs ENABLE ROW LEVEL SECURITY;

-- 10. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_ewaste_items_imei1 ON ewaste_items(imei_1) WHERE imei_1 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ewaste_items_imei2 ON ewaste_items(imei_2) WHERE imei_2 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ewaste_items_asset_id ON ewaste_items(asset_identifier) WHERE asset_identifier IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_alerts_status ON suspicious_alerts(status);
CREATE INDEX IF NOT EXISTS idx_suspicious_alerts_severity ON suspicious_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_suspicious_alerts_item ON suspicious_alerts(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_investigation_cases_status ON investigation_cases(status);
CREATE INDEX IF NOT EXISTS idx_investigator_audit_investigator ON investigator_audit_logs(investigator_id);
CREATE INDEX IF NOT EXISTS idx_device_observations_imei ON device_observations(imei);
