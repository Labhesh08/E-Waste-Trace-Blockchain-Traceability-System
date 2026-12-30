-- Migration: 006_recycler_workflow.sql
-- Description: Recycler staff organization linkage, inspections history, dismantling tracking, and custody constraints
-- Target: PostgreSQL 14+ / Supabase

-- 1. Link users to their authorized recycler organization
ALTER TABLE users ADD COLUMN IF NOT EXISTS recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL;

-- 2. Link e-waste items to the active recycler organization in custody
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS recycler_id UUID REFERENCES recyclers(id) ON DELETE SET NULL;

-- 3. Create recycling_inspections table for formal QA intake assessment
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

-- Trigger for auto-updating updated_at if needed
ALTER TABLE recycling_inspections ENABLE ROW LEVEL SECURITY;

-- 4. Create dismantling_records table for component disassembly and hazardous safety isolation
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

ALTER TABLE dismantling_records ENABLE ROW LEVEL SECURITY;

-- 5. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_users_recycler_id ON users(recycler_id) WHERE recycler_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ewaste_items_recycler_id ON ewaste_items(recycler_id) WHERE recycler_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_recycling_inspections_item ON recycling_inspections(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_recycling_inspections_recycler ON recycling_inspections(recycler_id);
CREATE INDEX IF NOT EXISTS idx_dismantling_records_item ON dismantling_records(ewaste_item_id);
CREATE INDEX IF NOT EXISTS idx_dismantling_records_recycler ON dismantling_records(recycler_id);
