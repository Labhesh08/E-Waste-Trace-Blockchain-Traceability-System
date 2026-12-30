import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Search, 
  RotateCw, 
  Cpu, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Layers, 
  ExternalLink, 
  Database, 
  FileCode, 
  AlertCircle,
  Copy,
  Hash,
  Box,
  Check,
  QrCode
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';

export function BlockchainVerificationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialId = searchParams.get('id') || searchParams.get('token') || '';
  const [query, setQuery] = useState(initialId);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  // Independent Dual Connectivity States
  const [dbHealth, setDbHealth] = useState({
    configured: false,
    connected: false,
    latency: '—',
    engine: 'PostgreSQL',
    status: 'Checking…',
  });

  const [networkConfig, setNetworkConfig] = useState({
    networkName: null,
    chainId: null,
    contractAddress: null,
    contractName: 'EWasteTracker.sol',
    status: 'Checking...',
    blockNumber: null,
    isAvailable: false,
  });

  const copyToClipboard = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const runVerification = async (target) => {
    if (!target || !target.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);

    const cleaned = target.trim();
    try {
      const res = await api.get(`/ewaste/${encodeURIComponent(cleaned)}/verification`);
      if (res.data && res.data.success) {
        setResult(res.data);
      } else {
        throw new Error(res.data?.message || 'The API did not return a verification result.');
      }
    } catch (primaryError) {
      try {
        const pubRes = await api.get(`/public/tracking/${encodeURIComponent(cleaned)}/verification`);
        if (pubRes.data?.success) {
          const verificationStatuses = {
            verified: 'VERIFIED',
            mismatch: 'TAMPERED',
            pending: 'PENDING',
            failed: 'FAILED',
            unavailable: 'UNAVAILABLE',
            not_recorded: 'NOT_ANCHORED',
          };
          setResult({
            success: pubRes.data.success,
            item: { wasteCode: cleaned },
            blockchain: {
              isAvailable: Boolean(pubRes.data.nodeStatus?.connected),
              networkName: pubRes.data.nodeStatus?.network || null,
              chainId: pubRes.data.nodeStatus?.chainId ?? null,
              contractAddress: pubRes.data.nodeStatus?.contractAddress || null,
              overallStatus: pubRes.data.overallStatus || 'unavailable',
            },
            events: (pubRes.data.proofs || []).map(p => ({
              eventId: p.eventId,
              eventType: p.eventType,
              occurredAt: p.occurredAt,
              canonicalDataHash: p.localHash || p.dataHash || null,
              recordedDataHash: p.onChainHash || p.dataHash || null,
              blockchainTransactionHash: p.transactionHash || null,
              blockchainStatus: p.verificationStatus || 'unavailable',
              isVerified: p.verificationStatus === 'verified',
              verificationStatus: verificationStatuses[p.verificationStatus] || 'UNAVAILABLE',
              blockNumber: p.blockNumber ?? null,
            }))
          });
        } else {
          throw new Error(pubRes.data?.message || 'The public verification API did not return a result.');
        }
      } catch (err) {
        setError(err.response?.data?.message || err.message || primaryError.message || 'Verification query failed. Check the tracking code or public token.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    async function loadStatus() {
      try {
        const dbRes = await api.get('/health/db');
        if (dbRes.data?.database?.connected) {
          setDbHealth({
            configured: Boolean(dbRes.data.database.configured),
            connected: true,
            latency: dbRes.data.database.latency_ms == null ? '—' : `${dbRes.data.database.latency_ms}ms`,
            engine: 'PostgreSQL',
            status: 'Connected',
          });
        } else {
          setDbHealth({
            configured: Boolean(dbRes.data?.database?.configured),
            connected: false,
            latency: 'N/A',
            engine: 'PostgreSQL',
            status: dbRes.data?.database?.configured ? 'Unavailable' : 'Not configured',
          });
        }
      } catch {
        setDbHealth(prev => ({ ...prev, status: 'Standby' }));
      }

      try {
        const res = await api.get('/blockchain/status');
        if (res.data?.blockchain) {
          const bc = res.data.blockchain;
          setNetworkConfig({
            networkName: bc.networkName || null,
            chainId: bc.chainId ?? null,
            contractAddress: bc.contractAddress || null,
            contractName: 'EWasteTracker.sol',
            status: bc.isAvailable ? 'Node connected' : 'Unavailable',
            blockNumber: bc.blockNumber !== null && bc.blockNumber !== undefined ? bc.blockNumber : null,
            isAvailable: Boolean(bc.isAvailable),
          });
        }
      } catch {
        setNetworkConfig(prev => ({ ...prev, status: 'Unavailable', isAvailable: false, blockNumber: null }));
      }
    }

    loadStatus();

    if (initialId) {
      runVerification(initialId);
    }
  }, [initialId]);

  const handleVerify = (e) => {
    e.preventDefault();
    runVerification(query);
  };

  return (
    <DashboardLayout
      title="Blockchain Verification Explorer"
      subtitle="Independent cryptographic audit explorer verifying custodial lifecycle proofs directly against on-chain smart contract data."
    >
      {/* Independent Database & Blockchain Connectivity Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Tier 1: Independent Database Connectivity */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 border border-cyan-200">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#172033]">
                    Database Connectivity
                  </span>
                  <Badge variant={dbHealth.connected ? "cyan" : "outline"} className="text-[10px] py-0 font-mono">
                    <span className={`h-1.5 w-1.5 rounded-full mr-1 ${dbHealth.connected ? 'bg-cyan-500 animate-pulse' : 'bg-slate-400'}`}></span>
                    {dbHealth.status}
                  </Badge>
                </div>
                <div className="text-[11px] text-[#64748B] font-mono mt-0.5">
                  Engine: {dbHealth.engine} • Latency: {dbHealth.latency}
                </div>
              </div>
            </div>
                <div className="text-right text-xs text-[#64748B] hidden sm:block">
              <span className="text-[10px] uppercase font-bold block text-slate-400">Database health</span>
              <span>Connection status</span>
            </div>
          </CardContent>
        </Card>

        {/* Tier 2: Independent Blockchain Node Connectivity */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#172033]">
                    Blockchain EVM Node
                  </span>
                  <Badge variant={networkConfig.isAvailable ? "emerald" : "outline"} className="text-[10px] py-0 font-mono">
                    <span className={`h-1.5 w-1.5 rounded-full mr-1 ${networkConfig.isAvailable ? 'bg-[#087F8C] animate-pulse' : 'bg-amber-400'}`}></span>
                    {networkConfig.status}
                  </Badge>
                </div>
                <div className="text-[11px] text-[#64748B] font-mono mt-0.5">
                  Chain ID: {networkConfig.chainId ?? '—'} ({networkConfig.networkName || 'Unconfigured'}) • Block #{networkConfig.blockNumber !== null ? networkConfig.blockNumber : 'Unavailable'}
                </div>
              </div>
            </div>
            <div className="text-right text-xs text-[#64748B] hidden sm:block">
              <span className="text-[10px] uppercase font-bold block text-slate-400">Smart Contract</span>
              <span className="font-mono font-semibold text-[#087F8C]">
                {networkConfig.contractAddress ? `${networkConfig.contractAddress.slice(0, 7)}...${networkConfig.contractAddress.slice(-5)}` : 'Not Configured'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Query Bar */}
      <Card className="bg-white border-slate-200 shadow-xs">
        <CardContent className="p-5">
          <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter a device tracking code or public token"
                className="pl-10 font-mono text-xs sm:text-sm bg-[#F8FAFC]"
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              variant="default"
              className="gap-2 font-semibold"
            >
              {loading ? (
                <>
                  <RotateCw className="h-4 w-4 animate-spin" />
                  <span>Checking recorded proofs…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Verify On-Chain</span>
                </>
              )}
            </Button>
          </form>

          {/* Quick Identifier Selectors */}
          <p className="mt-3 text-xs leading-5 text-[#64748B]">
            Search with a real tracking code or public token from a registered device.
          </p>
        </CardContent>
      </Card>

      {/* Error Notice */}
      {error && (
        <Card className="border-rose-200 bg-rose-50 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-rose-700 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* Cryptographic Verification Proof Dossier */}
      {result && (
        <Card className="bg-white border-slate-200 shadow-xs space-y-6 p-6">
          
          {/* Item Header & Overall Cryptographic Status */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#087F8C] font-bold">
                  {result.item?.wasteCode || query}
                </span>
                {['VERIFIED_ON_CHAIN', 'fully_verified'].includes(result.blockchain?.overallStatus) && (
                  <Badge variant="emerald" className="gap-1 font-mono text-[10px]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>100% On-Chain Verified</span>
                  </Badge>
                )}
                {result.blockchain?.overallStatus === 'DATA_TAMPERED' && (
                  <Badge className="bg-rose-600 text-white font-bold border-rose-700 gap-1 font-mono text-[10px]">
                    <ShieldAlert className="h-3 w-3 text-white" />
                    <span>DATA TAMPERED / HASH MISMATCH</span>
                  </Badge>
                )}
                {result.blockchain?.overallStatus === 'PARTIALLY_ANCHORED' && (
                  <Badge variant="cyan" className="gap-1 font-mono text-[10px]">
                    <Clock className="h-3 w-3" />
                    <span>Partially Anchored</span>
                  </Badge>
                )}
                {(result.blockchain?.overallStatus === 'DEVICE_REGISTERED_ONLY' || result.blockchain?.overallStatus === 'DEVICE_REGISTERED_PENDING_PROOFS') && (
                  <Badge variant="emerald" className="gap-1 font-mono text-[10px]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Device Registered On-Chain</span>
                  </Badge>
                )}
                {result.blockchain?.overallStatus === 'PENDING_ANCHOR' && (
                  <Badge variant="amber" className="gap-1 font-mono text-[10px]">
                    <Clock className="h-3 w-3" />
                    <span>Pending Blockchain Anchoring</span>
                  </Badge>
                )}
                {result.blockchain?.overallStatus === 'NODE_UNAVAILABLE' && (
                  <Badge variant="outline" className="gap-1 font-mono text-[10px] border-slate-300 text-slate-600">
                    <AlertCircle className="h-3 w-3 text-slate-500" />
                    <span>Blockchain Node Offline</span>
                  </Badge>
                )}
                {result.blockchain?.overallStatus === 'NOT_ANCHORED' && (
                  <Badge variant="outline" className="gap-1 font-mono text-[10px] border-slate-300 text-slate-600">
                    <XCircle className="h-3 w-3 text-slate-400" />
                    <span>Not Anchored On-Chain</span>
                  </Badge>
                )}
              </div>
              <h2 className="text-lg font-bold text-[#172033] mt-1">
                {result.item?.brand || 'Registered Item'} {result.item?.model || ''}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Every state transition is verified directly against Ethereum Virtual Machine smart contract storage.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                onClick={() => navigate(`/track?id=${encodeURIComponent(result.item?.wasteCode || query)}`)}
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs border-slate-300 text-slate-700 hover:text-slate-900"
              >
                <QrCode className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>View Device Passport</span>
              </Button>
            </div>
          </div>

          {/* Core Cryptographic Proof Anchors */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Device Identifier Hash */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] uppercase">
                <span className="flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-[#087F8C]" />
                  <span>Device Canonical Hash</span>
                </span>
                {(result.item?.itemIdHash || result.item?.itemFingerprint) && (
                  <Button
                    onClick={() => copyToClipboard(result.item?.itemIdHash || result.item?.itemFingerprint, 'itemHash')}
                    variant="ghost"
                    size="sm"
                    className="h-5 px-1.5 text-[10px]"
                  >
                    {copiedKey === 'itemHash' ? <Check className="h-3 w-3 text-[#087F8C]" /> : <Copy className="h-3 w-3" />}
                  </Button>
                )}
              </div>
              <div className="font-mono text-xs break-all text-[#172033] font-semibold bg-white p-2 rounded border border-slate-200">
                {result.item?.itemIdHash || result.item?.itemFingerprint || 'Pending derivation'}
              </div>
              <p className="text-[10px] text-[#64748B]">
                Canonical SHA-256 digest of device identifier anchored via registerItem().
              </p>
            </div>

            {/* On-Chain Registration State */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] uppercase">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#087F8C]" />
                  <span>On-Chain Registration</span>
                </span>
                <Badge variant={result.deviceRegistration?.isRegistered ? "emerald" : "outline"} className="text-[10px] py-0 font-mono">
                  {result.deviceRegistration?.isRegistered ? "Confirmed" : "Not Registered"}
                </Badge>
              </div>
              <div className="font-mono text-xs break-all text-[#172033] font-semibold bg-white p-2 rounded border border-slate-200">
                {result.deviceRegistration?.transactionHash ? (
                  <div className="flex items-center justify-between gap-1">
                    <span>{result.deviceRegistration.transactionHash.slice(0, 10)}...{result.deviceRegistration.transactionHash.slice(-6)}</span>
                    <span className="text-[10px] text-[#087F8C] font-normal">Block #{result.deviceRegistration.blockNumber ?? 'Unavailable'}</span>
                  </div>
                ) : (
                  <span>{result.deviceRegistration?.isRegistered ? 'Registered on smart contract' : 'Not registered on blockchain'}</span>
                )}
              </div>
              <p className="text-[10px] text-[#64748B]">
                Verified against isItemRegistered() and getItemRegistration().
              </p>
            </div>

            {/* Smart Contract Address */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] uppercase">
                <span className="flex items-center gap-1.5">
                  <FileCode className="h-3.5 w-3.5 text-[#087F8C]" />
                  <span>Solidity Contract</span>
                </span>
                <Button
                  disabled={!networkConfig.contractAddress}
                  onClick={() => copyToClipboard(networkConfig.contractAddress, 'contractAddr')}
                  variant="ghost"
                  size="sm"
                  className="h-5 px-1.5 text-[10px]"
                >
                  {copiedKey === 'contractAddr' ? <Check className="h-3 w-3 text-[#087F8C]" /> : <Copy className="h-3 w-3" />}
                </Button>
              </div>
              <div className="font-mono text-xs break-all text-[#087F8C] font-semibold bg-white p-2 rounded border border-slate-200">
                {networkConfig.contractAddress || 'Not configured'}
              </div>
              <p className="text-[10px] text-[#64748B]">
                Chain ID: {networkConfig.chainId ?? '—'} • EWasteTracker.sol
              </p>
            </div>
          </div>

          {/* Detailed Proofs Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#172033] flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>On-Chain Cryptographic Proof Records ({networkConfig.networkName || 'configured network'})</span>
              </span>
              <span className="text-[11px] text-[#64748B] font-mono">
                Current Block: #{networkConfig.blockNumber !== null ? networkConfig.blockNumber : 'Offline'}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#64748B] font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2.5">Milestone Event</th>
                    <th className="px-3.5 py-2.5">Event Hash (bytes32)</th>
                    <th className="px-3.5 py-2.5">State Hash (SHA-256)</th>
                    <th className="px-3.5 py-2.5">Transaction Hash</th>
                    <th className="px-3.5 py-2.5">Block #</th>
                    <th className="px-3.5 py-2.5">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(result.events || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3.5 py-6 text-center text-[#64748B]">
                        No lifecycle journey proofs recorded yet for this device.
                      </td>
                    </tr>
                  ) : (
                    (result.events || []).map((ev, idx) => {
                      const txHash = ev.blockchainTransactionHash || null;
                      const stateHash = ev.canonicalDataHash || ev.recordedDataHash || (ev.dataHash ? String(ev.dataHash) : null);
                      const eventIdHash = ev.eventIdHash || null;
                      const isAnchored = Boolean(ev.isVerified);

                      return (
                        <tr key={ev.eventId || idx} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3.5 py-3 font-semibold text-[#172033] capitalize">
                            <div>{ev.eventType?.replace(/_/g, ' ')}</div>
                            <div className="text-[10px] text-[#64748B] font-normal">
                              {new Date(ev.occurredAt).toLocaleDateString()}
                            </div>
                          </td>

                          {/* Event Hash (bytes32) */}
                          <td className="px-3.5 py-3 font-mono text-[11px] text-slate-700">
                            {eventIdHash ? (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold">{eventIdHash.slice(0, 10)}...{eventIdHash.slice(-6)}</span>
                                <Button
                                  onClick={() => copyToClipboard(eventIdHash, `ev-${idx}`)}
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 px-1"
                                >
                                  {copiedKey === `ev-${idx}` ? <Check className="h-2.5 w-2.5 text-[#087F8C]" /> : <Copy className="h-2.5 w-2.5" />}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[#64748B] italic text-[10px]">—</span>
                            )}
                          </td>

                          {/* Canonical State Hash */}
                          <td className="px-3.5 py-3 font-mono text-[11px] text-[#087F8C]">
                            {stateHash ? (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold">0x{stateHash.replace(/^0x/, '').slice(0, 10)}...{stateHash.slice(-6)}</span>
                                <Button
                                  onClick={() => copyToClipboard(`0x${stateHash.replace(/^0x/, '')}`, `sh-${idx}`)}
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 px-1"
                                >
                                  {copiedKey === `sh-${idx}` ? <Check className="h-2.5 w-2.5 text-[#087F8C]" /> : <Copy className="h-2.5 w-2.5" />}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[#64748B] italic text-[10px]">Ledger Stored</span>
                            )}
                          </td>

                          {/* Transaction Hash */}
                          <td className="px-3.5 py-3 font-mono text-[11px] text-cyan-800">
                            {txHash && txHash.startsWith('0x') ? (
                              <div className="flex items-center gap-1">
                                <span className="font-semibold">{txHash.slice(0, 10)}...{txHash.slice(-6)}</span>
                                <Button
                                  onClick={() => copyToClipboard(txHash, `tx-${idx}`)}
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 px-1"
                                >
                                  {copiedKey === `tx-${idx}` ? <Check className="h-2.5 w-2.5 text-[#087F8C]" /> : <Copy className="h-2.5 w-2.5" />}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[#64748B] italic text-[10px]">Not Anchored</span>
                            )}
                          </td>

                          {/* Block Number */}
                          <td className="px-3.5 py-3 font-mono text-[11px] text-slate-700">
                            {ev.blockNumber ? `#${ev.blockNumber}` : (
                              ev.verificationStatus === 'PENDING' ? (
                                <span className="text-amber-600 font-mono italic text-[10px]">Pending</span>
                              ) : (
                                <span className="text-[#64748B] italic text-[10px]">—</span>
                              )
                            )}
                          </td>

                          {/* Verification Badge */}
                          <td className="px-3.5 py-3">
                            {ev.verificationStatus === 'VERIFIED' && (
                              <Badge variant="emerald" className="gap-1 text-[10px]">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>On-Chain Confirmed</span>
                              </Badge>
                            )}
                            {ev.verificationStatus === 'TAMPERED' && (
                              <Badge className="bg-rose-600 text-white font-bold border-rose-700 gap-1 text-[10px]">
                                <ShieldAlert className="h-3 w-3 text-white" />
                                <span>TAMPERED</span>
                              </Badge>
                            )}
                            {ev.verificationStatus === 'PENDING' && (
                              <Badge variant="amber" className="gap-1 text-[10px]">
                                <Clock className="h-3 w-3" />
                                <span>Pending Anchoring</span>
                              </Badge>
                            )}
                            {ev.verificationStatus === 'FAILED' && (
                              <Badge variant="red" className="gap-1 text-[10px]">
                                <XCircle className="h-3 w-3" />
                                <span>Anchoring Failed</span>
                              </Badge>
                            )}
                            {ev.verificationStatus === 'UNAVAILABLE' && (
                              <Badge variant="outline" className="gap-1 text-[10px]">
                                <AlertCircle className="h-3 w-3 text-slate-500" />
                                <span>Node Offline</span>
                              </Badge>
                            )}
                            {(ev.verificationStatus === 'NOT_ANCHORED' || !ev.verificationStatus) && (
                              <Badge variant="outline" className="gap-1 text-[10px] text-slate-600 border-slate-300">
                                <XCircle className="h-3 w-3 text-slate-400" />
                                <span>Not Anchored</span>
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </Card>
      )}
    </DashboardLayout>
  );
}
