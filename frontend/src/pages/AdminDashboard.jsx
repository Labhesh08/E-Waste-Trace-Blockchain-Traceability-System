import React, { useState, useEffect, useCallback } from 'react';
import { 
  ShieldCheck, 
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  Radio,
  Server
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { api } from '../lib/api';

export function AdminDashboard() {
  const [blockchainStatus, setBlockchainStatus] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [retryingId, setRetryingId] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [copiedHash, setCopiedHash] = useState(null);

  // 1. Fetch live blockchain node status & metrics
  const fetchBlockchainStatus = useCallback(async () => {
    try {
      const res = await api.get('/blockchain/status');
      if (res.data.success) {
        setBlockchainStatus(res.data);
      }
    } catch (err) {
      console.warn('Could not fetch blockchain status:', err.message);
    }
  }, []);

  // 2. Fetch on-chain transaction records from database
  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }
      const res = await api.get('/blockchain/transactions', { params });
      if (res.data.success) {
        setTransactions(res.data.transactions || []);
      }
    } catch (err) {
      console.error('Failed to load blockchain transactions:', err);
      setError(err.message || 'Failed to load transaction audit trail.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchBlockchainStatus();
    fetchTransactions();
  }, [fetchBlockchainStatus, fetchTransactions]);

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  // 3. Admin Retry Trigger for a specific proof
  const handleRetryAnchor = async (journeyEventId) => {
    setRetryingId(journeyEventId);
    setActionMessage(null);
    try {
      const res = await api.post(`/blockchain/events/${journeyEventId}/submit`);
      if (res.data.success) {
        setActionMessage({
          type: 'success',
          text: `Event successfully anchored! Tx Hash: ${res.data.result?.transactionHash || 'Confirmed'}`,
        });
        fetchBlockchainStatus();
        fetchTransactions();
      } else {
        setActionMessage({
          type: 'error',
          text: res.data.message || 'Retry failed to anchor on-chain.',
        });
      }
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err.message || 'Anchor retry request failed.',
      });
    } finally {
      setRetryingId(null);
    }
  };

  const bStatus = blockchainStatus?.blockchain;
  const metrics = blockchainStatus?.metrics || null;

  return (
    <DashboardLayout
      currentRole="admin"
      title="Platform Governance & Blockchain Observability"
      subtitle="Configured EVM contract status and database-backed proof records."
      actions={
        <div className="flex items-center gap-2">
          <Badge
            variant={bStatus?.isAvailable ? 'teal' : 'amber'}
            className="text-xs font-mono px-3 py-1.5 flex items-center gap-1.5"
          >
            <Radio className={`h-3 w-3 ${bStatus?.isAvailable ? 'text-[#087F8C]' : 'text-[#D99A25]'}`} />
            <span>
              {bStatus?.isAvailable
                ? `${bStatus?.networkName || 'Configured network'} (Chain ID: ${bStatus?.chainId ?? '—'})`
                : 'Blockchain RPC: Offline'}
            </span>
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              fetchBlockchainStatus();
              fetchTransactions();
            }}
            className="h-8 text-xs border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-300 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      }
    >
      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`rounded-xl border p-4 text-xs sm:text-sm flex items-center justify-between ${
            actionMessage.type === 'success'
              ? 'border-[#087F8C]/40 bg-[#164E57] text-[#E4F1F2]'
              : 'border-red-500/40 bg-red-950/70 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-[#9EDDE3] shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="opacity-70 hover:opacity-100">
            ×
          </button>
        </div>
      )}

      {/* Contract & Network Identity Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5] shrink-0">
              <Server className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900 text-sm sm:text-base">EWasteTracker.sol</span>
                <Badge variant={bStatus?.isContractDeployed ? 'purple' : 'amber'}>
                  {bStatus?.isContractDeployed ? 'Contract Deployed' : 'Pending Deployment'}
                </Badge>
                {bStatus?.isPaused && <Badge variant="red">PAUSED</Badge>}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mt-1 select-all break-all">
                <span>Address:</span>
                <span className="text-[#087F8C] font-semibold">{bStatus?.contractAddress || 'Not configured'}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(bStatus?.contractAddress || '')}
                  className="hover:text-slate-900"
                  title="Copy contract address"
                >
                  {copiedHash === bStatus?.contractAddress ? (
                    <Check className="h-3.5 w-3.5 text-[#087F8C]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 border-t md:border-t-0 border-slate-200 pt-3 md:pt-0">
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Block Height</span>
              <span className="font-mono font-bold text-slate-900">#{bStatus?.blockNumber ?? 'Unavailable'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Network</span>
              <span className="font-semibold text-slate-900 capitalize">{bStatus?.networkName || 'Unconfigured'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">State Engine</span>
              <span className="font-semibold text-slate-600">{bStatus?.canSubmitTransactions ? 'Write signer configured' : 'Read-only or unavailable'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Proof Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Proof Records</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">{metrics?.totalProofs ?? '—'}</div>
            <span className="text-xs text-slate-500">Database proof records</span>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Confirmed On-Chain</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#087F8C] mt-1">{metrics?.confirmed ?? '—'}</div>
            <span className="text-xs text-[#087F8C]">Records marked confirmed</span>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Pending Anchor</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">{metrics?.pending ?? '—'}</div>
            <span className="text-xs text-amber-600">Records marked pending</span>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Failed proof records</span>
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-1">{metrics?.failed ?? '—'}</div>
            <span className="text-xs text-slate-500">Review and retry require an operator</span>
          </CardContent>
        </Card>
      </div>

      {/* Live Blockchain Proof Transactions Table */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#087F8C]" />
            <h2 className="text-lg font-bold text-slate-900">Cryptographic Transaction Proofs</h2>
          </div>

          {/* Status Filter buttons */}
          <div className="flex items-center gap-1.5 text-xs bg-slate-100 p-1 rounded-lg border border-slate-200">
            {['all', 'confirmed', 'pending', 'failed'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded capitalize font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-[#087F8C] text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-purple-500" />
              <span>Querying on-chain transaction ledger...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-red-600 text-xs">
              <AlertTriangle className="h-6 w-6 text-red-500 mx-auto mb-2" />
              <span>{error}</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              <ShieldCheck className="h-8 w-8 text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-slate-800">No Transactions in this Status</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Journey events automatically anchor to the blockchain as devices move through collection and recycling.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                  <tr>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Waste Code / Device</th>
                    <th className="p-3.5">Event Type</th>
                    <th className="p-3.5">Block #</th>
                    <th className="p-3.5">Transaction Digest</th>
                    <th className="p-3.5">Recorded At</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50:bg-[#F8FAFC] transition-colors">
                      <td className="p-3.5">
                        <Badge
                          variant={
                            tx.transaction_status === 'confirmed'
                              ? 'emerald'
                              : tx.transaction_status === 'pending'
                              ? 'amber'
                              : 'red'
                          }
                        >
                          {tx.transaction_status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-amber-600 block">{tx.waste_code || 'N/A'}</span>
                        <span className="text-[11px] text-slate-500">{tx.brand} {tx.model}</span>
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-slate-900 block">{tx.event_type}</span>
                        <span className="text-[11px] text-slate-500">→ {tx.new_status}</span>
                      </td>
                      <td className="p-3.5 font-mono text-purple-600 font-semibold">
                        {tx.block_number ? `#${tx.block_number}` : 'Pending'}
                      </td>
                      <td className="p-3.5 font-mono text-slate-600 max-w-[200px] truncate">
                        {tx.transaction_hash ? (
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{tx.transaction_hash}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(tx.transaction_hash)}
                              className="hover:text-slate-900 shrink-0"
                            >
                              {copiedHash === tx.transaction_hash ? (
                                <Check className="h-3 w-3 text-[#087F8C]" />
                              ) : (
                                <Copy className="h-3 w-3 text-slate-400" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Awaiting submission</span>
                        )}
                      </td>
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        {new Date(tx.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5 text-right">
                        {tx.transaction_status !== 'confirmed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={retryingId === tx.journey_event_id}
                            onClick={() => handleRetryAnchor(tx.journey_event_id)}
                            className="h-7 text-[11px] border-slate-300 bg-white hover:bg-slate-100:bg-[#F8FAFC] text-slate-700 gap-1"
                          >
                            <RotateCcw className={`h-3 w-3 ${retryingId === tx.journey_event_id ? 'animate-spin' : ''}`} />
                            <span>Retry</span>
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default AdminDashboard;
