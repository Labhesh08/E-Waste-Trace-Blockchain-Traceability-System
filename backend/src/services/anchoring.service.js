import db from '../db/index.js';
import { blockchainService } from './blockchain.service.js';
import { computeCanonicalEventHash, hashIdentifier, toBytes32 } from './hashing.service.js';

// Isolated simulated dataset strictly for explicit DEMO_MODE=true
export const mockBlockchainTransactions = [
  {
    id: 'demo-tx-001',
    journey_event_id: 'e1111111-1111-1111-1111-111111111111',
    transaction_status: 'confirmed',
    transaction_hash: '0x3a4b5c6d7e8f90123456789abcdef0123456789abcdef0123456789abcdef012',
    block_number: 1,
    network_name: 'localhost',
    chain_id: 31337,
    contract_address: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    waste_code: 'EW-2025-LAP-0891',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    event_type: 'ITEM_REGISTRATION',
    new_status: 'registered',
    data_hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    is_demo: true,
    created_at: '2025-05-10T04:46:12.000Z',
  },
];

// Active runtime store for live transactions executed when PostgreSQL is not configured
export const runtimeBlockchainTransactions = [];

/**
 * Anchors an electronic waste item registration directly onto the blockchain smart contract.
 * Calls registerItem(itemIdHash) on EWasteTracker.sol.
 * 
 * @param {object|string} itemOrId Item object or UUID / waste_code
 * @returns {Promise<{ success: boolean, status: string, alreadyRegistered: boolean, transactionHash: string|null, blockNumber: number|null, itemIdHash: string, error: string|null }>}
 */
export async function anchorItemRegistration(itemOrId) {
  if (!itemOrId) {
    throw new Error('Valid e-waste item object or identifier is required for registration anchoring');
  }

  let item = itemOrId;
  if (typeof itemOrId === 'string') {
    if (db.isConfigured()) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemOrId);
      const q = isUuid
        ? 'SELECT * FROM ewaste_items WHERE id = $1'
        : 'SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)';
      const res = await db.query(q, [itemOrId]);
      item = res.rows[0];
    } else {
      // In-memory fallback lookup
      const { mockItems } = await import('../routes/ewaste.routes.js');
      item = (mockItems || []).find((i) => i.id === itemOrId || i.waste_code === itemOrId);
    }
  }

  if (!item || !item.id) {
    throw new Error('E-waste item could not be resolved for on-chain registration');
  }

  const itemId = item.id;
  const itemIdHash = hashIdentifier(itemId);

  const nodeStatus = await blockchainService.getStatus();
  const networkName = nodeStatus.networkName || null;
  const chainId = nodeStatus.chainId ?? null;
  const contractAddress = nodeStatus.contractAddress || null;

  if (!nodeStatus.isAvailable || !networkName || !chainId || !contractAddress) {
    if (db.isConfigured()) {
      await db.query(
        `UPDATE ewaste_items
         SET blockchain_status = 'failed'
         WHERE id = $1`,
        [itemId]
      ).catch(() => {});
    } else {
      item.blockchain_status = 'failed';
    }

    return {
      success: false,
      status: 'failed',
      alreadyRegistered: false,
      transactionHash: null,
      blockNumber: null,
      itemIdHash,
      error: 'No blockchain proof was submitted. Check the configured network and contract, then retry.',
    };
  }

  try {
    const regResult = await blockchainService.registerItem(itemId);

    if (db.isConfigured()) {
      // Update ewaste_items table
      await db.query(
        `UPDATE ewaste_items
         SET blockchain_status = 'confirmed',
             blockchain_transaction_hash = COALESCE($1, blockchain_transaction_hash),
             blockchain_block_number = COALESCE($2, blockchain_block_number),
             blockchain_network = $3,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4`,
        [regResult.transactionHash, regResult.blockNumber, networkName, itemId]
      ).catch(() => {});

      // Record in blockchain_transactions
      if (regResult.transactionHash) {
        await db.query(
          `INSERT INTO blockchain_transactions (
             ewaste_item_id, network_name, chain_id, contract_address,
             transaction_hash, transaction_status, block_number, data_hash, retry_count
           ) VALUES ($1, $2, $3, $4, $5, 'confirmed', $6, $7, 0)
           ON CONFLICT DO NOTHING`,
          [
            itemId,
            networkName,
            chainId,
            contractAddress,
            regResult.transactionHash,
            regResult.blockNumber,
            itemIdHash,
          ]
        ).catch(() => {});
      }
    } else {
      item.blockchain_status = 'confirmed';
      if (regResult.transactionHash) {
        item.blockchain_transaction_hash = regResult.transactionHash;
        item.blockchain_block_number = regResult.blockNumber;
        item.blockchain_network = networkName;

        const txRecord = {
          id: `tx-item-${itemId}-${Date.now()}`,
          ewaste_item_id: itemId,
          journey_event_id: null,
          network_name: networkName,
          chain_id: chainId,
          contract_address: contractAddress,
          transaction_status: 'confirmed',
          transaction_hash: regResult.transactionHash,
          block_number: regResult.blockNumber,
          waste_code: item.waste_code,
          brand: item.brand,
          model: item.model,
          event_type: 'ITEM_REGISTRATION',
          new_status: item.current_status || 'registered',
          data_hash: itemIdHash,
          created_at: new Date().toISOString(),
          is_demo: false,
        };

        const existingIndex = runtimeBlockchainTransactions.findIndex(
          (t) => t.ewaste_item_id === itemId && t.event_type === 'ITEM_REGISTRATION'
        );
        if (existingIndex >= 0) {
          runtimeBlockchainTransactions[existingIndex] = txRecord;
        } else {
          runtimeBlockchainTransactions.unshift(txRecord);
        }
      }
    }

    return {
      success: true,
      status: 'confirmed',
      alreadyRegistered: regResult.alreadyRegistered || false,
      transactionHash: regResult.transactionHash,
      blockNumber: regResult.blockNumber,
      itemIdHash,
      error: null,
    };
  } catch (err) {
    console.warn(`[AnchoringService] Failed to anchor item registration ${itemId}:`, err.message);

    if (db.isConfigured()) {
      await db.query(
        `UPDATE ewaste_items
         SET blockchain_status = 'failed'
         WHERE id = $1`,
        [itemId]
      ).catch(() => {});
    } else {
      item.blockchain_status = 'failed';
    }

    return {
      success: false,
      status: 'failed',
      alreadyRegistered: false,
      transactionHash: null,
      blockNumber: null,
      itemIdHash,
      error: err.message,
    };
  }
}

