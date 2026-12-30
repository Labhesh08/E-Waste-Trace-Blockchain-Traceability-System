-- Migration: 011_blockchain_outbox.sql
-- Description: Durable PostgreSQL-backed blockchain anchoring outbox queue with
--              safe job claiming, retry backoff, lease recovery, and idempotency.
-- Target: PostgreSQL 14+

CREATE TABLE IF NOT EXISTS blockchain_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_type VARCHAR(32) NOT NULL CHECK (job_type IN ('register_item', 'anchor_event')),
    ewaste_item_id UUID REFERENCES ewaste_items(id) ON DELETE CASCADE,
    journey_event_id UUID REFERENCES journey_events(id) ON DELETE CASCADE,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'confirmed', 'failed', 'dead_letter')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_at TIMESTAMPTZ,
    locked_by VARCHAR(128),
    last_error TEXT,
    transaction_hash VARCHAR(128),
    block_number BIGINT,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_outbox_target CHECK (
        (job_type = 'register_item' AND ewaste_item_id IS NOT NULL) OR
        (job_type = 'anchor_event' AND journey_event_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_blockchain_outbox_claimable
    ON blockchain_outbox (status, next_attempt_at)
    WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_blockchain_outbox_item
    ON blockchain_outbox (ewaste_item_id);

CREATE INDEX IF NOT EXISTS idx_blockchain_outbox_event
    ON blockchain_outbox (journey_event_id);

-- Also ensure blockchain_transactions has unique constraint support for idempotent upserts
CREATE INDEX IF NOT EXISTS idx_blockchain_tx_event_network
    ON blockchain_transactions (journey_event_id, network_name)
    WHERE journey_event_id IS NOT NULL;
