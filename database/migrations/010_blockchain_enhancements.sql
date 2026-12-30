-- Migration: 010_blockchain_enhancements.sql
-- Description: Enhances blockchain transaction tracking with item registration support,
--              block numbers, and canonical hash indexes.
-- Target: PostgreSQL 14+ / Supabase

-- 1. Add blockchain tracking columns to ewaste_items
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS blockchain_transaction_hash VARCHAR(128);
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS blockchain_block_number BIGINT;
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS blockchain_status VARCHAR(50) NOT NULL DEFAULT 'not_submitted';
ALTER TABLE ewaste_items ADD COLUMN IF NOT EXISTS blockchain_network VARCHAR(64);

-- 2. Add blockchain_block_number to journey_events
ALTER TABLE journey_events ADD COLUMN IF NOT EXISTS blockchain_block_number BIGINT;

-- 3. Enhance blockchain_transactions table
ALTER TABLE blockchain_transactions ALTER COLUMN journey_event_id DROP NOT NULL;
ALTER TABLE blockchain_transactions ADD COLUMN IF NOT EXISTS ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE CASCADE;
ALTER TABLE blockchain_transactions ADD COLUMN IF NOT EXISTS event_id_hash VARCHAR(66);
ALTER TABLE blockchain_transactions ADD COLUMN IF NOT EXISTS data_hash VARCHAR(66);
ALTER TABLE blockchain_transactions ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;

-- 4. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_ewaste_items_blockchain_status ON ewaste_items(blockchain_status);
CREATE INDEX IF NOT EXISTS idx_blockchain_tx_ewaste_item ON blockchain_transactions(ewaste_item_id);
