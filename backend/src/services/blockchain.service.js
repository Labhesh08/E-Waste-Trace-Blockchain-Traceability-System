import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';
import {
  hashIdentifier,
  hashEventType,
  toBytes32,
} from './hashing.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Paths to trusted configuration exported by deployment script
const DEPLOYMENT_CONFIG_PATH = path.join(__dirname, '..', 'config', 'blockchain-deployment.json');
const ABI_CONFIG_PATH = path.join(__dirname, '..', 'config', 'EWasteTracker.abi.json');

/**
 * Async mutex to strictly sequence transactions sent by the backend signer.
 * Prevents "Nonce too low" and concurrent transaction collisions on the shared signer.
 */
class TransactionMutex {
  constructor() {
    this.current = Promise.resolve();
  }

  async runExclusive(task) {
    const previous = this.current;
    let release;
    this.current = new Promise((resolve) => {
      release = resolve;
    });

    try {
      await previous;
      return await task();
    } finally {
      release();
    }
  }
}

class BlockchainService {
  constructor() {
    this.provider = null;
    this.signer = null;
    this.nonceManager = null;
    this.contract = null;
    this.readContract = null;
    this.deployment = null;
    this.abi = null;
    this.initialized = false;
    this.initError = null;
    this.mutex = new TransactionMutex();
  }

  /**
   * Lazily initializes connection to blockchain node and loads contract ABI
   */
  async init() {
    if (this.initialized) return;

    try {
      // 1. Load deployment metadata
      if (fs.existsSync(DEPLOYMENT_CONFIG_PATH)) {
        this.deployment = JSON.parse(fs.readFileSync(DEPLOYMENT_CONFIG_PATH, 'utf8'));
      } else {
        this.deployment = {
          network: process.env.BLOCKCHAIN_NETWORK || 'localhost',
          chainId: process.env.BLOCKCHAIN_CHAIN_ID ? Number(process.env.BLOCKCHAIN_CHAIN_ID) : null,
          contractAddress: process.env.BLOCKCHAIN_CONTRACT_ADDRESS || null,
        };
      }

      // 2. Load Contract ABI
      if (fs.existsSync(ABI_CONFIG_PATH)) {
        this.abi = JSON.parse(fs.readFileSync(ABI_CONFIG_PATH, 'utf8'));
      } else {
        throw new Error('EWasteTracker ABI is missing. Compile and deploy the contract before starting blockchain integration.');
      }

      // 3. Connect Provider with static Network to prevent auto-detect retry loops when node is offline
      const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || 'http://127.0.0.1:8588';
      const expectedChainId = Number(process.env.BLOCKCHAIN_CHAIN_ID || this.deployment?.chainId);
      if (!Number.isSafeInteger(expectedChainId) || expectedChainId <= 0) {
        throw new Error('BLOCKCHAIN_CHAIN_ID or a deployment chain ID is required.');
      }
      const network = new ethers.Network(
        process.env.BLOCKCHAIN_NETWORK || this.deployment?.network || 'localhost',
        expectedChainId
      );
      this.provider = new ethers.JsonRpcProvider(rpcUrl, network, {
        staticNetwork: network,
      });

      // Verify the RPC's actual chain ID instead of trusting the configured static network.
      const actualChainId = Number(BigInt(await this.provider.send('eth_chainId', [])));
      if (actualChainId !== expectedChainId) {
        throw new Error(`Configured chain ID ${expectedChainId} does not match RPC chain ID ${actualChainId}.`);
      }

      // 4. Instantiate the configured contract; never guess a deployment address.
      const contractAddress = process.env.BLOCKCHAIN_CONTRACT_ADDRESS || this.deployment.contractAddress;
      if (!contractAddress || !ethers.isAddress(contractAddress)) {
        throw new Error('A valid BLOCKCHAIN_CONTRACT_ADDRESS or deployment record is required.');
      }
      const bytecode = await this.provider.getCode(contractAddress);
      if (!bytecode || bytecode === '0x' || bytecode === '0x0') {
        throw new Error('No contract bytecode exists at the configured EWasteTracker address on this chain.');
      }

      // 5. Writes are enabled only when an operator explicitly supplies a signer.
      const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY?.trim();
      if (privateKey) {
        this.signer = new ethers.Wallet(privateKey, this.provider);
        this.nonceManager = new ethers.NonceManager(this.signer);
      }

      this.readContract = new ethers.Contract(contractAddress, this.abi, this.provider);
      this.contract = this.nonceManager
        ? new ethers.Contract(contractAddress, this.abi, this.nonceManager)
        : this.readContract;

      this.initialized = true;
      this.initError = null;
    } catch (err) {
      this.initError = err.message;
      console.warn('[BlockchainService] Initialization notice:', err.message);
    }
  }