/**
 * Anchors a journey event's cryptographic proof to the blockchain smart contract.
 * Calls recordJourneyProof(eventIdHash, itemIdHash, dataHash, eventType) on EWasteTracker.sol.
 * 
 * @param {object|string} eventOrId Journey event object or UUID
 * @returns {Promise<{ success: boolean, status: string, alreadyAnchored: boolean, transactionHash: string|null, blockNumber: number|null, eventIdHash: string, dataHash: string, error: string|null }>}
 */
export async function anchorJourneyEvent(eventOrId) {
  if (!eventOrId) {
    throw new Error('Valid journey event object or id is required for anchoring');
  }

  let event = eventOrId;
  if (typeof eventOrId === 'string') {
    if (db.isConfigured()) {
      const res = await db.query('SELECT * FROM journey_events WHERE id = $1', [eventOrId]);
      event = res.rows[0];
    } else {
      const { mockJourneyEvents } = await import('../routes/ewaste.routes.js');
      event = (mockJourneyEvents || []).find((e) => e.id === eventOrId) || { id: eventOrId };
    }
  }

  if (!event || !event.id) {
    throw new Error('Journey event record could not be resolved for anchoring');
  }

  const eventId = event.id;
  const itemId = event.ewaste_item_id || event.ewasteItemId;
  const eventType = event.event_type || event.eventType || 'CUSTODY_TRANSFER';
  const previousStatus = event.previous_status || event.previousStatus || null;
  const newStatus = event.new_status || event.newStatus || 'updated';
  const occurredAt = event.occurred_at || event.occurredAt || new Date().toISOString();

  // 1. Calculate canonical data hash using standardized canonicalization
  const canonical = computeCanonicalEventHash({
    eventId,
    ewasteItemId: itemId,
    eventType,
    previousStatus,
    newStatus,
    occurredAt,
    locationDescription: event.location_description || event.locationDescription || null,
    evidenceReference: event.evidence_reference || event.evidenceReference || null,
    metadata: event.operational_details || event.operationalDetails || {},
  });
  const dataHash = canonical.dataHash;
  const dataHashBytes32 = canonical.dataHashBytes32;

  // 2. Fetch current blockchain node status
  const nodeStatus = await blockchainService.getStatus();
  const networkName = nodeStatus.networkName || null;
  const chainId = nodeStatus.chainId ?? null;
  const contractAddress = nodeStatus.contractAddress || null;

  if (!nodeStatus.isAvailable || !networkName || !chainId || !contractAddress) {
    if (db.isConfigured()) {
      await db.query(
        `UPDATE journey_events
         SET blockchain_status = 'failed', data_hash = $1
         WHERE id = $2`,
        [dataHash, eventId]
      );
    } else if (event) {
      event.blockchain_status = 'failed';
      event.data_hash = dataHash;
    }

    return {
      success: false,
      status: 'failed',
      alreadyAnchored: false,
      transactionHash: null,
      blockNumber: null,
      eventIdHash: hashIdentifier(eventId),
      dataHash: dataHashBytes32,
      error: 'No blockchain proof was submitted. Check the configured network and contract, then retry.',
    };
  }

  if (db.isConfigured()) {
    // Check if an existing confirmed record exists (Idempotency)
    const checkTx = await db.query(
      `SELECT * FROM blockchain_transactions 
       WHERE journey_event_id = $1 AND network_name = $2`,
      [eventId, networkName]
    );

    let txRecord = checkTx.rows[0];

    if (txRecord && txRecord.transaction_status === 'confirmed' && txRecord.transaction_hash) {
      return {
        success: true,
        status: 'confirmed',
        alreadyAnchored: true,
        transactionHash: txRecord.transaction_hash,
        blockNumber: txRecord.block_number ? Number(txRecord.block_number) : null,
        eventIdHash: hashIdentifier(eventId),
        dataHash: dataHashBytes32,
        error: null,
      };
    }

    // Upsert blockchain_transactions record with 'pending' status
    if (!txRecord) {
      const insRes = await db.query(
        `INSERT INTO blockchain_transactions (
           journey_event_id, ewaste_item_id, network_name, chain_id, contract_address,
           transaction_status, retry_count, data_hash, event_id_hash
         ) VALUES ($1, $2, $3, $4, $5, 'pending', 0, $6, $7)
         RETURNING *`,
        [eventId, itemId, networkName, chainId, contractAddress, dataHashBytes32, hashIdentifier(eventId)]
      ).catch(async () => {
        // Fallback for older schema without ewaste_item_id
        return await db.query(
          `INSERT INTO blockchain_transactions (
             journey_event_id, network_name, chain_id, contract_address,
             transaction_status, retry_count
           ) VALUES ($1, $2, $3, $4, 'pending', 0)
           RETURNING *`,
          [eventId, networkName, chainId, contractAddress]
        );
      });
      txRecord = insRes.rows[0];
    } else {
      await db.query(
        `UPDATE blockchain_transactions
         SET transaction_status = 'pending',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [txRecord.id]
      );
    }

    // Update journey_events to 'pending'
    await db.query(
      `UPDATE journey_events
       SET blockchain_status = 'pending',
           blockchain_network = $1,
           data_hash = $2
       WHERE id = $3`,
      [networkName, dataHash, eventId]
    );

    // 3. Attempt On-Chain Proof Recording
    try {
      const result = await blockchainService.recordJourneyProof({
        eventId,
        itemId,
        dataHash,
        eventType,
      });

      const txHash = result.transactionHash;
      const blockNum = result.blockNumber;

      // Update blockchain_transactions to 'confirmed'
      await db.query(
        `UPDATE blockchain_transactions
         SET transaction_status = 'confirmed',
             transaction_hash = COALESCE($1, transaction_hash),
             block_number = COALESCE($2, block_number),
             data_hash = $3,
             event_id_hash = $4,
             last_error = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5`,
        [txHash, blockNum, dataHashBytes32, result.eventIdHash, txRecord.id]
      );

      // Update journey_events to 'confirmed'
      await db.query(
        `UPDATE journey_events
         SET blockchain_status = 'confirmed',
             blockchain_transaction_hash = COALESCE($1, blockchain_transaction_hash),
             blockchain_block_number = COALESCE($2, blockchain_block_number),
             blockchain_network = $3,
             data_hash = $4
         WHERE id = $5`,
        [txHash, blockNum, networkName, dataHash, eventId]
      );

      return {
        success: true,
        status: 'confirmed',
        alreadyAnchored: result.alreadyRecorded || false,
        transactionHash: txHash || txRecord.transaction_hash,
        blockNumber: blockNum || (txRecord.block_number ? Number(txRecord.block_number) : null),
        eventIdHash: result.eventIdHash,
        dataHash: dataHashBytes32,
        error: null,
      };
    } catch (err) {
      console.warn(`[AnchoringService] Failed to anchor event ${eventId}:`, err.message);

      await db.query(
        `UPDATE blockchain_transactions
         SET transaction_status = 'failed',
             last_error = $1,
             retry_count = retry_count + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [err.message, txRecord.id]
      );

      await db.query(
        `UPDATE journey_events
         SET blockchain_status = 'failed'
         WHERE id = $1`,
        [eventId]
      );

      return {
        success: false,
        status: 'failed',
        alreadyAnchored: false,
        transactionHash: null,
        blockNumber: null,
        eventIdHash: hashIdentifier(eventId),
        dataHash: dataHashBytes32,
        error: err.message,
      };
    }
  } else {
    // In-memory test and dev environment
    const existing = runtimeBlockchainTransactions.find(
      (t) => t.journey_event_id === eventId && t.network_name === networkName
    );

    if (existing && existing.transaction_status === 'confirmed' && existing.transaction_hash) {
      return {
        success: true,
        status: 'confirmed',
        alreadyAnchored: true,
        transactionHash: existing.transaction_hash,
        blockNumber: existing.block_number,
        eventIdHash: hashIdentifier(eventId),
        dataHash: dataHashBytes32,
        error: null,
      };
    }

    if (!nodeStatus.isAvailable) {
      if (event) {
        event.blockchain_status = 'failed';
        event.data_hash = dataHash;
      }
      return {
        success: false,
        status: 'failed',
        alreadyAnchored: false,
        transactionHash: null,
        blockNumber: null,
        eventIdHash: hashIdentifier(eventId),
        dataHash: dataHashBytes32,
        error: 'Blockchain node offline',
      };
    }

    try {
      const result = await blockchainService.recordJourneyProof({
        eventId,
        itemId,
        dataHash,
        eventType,
      });

      const txRecord = {
        id: `tx-event-${eventId}-${Date.now()}`,
        journey_event_id: eventId,
        ewaste_item_id: itemId,
        network_name: networkName,
        chain_id: chainId,
        contract_address: contractAddress,
        transaction_status: 'confirmed',
        transaction_hash: result.transactionHash,
        block_number: result.blockNumber,
        event_type: eventType,
        new_status: newStatus,
        data_hash: dataHashBytes32,
        event_id_hash: result.eventIdHash,
        last_error: null,
        retry_count: 0,
        created_at: new Date().toISOString(),
        is_demo: false,
      };

      const existingIndex = runtimeBlockchainTransactions.findIndex((t) => t.journey_event_id === eventId);
      if (existingIndex >= 0) {
        runtimeBlockchainTransactions[existingIndex] = txRecord;
      } else {
        runtimeBlockchainTransactions.unshift(txRecord);
      }

      if (event) {
        event.blockchain_status = 'confirmed';
        event.blockchain_transaction_hash = result.transactionHash;
        event.blockchain_block_number = result.blockNumber;
        event.blockchain_network = networkName;
        event.data_hash = dataHash;
      }

      return {
        success: true,
        status: 'confirmed',
        alreadyAnchored: result.alreadyRecorded || false,
        transactionHash: result.transactionHash,
        blockNumber: result.blockNumber,
        eventIdHash: result.eventIdHash,
        dataHash: dataHashBytes32,
        error: null,
      };
    } catch (err) {
      if (event) {
        event.blockchain_status = 'failed';
        event.data_hash = dataHash;
      }

      return {
        success: false,
        status: 'failed',
        alreadyAnchored: false,
        transactionHash: null,
        blockNumber: null,
        eventIdHash: hashIdentifier(eventId),
        dataHash: dataHashBytes32,
        error: err.message,
      };
    }
  }
}

export default {
  anchorItemRegistration,
  anchorJourneyEvent,
  runtimeBlockchainTransactions,
  mockBlockchainTransactions,
};
