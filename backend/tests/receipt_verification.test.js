import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { blockchainService } from '../src/services/blockchain.service.js';

const VALID_TX_HASH = '0x' + 'a'.repeat(64);
const CONTRACT_ADDR = '0x1111111111111111111111111111111111111111';
const OTHER_ADDR = '0x2222222222222222222222222222222222222222';

const origInit = blockchainService.init;
const origProvider = blockchainService.provider;
const origDeployment = blockchainService.deployment;

afterEach(() => {
  blockchainService.init = origInit;
  blockchainService.provider = origProvider;
  blockchainService.deployment = origDeployment;
});

describe('Live Transaction Receipt Verification (verifyTransactionReceipt)', () => {
  it('returns not_submitted for empty or malformed hashes', async () => {
    for (const bad of [null, undefined, '', '0x1234', 'not-a-hash']) {
      const res = await blockchainService.verifyTransactionReceipt(bad);
      assert.equal(res.status, 'not_submitted');
      assert.equal(res.blockNumber, null);
      assert.equal(res.contractMatch, null);
    }
  });

  it('returns rpc_unavailable when provider is not initialized', async () => {
    blockchainService.init = async () => {};
    blockchainService.provider = null;
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'rpc_unavailable');
  });

  it('returns historical_receipt_missing when RPC returns null receipt', async () => {
    blockchainService.init = async () => {};
    blockchainService.provider = {
      getTransactionReceipt: async () => null,
    };
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'historical_receipt_missing');
    assert.equal(res.blockNumber, null);
    assert.equal(res.contractMatch, false);
  });

  it('returns verified_on_chain with contractMatch=true for a valid matching receipt', async () => {
    blockchainService.init = async () => {};
    blockchainService.deployment = { contractAddress: CONTRACT_ADDR };
    blockchainService.provider = {
      getTransactionReceipt: async () => ({
        status: 1,
        blockNumber: 42,
        to: CONTRACT_ADDR,
      }),
    };
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'verified_on_chain');
    assert.equal(res.blockNumber, 42);
    assert.equal(res.contractMatch, true);
  });

  it('flags contractMatch=false when receipt target differs from configured contract', async () => {
    blockchainService.init = async () => {};
    blockchainService.deployment = { contractAddress: CONTRACT_ADDR };
    blockchainService.provider = {
      getTransactionReceipt: async () => ({
        status: 1,
        blockNumber: 43,
        to: OTHER_ADDR,
      }),
    };
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'verified_on_chain');
    assert.equal(res.contractMatch, false);
  });

  it('returns failed_on_chain when receipt status is 0', async () => {
    blockchainService.init = async () => {};
    blockchainService.deployment = { contractAddress: CONTRACT_ADDR };
    blockchainService.provider = {
      getTransactionReceipt: async () => ({
        status: 0,
        blockNumber: 44,
        to: CONTRACT_ADDR,
      }),
    };
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'failed_on_chain');
    assert.equal(res.blockNumber, 44);
  });

  it('returns rpc_unavailable when RPC throws an error', async () => {
    blockchainService.init = async () => {};
    blockchainService.provider = {
      getTransactionReceipt: async () => {
        throw new Error('ECONNREFUSED');
      },
    };
    const res = await blockchainService.verifyTransactionReceipt(VALID_TX_HASH);
    assert.equal(res.status, 'rpc_unavailable');
  });
});