  /**
   * Independently verifies whether a recorded transaction hash actually exists
   * and succeeded on the currently active RPC chain (never trusts DB flags alone).
   *
   * Returns one of:
   * - 'verified_on_chain'
   * - 'failed_on_chain'
   * - 'historical_receipt_missing'
   * - 'rpc_unavailable'
   * - 'not_submitted'
   */
  async verifyTransactionReceipt(txHash) {
    if (!txHash || typeof txHash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
      return { status: 'not_submitted', blockNumber: null, contractAddress: null, contractMatch: null };
    }

    await this.init();
    if (!this.provider) {
      return { status: 'rpc_unavailable', blockNumber: null, contractAddress: null, contractMatch: null };
    }

    try {
      const receipt = await Promise.race([
        this.provider.getTransactionReceipt(txHash),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RPC timeout')), 2000)),
      ]);

      if (!receipt) {
        return {
          status: 'historical_receipt_missing',
          blockNumber: null,
          contractAddress: null,
          contractMatch: false,
        };
      }

      const configuredContract = (process.env.BLOCKCHAIN_CONTRACT_ADDRESS || this.deployment?.contractAddress || '').toLowerCase();
      const txTo = (receipt.to || '').toLowerCase();
      const contractMatch = configuredContract ? txTo === configuredContract : null;

      return {
        status: receipt.status === 1 ? 'verified_on_chain' : 'failed_on_chain',
        blockNumber: receipt.blockNumber != null ? Number(receipt.blockNumber) : null,
        contractAddress: receipt.to || null,
        contractMatch,
      };
    } catch {
      return { status: 'rpc_unavailable', blockNumber: null, contractAddress: null, contractMatch: null };
    }
  }

