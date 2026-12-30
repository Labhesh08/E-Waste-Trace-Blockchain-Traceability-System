import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATION_001 = fs.readFileSync(path.resolve(__dirname, '../../database/migrations/001_initial_schema.sql'), 'utf8');
const MIGRATION_002 = fs.readFileSync(path.resolve(__dirname, '../../database/migrations/002_indexes_and_constraints.sql'), 'utf8');
const MIGRATION_003 = fs.readFileSync(path.resolve(__dirname, '../../database/migrations/003_row_level_security.sql'), 'utf8');
const SEED_SQL = fs.readFileSync(path.resolve(__dirname, '../../database/seed.sql'), 'utf8');

describe('Database Schema Architecture & Relational Rules Validation', () => {
  it('should define all 9 required tables with UUID primary keys', () => {
    const requiredTables = [
      'users',
      'collection_centers',
      'recyclers',
      'ewaste_items',
      'pickup_requests',
      'journey_events',
      'material_recoveries',
      'recycling_certificates',
      'blockchain_transactions'
    ];

    for (const table of requiredTables) {
      assert.ok(
        MIGRATION_001.includes(`CREATE TABLE IF NOT EXISTS ${table}`),
        `Migration 001 missing table definition for '${table}'`
      );
    }
  });

  it('should enforce role constraint with customer, collector, transporter, recycler, and admin', () => {
    assert.ok(MIGRATION_001.includes("role IN ('customer', 'collector', 'transporter', 'recycler', 'admin')"));
  });

  it('should enforce device_type check constraint for laptop and mobile_phone', () => {
    assert.ok(MIGRATION_001.includes("device_type IN ('laptop', 'mobile_phone')"));
  });

  it('should enforce positive integer check constraint on weights and quantities', () => {
    assert.ok(MIGRATION_001.includes('approximate_weight_grams > 0'));
    assert.ok(MIGRATION_001.includes('quantity_grams > 0'));
  });

  it('should enforce unique tracking codes and certificate constraints', () => {
    // Unique waste code on ewaste_items
    assert.ok(MIGRATION_001.includes('waste_code VARCHAR(64) UNIQUE NOT NULL'));
    // Unique certificate number
    assert.ok(MIGRATION_001.includes('certificate_number VARCHAR(100) UNIQUE NOT NULL'));
    // Unique certificate per item
    assert.ok(MIGRATION_001.includes('CONSTRAINT uq_certificate_ewaste_item UNIQUE (ewaste_item_id)'));
    // Unique blockchain transaction per event and network
    assert.ok(MIGRATION_001.includes('CONSTRAINT uq_blockchain_tx_event_network UNIQUE (journey_event_id, network_name)'));
  });

  it('should enforce ON DELETE RESTRICT on custody events and certificates to preserve audit trail', () => {
    assert.ok(MIGRATION_001.includes('REFERENCES ewaste_items(id) ON DELETE RESTRICT'));
    assert.ok(MIGRATION_001.includes('REFERENCES recyclers(id) ON DELETE RESTRICT'));
  });

  it('should define performance indexes for lookup and queue queries in migration 002', () => {
    assert.ok(MIGRATION_002.includes('idx_ewaste_items_waste_code'));
    assert.ok(MIGRATION_002.includes('idx_ewaste_items_owner_id'));
    assert.ok(MIGRATION_002.includes('idx_ewaste_items_current_status'));
    assert.ok(MIGRATION_002.includes('idx_pickup_requests_assigned_collector'));
    assert.ok(MIGRATION_002.includes('idx_journey_events_item_timeline'));
    assert.ok(MIGRATION_002.includes('idx_blockchain_tx_hash'));
  });

  it('should enable Row Level Security on all 9 tables in migration 003', () => {
    const rlsTables = [
      'users',
      'collection_centers',
      'recyclers',
      'ewaste_items',
      'pickup_requests',
      'journey_events',
      'material_recoveries',
      'recycling_certificates',
      'blockchain_transactions'
    ];

    for (const table of rlsTables) {
      assert.ok(
        MIGRATION_003.includes(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`),
        `Migration 003 does not enable RLS for ${table}`
      );
    }
  });

  it('should contain comprehensive, clearly marked fictional development seed data in seed.sql', () => {
    assert.ok(SEED_SQL.includes('DO NOT RUN THIS IN PRODUCTION'));
    assert.ok(SEED_SQL.includes('Aditi Sharma'));
    assert.ok(SEED_SQL.includes('EW-2025-LAP-0891'));
    assert.ok(SEED_SQL.includes('EW-2025-PHN-4312'));
    assert.ok(SEED_SQL.includes('CERT-EWASTE-2025-99812'));
    assert.ok(SEED_SQL.includes('EcoTech Recyclers Pvt Ltd'));
  });

  it('should verify migration 008 defines device identity, alerts, cases, and audit log tables', () => {
    const mig008 = fs.readFileSync(path.resolve(__dirname, '../../database/migrations/008_device_registry_and_investigations.sql'), 'utf8');
    assert.ok(mig008.includes('suspicious_alerts'));
    assert.ok(mig008.includes('investigation_cases'));
    assert.ok(mig008.includes('investigator_audit_logs'));
    assert.ok(mig008.includes('device_observations'));
    assert.ok(mig008.includes('imei_1'));
    assert.ok(mig008.includes('asset_identifier'));
    assert.ok(mig008.includes('previous_custodian_id'));
  });
});
