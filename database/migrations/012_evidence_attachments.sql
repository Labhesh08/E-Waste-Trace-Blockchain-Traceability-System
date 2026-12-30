-- Migration: 012_evidence_attachments.sql
-- Description: Protected off-chain evidence metadata table with SHA-256 integrity
--              hashes, uploader provenance, and strict scope linkage.
-- Target: PostgreSQL 14+

CREATE TABLE IF NOT EXISTS evidence_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE CASCADE,
    journey_event_id UUID REFERENCES journey_events(id) ON DELETE SET NULL,
    complaint_id UUID REFERENCES complaints(id) ON DELETE SET NULL,
    scope VARCHAR(32) NOT NULL DEFAULT 'event'
        CHECK (scope IN ('device', 'pickup', 'event', 'transport', 'inspection', 'certificate', 'complaint')),
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL
        CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    sha256_hash CHAR(64) NOT NULL,
    storage_key VARCHAR(255) NOT NULL UNIQUE,
    visibility VARCHAR(24) NOT NULL DEFAULT 'restricted'
        CHECK (visibility IN ('restricted', 'organization', 'authority_only')),
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_evidence_linkage CHECK (
        ewaste_item_id IS NOT NULL OR journey_event_id IS NOT NULL OR complaint_id IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_evidence_item ON evidence_attachments(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_evidence_event ON evidence_attachments(journey_event_id);
CREATE INDEX IF NOT EXISTS idx_evidence_complaint ON evidence_attachments(complaint_id);
CREATE INDEX IF NOT EXISTS idx_evidence_uploader ON evidence_attachments(uploaded_by);