  /**
   * Health & connectivity status of blockchain node
   */
  async getStatus() {
    await this.init();

    const contractAddress = process.env.BLOCKCHAIN_CONTRACT_ADDRESS || this.deployment?.contractAddress || null;

    try {
      if (!this.provider) {
        throw new Error('Provider not initialized');
      }

      // Test connectivity with timeout
      const blockNumber = await Promise.race([
        this.provider.getBlockNumber(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RPC connection timeout')), 2000)),
      ]);

      const network = await this.provider.getNetwork();
      const chainId = Number(network.chainId);
      const expectedChainId = Number(process.env.BLOCKCHAIN_CHAIN_ID || this.deployment?.chainId);
      if (chainId !== expectedChainId) {
        throw new Error(`RPC chain ID mismatch: expected ${expectedChainId}, received ${chainId}.`);
      }

      const code = await this.provider.getCode(contractAddress);
      const isContractDeployed = Boolean(code && code !== '0x' && code !== '0x0');

      let isPaused = false;
      if (isContractDeployed && this.readContract) {
        try {
          isPaused = await this.readContract.paused();
        } catch (_) {}
      }

      return {
        success: true,
        isAvailable: true,
        networkName: process.env.BLOCKCHAIN_NETWORK || this.deployment?.network || 'localhost',
        chainId,
        blockNumber,
        contractAddress,
        isContractDeployed,
        isPaused,
        signerConfigured: Boolean(this.signer),
        canSubmitTransactions: Boolean(this.signer && isContractDeployed),
        signerAddress: this.signer?.address || null,
      };
    } catch (err) {
      return {
        success: false,
        isAvailable: false,
        networkName: process.env.BLOCKCHAIN_NETWORK || this.deployment?.network || 'unconfigured',
        chainId: Number(process.env.BLOCKCHAIN_CHAIN_ID || this.deployment?.chainId) || null,
        blockNumber: null,
        contractAddress,
        isContractDeployed: false,
        isPaused: false,
        signerConfigured: Boolean(this.signer),
        canSubmitTransactions: false,
        error: 'BLOCKCHAIN_RPC_UNAVAILABLE',
      };
    }
  }

  /**
   * Checks if an item has been registered on-chain
   * @param {string} itemId UUID or canonical identifier of item
   */
  async isItemRegistered(itemId) {
    await this.init();
    const itemIdHash = hashIdentifier(itemId);
    try {
      const contract = this.readContract || this.contract;
      return await contract.isItemRegistered(itemIdHash);
    } catch (err) {
      return false;
    }
  }

  /**
   * Retrieves item registration details from smart contract
   * @param {string} itemId UUID or canonical identifier of item
   */
  async getItemRegistration(itemId) {
    await this.init();
    const itemIdHash = hashIdentifier(itemId);
    try {
      const contract = this.readContract || this.contract;
      const reg = await contract.getItemRegistration(itemIdHash);
      return {
        itemIdHash: reg.itemIdHash,
        registeredAt: Number(reg.registeredAt),
        registeredBy: reg.registeredBy,
        isRegistered: Boolean(reg.isRegistered),
      };
    } catch (err) {
      return null;
    }
  }

  /**
   * Registers an item's opaque canonical hash on-chain.
   * Sequenced via TransactionMutex and NonceManager to prevent nonce collisions.
   * 
   * @param {string} itemId UUID or canonical identifier of item
   * @returns {Promise<{ success: boolean, alreadyRegistered: boolean, transactionHash: string|null, blockNumber: number|null, itemIdHash: string }>}
   */
  async registerItem(itemId) {
    await this.init();
    const itemIdHash = hashIdentifier(itemId);

    return await this.mutex.runExclusive(async () => {
      // 1. Idempotency Check: Verify if already registered on-chain
      try {
        const contract = this.readContract || this.contract;
        const alreadyReg = await contract.isItemRegistered(itemIdHash);
        if (alreadyReg) {
          return {
            success: true,
            alreadyRegistered: true,
            transactionHash: null,
            blockNumber: null,
            itemIdHash,
          };
        }
      } catch (err) {
        throw new Error(`Failed to check on-chain registration: ${err.message}`);
      }

      // 2. Submit transaction and await mining receipt
      try {
        if (!this.signer || !this.nonceManager) {
          throw new Error('BLOCKCHAIN_SIGNER_NOT_CONFIGURED: set BLOCKCHAIN_PRIVATE_KEY to enable writes.');
        }
        const tx = await this.contract.registerItem(itemIdHash);
        const receipt = await tx.wait(1);

        if (!receipt || receipt.status !== 1) {
          throw new Error(`registerItem transaction reverted on-chain. Tx: ${receipt?.hash}`);
        }

        return {
          success: true,
          alreadyRegistered: false,
          transactionHash: receipt.hash,
          blockNumber: Number(receipt.blockNumber),
          itemIdHash,
        };
      } catch (err) {
        // Reset nonce cache on failure to prevent stale counter
        this.nonceManager?.reset();
        throw err;
      }
    });
  }

  /**
   * Fetches an on-chain proof by eventId
   * @param {string} eventId UUID of journey event
   */
  async getProof(eventId) {
    await this.init();
    const eventIdHash = hashIdentifier(eventId);

    try {
      const contract = this.readContract || this.contract;
      const proof = await contract.getProof(eventIdHash);
      return {
        exists: true,
        eventIdHash: proof.eventIdHash,
        itemIdHash: proof.itemIdHash,
        dataHash: proof.dataHash,
        eventType: proof.eventType,
        blockTimestamp: Number(proof.blockTimestamp),
        submittedBy: proof.submittedBy,
      };
    } catch (err) {
      return {
        exists: false,
        eventIdHash,
        error: err.message,
      };
    }
  }

  /**
   * Retrieves all event proofs recorded for a given item from the contract
   * @param {string} itemId UUID of ewaste item
   * @returns {Promise<Array<{ eventIdHash: string, itemIdHash: string, dataHash: string, eventType: string, blockTimestamp: number, submittedBy: string }>>}
   */
  async getItemProofs(itemId) {
    await this.init();
    const itemIdHash = hashIdentifier(itemId);

    try {
      const contract = this.readContract || this.contract;
      const proofs = await contract.getItemProofs(itemIdHash);
      return (proofs || []).map((p) => ({
        eventIdHash: p.eventIdHash,
        itemIdHash: p.itemIdHash,
        dataHash: p.dataHash,
        eventType: p.eventType,
        blockTimestamp: Number(p.blockTimestamp),
        submittedBy: p.submittedBy,
      }));
    } catch (err) {
      return [];
    }
  }

  /**
   * Retrieves the count of lifecycle event proofs recorded for an item.
   * Calls getItemProofCount(itemIdHash) on smart contract.
   * 
   * @param {string} itemId UUID or string identifier of item
   * @returns {Promise<number>}
   */
  async getItemProofCount(itemId) {
    await this.init();
    const itemIdHash = hashIdentifier(itemId);

    try {
      const contract = this.readContract || this.contract;
      const count = await contract.getItemProofCount(itemIdHash);
      return Number(count);
    } catch (err) {
      return 0;
    }
  }

  /**
   * Submits a journey event cryptographic proof to the smart contract.
   * Strictly serialized via TransactionMutex to eliminate nonce conflicts.
   * 
   * @param {object} params
   * @param {string} params.eventId UUID of journey event
   * @param {string} params.itemId UUID of ewaste item
   * @param {string} params.dataHash 64-character SHA-256 data hash
   * @param {string} params.eventType Event type string (e.g. 'REGISTRATION', 'COLLECTION')
   */
  async recordJourneyProof({ eventId, itemId, dataHash, eventType }) {
    await this.init();

    const eventIdHash = hashIdentifier(eventId);
    const itemIdHash = hashIdentifier(itemId);
    const dataHashBytes32 = toBytes32(dataHash);
    const eventTypeBytes32 = hashEventType(eventType);

    return await this.mutex.runExclusive(async () => {
      const contract = this.readContract || this.contract;

      // 1. Idempotency Check: Verify if proof already recorded on-chain
      try {
        const existingProof = await contract.getProof(eventIdHash);
        if (existingProof && existingProof.eventIdHash !== ethers.ZeroHash) {
          return {
            success: true,
            alreadyRecorded: true,
            transactionHash: null,
            blockNumber: null,
            eventIdHash,
            itemIdHash,
            dataHash: existingProof.dataHash,
            eventType: existingProof.eventType,
            blockTimestamp: Number(existingProof.blockTimestamp),
          };
        }
      } catch (_) {
        // Expected EventNotFound revert if not yet submitted
      }

      if (!this.signer || !this.nonceManager) {
        throw new Error('BLOCKCHAIN_SIGNER_NOT_CONFIGURED: set BLOCKCHAIN_PRIVATE_KEY to enable writes.');
      }

      // 2. Ensure item is registered on-chain
      try {
        const isRegistered = await contract.isItemRegistered(itemIdHash);
        if (!isRegistered) {
          const regTx = await this.contract.registerItem(itemIdHash);
          const regReceipt = await regTx.wait(1);
          if (!regReceipt || regReceipt.status !== 1) {
            throw new Error('On-chain item registration prerequisite transaction failed');
          }
        }
      } catch (err) {
        if (!err.message?.includes('ItemAlreadyRegistered')) {
          this.nonceManager?.reset();
          throw new Error(`Item registration on-chain prerequisite failed: ${err.message}`);
        }
      }

      // 3. Submit proof transaction
      try {
        const tx = await this.contract.recordJourneyProof(
          eventIdHash,
          itemIdHash,
          dataHashBytes32,
          eventTypeBytes32
        );

        const receipt = await tx.wait(1);
        if (!receipt || receipt.status !== 1) {
          throw new Error(`recordJourneyProof transaction reverted on-chain. Tx: ${receipt?.hash}`);
        }

        // 4. Retrieve stored proof to confirm on-chain state
        const storedProof = await contract.getProof(eventIdHash);

        return {
          success: true,
          alreadyRecorded: false,
          transactionHash: receipt.hash,
          blockNumber: Number(receipt.blockNumber),
          eventIdHash,
          itemIdHash,
          dataHash: storedProof.dataHash,
          eventType: storedProof.eventType,
          blockTimestamp: Number(storedProof.blockTimestamp),
        };
      } catch (err) {
        this.nonceManager?.reset();
        throw err;
      }
    });
  }

  /**
   * Compares a calculated canonical event data hash with the on-chain stored proof
   * 
   * @param {string} eventId
   * @param {string} expectedDataHash
   * @param {string} [itemId]
   * @param {string} [eventType]
   * @returns {Promise<{ isVerified: boolean, status: string, message: string, details: object }>}
   */
  async verifyEventProof(eventId, expectedDataHash, itemId = null, eventType = null) {
    const status = await this.getStatus();
    if (!status.isAvailable) {
      return {
        isVerified: false,
        status: 'UNAVAILABLE',
        message: 'Blockchain node is currently unreachable. Cannot query on-chain proofs.',
        details: { networkName: status.networkName, chainId: status.chainId },
      };
    }

    const proof = await this.getProof(eventId);
    if (!proof.exists) {
      return {
        isVerified: false,
        status: 'NOT_ANCHORED',
        message: 'No cryptographic proof for this event has been anchored on-chain.',
        details: { eventIdHash: proof.eventIdHash },
      };
    }

    const expectedBytes32 = toBytes32(expectedDataHash).toLowerCase();
    const onChainBytes32 = proof.dataHash.toLowerCase();

    // Data hash comparison
    const dataHashMatches = expectedBytes32 === onChainBytes32;

    // Item identifier verification (if provided)
    let itemIdMatches = true;
    if (itemId) {
      const expectedItemHash = hashIdentifier(itemId).toLowerCase();
      itemIdMatches = proof.itemIdHash.toLowerCase() === expectedItemHash;
    }

    // Event type verification (if provided)
    let eventTypeMatches = true;
    if (eventType) {
      const expectedEventType = hashEventType(eventType).toLowerCase();
      eventTypeMatches = proof.eventType.toLowerCase() === expectedEventType;
    }

    if (dataHashMatches && itemIdMatches && eventTypeMatches) {
      return {
        isVerified: true,
        status: 'CONFIRMED',
        message: 'Cryptographic proof verified: on-chain digest matches canonical event data.',
        details: {
          eventIdHash: proof.eventIdHash,
          onChainDataHash: proof.dataHash,
          expectedDataHash: expectedBytes32,
          itemIdHash: proof.itemIdHash,
          eventType: proof.eventType,
          blockTimestamp: proof.blockTimestamp,
          submittedBy: proof.submittedBy,
        },
      };
    } else {
      return {
        isVerified: false,
        status: 'TAMPERED',
        message: 'Cryptographic divergence detected: on-chain proof does not match current event record!',
        details: {
          eventIdHash: proof.eventIdHash,
          onChainDataHash: proof.dataHash,
          expectedDataHash: expectedBytes32,
          dataHashMatches,
          itemIdMatches,
          eventTypeMatches,
          blockTimestamp: proof.blockTimestamp,
        },
      };
    }
  }
}

export const blockchainService = new BlockchainService();
export default blockchainService;
