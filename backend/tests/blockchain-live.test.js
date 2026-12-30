import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const deploymentPath = path.join(backendDir, 'src', 'config', 'blockchain-deployment.json');
const abiPath = path.join(backendDir, 'src', 'config', 'EWasteTracker.abi.json');

test('local deployed EWasteTracker accepts, mines, and returns a real journey proof', async (t) => {
  assert.ok(process.env.BLOCKCHAIN_PRIVATE_KEY, 'A disposable local signing key is required.');
  assert.ok(fs.existsSync(deploymentPath), 'The local contract deployment record is missing.');
  assert.ok(fs.existsSync(abiPath), 'The compiled contract ABI is missing.');
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
  const abi = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
  assert.equal(Number(deployment.chainId), 31337);

  const network = new ethers.Network('localhost', 31337);
  const provider = new ethers.JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL || 'http://127.0.0.1:8588', network, { staticNetwork: network });
  t.after(() => provider.destroy());
  assert.equal(Number((await provider.getNetwork()).chainId), 31337);
  assert.notEqual(await provider.getCode(deployment.contractAddress), '0x');

  const wallet = new ethers.Wallet(process.env.BLOCKCHAIN_PRIVATE_KEY, provider);
  assert.ok(await provider.getBalance(wallet.address) > 0n, 'Disposable local signer is not funded.');
  const signer = new ethers.NonceManager(wallet);
  const contract = new ethers.Contract(deployment.contractAddress, abi, signer);
  const opaqueId = () => `0x${crypto.randomBytes(32).toString('hex')}`;
  const itemIdHash = opaqueId();
  const eventIdHash = opaqueId();
  const dataHash = opaqueId();
  const eventType = ethers.encodeBytes32String('INTEGRATION_TEST');

  const registrationReceipt = await (await contract.registerItem(itemIdHash)).wait();
  assert.equal(registrationReceipt.status, 1);
  assert.ok(registrationReceipt.blockNumber > 0);
  assert.equal(await contract.isItemRegistered(itemIdHash), true);

  const proofReceipt = await (await contract.recordJourneyProof(eventIdHash, itemIdHash, dataHash, eventType)).wait();
  assert.equal(proofReceipt.status, 1);
  assert.ok(proofReceipt.blockNumber >= registrationReceipt.blockNumber);
  const proof = await contract.getProof(eventIdHash);
  assert.equal(proof.eventIdHash, eventIdHash);
  assert.equal(proof.itemIdHash, itemIdHash);
  assert.equal(proof.dataHash, dataHash);
  assert.equal(proof.eventType, eventType);
  assert.ok(Number(proof.blockTimestamp) > 0);

  console.log(`[VERIFIED] Local chain receipt: ${proofReceipt.hash}, block ${proofReceipt.blockNumber}.`);
  console.log(`[VERIFIED] On-chain proof digest: ${proof.dataHash}; receipt status ${proofReceipt.status}.`);
});
