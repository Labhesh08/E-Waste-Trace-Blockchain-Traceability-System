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
  Server,
  Users,
  Building2,
  Plus,
  Search,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { api } from '../lib/api';

function renderLiveProofBadge(tx) {
  const live = tx.liveVerificationStatus;
  if (live === 'verified_on_chain') {
    return (
      <Badge variant="teal">
        {tx.liveContractMatch === false ? 'VERIFIED (CONTRACT MISMATCH)' : 'VERIFIED ON-CHAIN'}
      </Badge>
    );
  }
  if (live === 'historical_receipt_missing') {
    return (
      <Badge variant="amber" title="Database recorded a hash, but no receipt exists on the currently active chain.">
        HISTORICAL (MISSING ON CHAIN)
      </Badge>
    );
  }
  if (live === 'failed_on_chain') {
    return <Badge variant="red">FAILED ON-CHAIN</Badge>;
  }
  if (live === 'rpc_unavailable') {
    return <Badge variant="slate">RPC UNAVAILABLE</Badge>;
  }
  if (tx.transaction_status === 'pending') {
    return <Badge variant="amber">PENDING</Badge>;
  }
  if (tx.transaction_status === 'failed') {
    return <Badge variant="red">FAILED</Badge>;
  }
  return <Badge variant="slate">NOT SUBMITTED</Badge>;
}

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('proofs'); // 'proofs' | 'users' | 'organizations'

  // Blockchain state
  const [blockchainStatus, setBlockchainStatus] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [verificationSummary, setVerificationSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [retryingId, setRetryingId] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [copiedHash, setCopiedHash] = useState(null);

  // Users state
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'collector',
    city: '',
    collectionCenterId: '',
    recyclerId: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);

  // Organizations state
  const [collectionCenters, setCollectionCenters] = useState([]);
  const [recyclers, setRecyclers] = useState([]);
  const [orgsLoading, setOrgsLoading] = useState(false);
  const [orgsError, setOrgsError] = useState(null);
  const [showCreateOrg, setShowCreateOrg] = useState(false);
  const [newOrg, setNewOrg] = useState({
    type: 'collection_center',
    name: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    reference: '',
  });
  const [creatingOrg, setCreatingOrg] = useState(false);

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
        setVerificationSummary(res.data.verificationSummary || null);
      }
    } catch (err) {
      console.error('Failed to load blockchain transactions:', err);
      setError(err.message || 'Failed to load transaction audit trail.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  const fetchOrganizations = useCallback(async () => {
    setOrgsLoading(true);
    setOrgsError(null);
    try {
      const res = await api.get('/admin/organizations');
      if (res.data.success) {
        setCollectionCenters(res.data.collectionCenters || []);
        setRecyclers(res.data.recyclers || []);
      }
    } catch (err) {
      setOrgsError(err.response?.data?.message || err.message || 'Failed to load organizations.');
    } finally {
      setOrgsLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const params = {};
      if (userSearch.trim()) params.search = userSearch.trim();
      if (userRoleFilter) params.role = userRoleFilter;
      const res = await api.get('/admin/users', { params });
      if (res.data.success) {
        setUsers(res.data.users || []);
      }
    } catch (err) {
      setUsersError(err.response?.data?.message || err.message || 'Failed to load users.');
    } finally {
      setUsersLoading(false);
    }
  }, [userSearch, userRoleFilter]);

  useEffect(() => {
    fetchBlockchainStatus();
    fetchTransactions();
  }, [fetchBlockchainStatus, fetchTransactions]);

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
      fetchOrganizations();
    } else if (activeTab === 'organizations') {
      fetchOrganizations();
    }
  }, [activeTab, fetchUsers, fetchOrganizations]);

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const handleRetryAnchor = async (journeyEventId) => {
    setRetryingId(journeyEventId);
    setActionMessage(null);
    try {
      const res = await api.post(`/blockchain/events/${journeyEventId}/submit`);
      if (res.data.success) {
        setActionMessage({
          type: 'success',
          text: `Event anchored. Tx Hash: ${res.data.result?.transactionHash || 'Confirmed'}`,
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

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreatingUser(true);
    setActionMessage(null);
    try {
      const payload = {
        fullName: newUser.fullName,
        email: newUser.email,
        password: newUser.password,
        role: newUser.role,
        city: newUser.city || null,
        collectionCenterId: newUser.collectionCenterId || null,
        recyclerId: newUser.recyclerId || null,
      };
      const res = await api.post('/admin/users', payload);
      if (res.data.success) {
        setActionMessage({
          type: 'success',
          text: `Created ${res.data.user.role} account for ${res.data.user.email}.`,
        });
        setNewUser({
          fullName: '',
          email: '',
          password: '',
          role: 'collector',
          city: '',
          collectionCenterId: '',
          recyclerId: '',
        });
        setShowCreateUser(false);
        fetchUsers();
      }
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Could not create user account.',
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleUserStatus = async (user) => {
    setTogglingUserId(user.id);
    setActionMessage(null);
    try {
      const res = await api.patch(`/admin/users/${user.id}/status`, { isActive: !user.is_active });
      if (res.data.success) {
        setActionMessage({
          type: 'success',
          text: `Account ${res.data.user.email} is now ${res.data.user.is_active ? 'active' : 'deactivated'}.`,
        });
        fetchUsers();
      }
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to update account status.',
      });
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setCreatingOrg(true);
    setActionMessage(null);
    try {
      const res = await api.post('/admin/organizations', newOrg);
      if (res.data.success) {
        setActionMessage({
          type: 'success',
          text: `Created ${newOrg.type === 'collection_center' ? 'collection center' : 'recycling facility'}: ${newOrg.name}.`,
        });
        setNewOrg({
          type: 'collection_center',
          name: '',
          address: '',
          city: '',
          state: '',
          postalCode: '',
          reference: '',
        });
        setShowCreateOrg(false);
        fetchOrganizations();
      }
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Could not create organization.',
      });
    } finally {
      setCreatingOrg(false);
    }
  };

  const bStatus = blockchainStatus?.blockchain;
  const metrics = blockchainStatus?.metrics || null;

  return (
    <DashboardLayout
      currentRole="admin"
      title="Platform Governance & Blockchain Observability"
      subtitle="Live on-chain receipt verification, operational accounts, and facility onboarding."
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
              if (activeTab === 'users') fetchUsers();
              if (activeTab === 'organizations') fetchOrganizations();
            }}
            className="h-8 text-xs border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-700 gap-1.5"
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
              : 'border-[#B94C45]/40 bg-[#FDF2F2] text-[#B94C45]'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-[#9EDDE3] shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[#B94C45] shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button type="button" onClick={() => setActionMessage(null)} className="opacity-70 hover:opacity-100">
            ×
          </button>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {[
          { id: 'proofs', label: 'Blockchain Proofs', icon: ShieldCheck },
          { id: 'users', label: 'Users & Access', icon: Users },
          { id: 'organizations', label: 'Organizations', icon: Building2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                isActive
                  ? 'border-[#087F8C] text-[#164E57]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BLOCKCHAIN PROOFS */}
      {activeTab === 'proofs' && (
        <div className="space-y-5">
          {/* Contract & Network Identity Header */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5] shrink-0">
                  <Server className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm sm:text-base">EWasteTracker.sol</span>
                    <Badge variant={bStatus?.isContractDeployed ? 'teal' : 'amber'}>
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
                  <span className="text-[10px] uppercase text-slate-400 block">Signer</span>
                  <span className="font-semibold text-slate-600">{bStatus?.canSubmitTransactions ? 'Write enabled' : 'Read-only / offline'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Honest Live Verification Metrics Strip */}
          <div className="border-y border-[#CBD5E1] py-3.5 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x divide-[#CBD5E1]">
            <div className="lg:pr-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B] block">Total DB Records</span>
              <div className="font-heading text-2xl font-bold text-[#164E57] tabular-nums mt-0.5">{metrics?.totalProofs ?? '—'}</div>
              <span className="text-[11px] text-slate-500">Stored proof rows</span>
            </div>

            <div className="lg:px-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">Verified On-Chain</span>
              <div className="font-heading text-2xl font-bold text-[#087F8C] tabular-nums mt-0.5">
                {verificationSummary ? verificationSummary.verifiedOnChain : '—'}
              </div>
              <span className="text-[11px] text-slate-500">Live receipt found (page)</span>
            </div>

            <div className="lg:px-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9A6E14] block">Historical Missing</span>
              <div className="font-heading text-2xl font-bold text-[#D99A25] tabular-nums mt-0.5">
                {verificationSummary ? verificationSummary.historicalReceiptMissing : '—'}
              </div>
              <span className="text-[11px] text-slate-500">No receipt on active chain</span>
            </div>

            <div className="lg:pl-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#B94C45] block">Pending / Failed</span>
              <div className="font-heading text-2xl font-bold text-[#B94C45] tabular-nums mt-0.5">
                {metrics ? (metrics.pending || 0) + (metrics.failed || 0) : '—'}
              </div>
              <span className="text-[11px] text-slate-500">
                {metrics ? `${metrics.pending} pending, ${metrics.failed} failed` : 'Outbox review queue'}
              </span>
            </div>
          </div>

          {verificationSummary && verificationSummary.historicalReceiptMissing > 0 && (
            <div className="rounded-lg border border-[#D99A25]/40 bg-[#FEF9EC] px-4 py-3 text-xs text-[#78540D]">
              <strong>Local chain note:</strong> {verificationSummary.historicalReceiptMissing} database record(s) on this page reference transactions that are not present on the currently active local RPC chain. Ephemeral local Hardhat restarts wipe previous block history; those rows are shown as <em>Historical (Missing on Chain)</em> instead of falsely verified.
            </div>
          )}

          {/* Transactions Table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#087F8C]" />
                <h2 className="text-lg font-bold text-slate-900">Cryptographic Transaction Proofs</h2>
              </div>

              <div className="flex items-center gap-1.5 text-xs bg-slate-100 p-1 rounded-lg border border-slate-200">
                {['all', 'confirmed', 'pending', 'failed'].map((st) => (
                  <button
                    key={st}
                    type="button"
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
                  <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-[#087F8C]" />
                  <span>Verifying on-chain receipts...</span>
                </div>
              ) : error ? (
                <div className="p-6 text-center text-[#B94C45] text-xs">
                  <AlertTriangle className="h-6 w-6 text-[#B94C45] mx-auto mb-2" />
                  <span>{error}</span>
                </div>
              ) : transactions.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-xs">
                  <ShieldCheck className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                  <p className="font-semibold text-slate-800">No Transactions in this Status</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Journey events are queued through the durable outbox as devices move through collection and recycling.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                      <tr>
                        <th className="p-3.5">Live Verification</th>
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
                        <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3.5 space-y-1">
                            <div>{renderLiveProofBadge(tx)}</div>
                            <div className="text-[10px] text-slate-400 font-mono">DB: {tx.transaction_status}</div>
                          </td>
                          <td className="p-3.5">
                            <span className="font-mono font-bold text-[#164E57] block">{tx.waste_code || 'N/A'}</span>
                            <span className="text-[11px] text-slate-500">{tx.brand} {tx.model}</span>
                          </td>
                          <td className="p-3.5">
                            <span className="font-semibold text-slate-900 block">{tx.event_type}</span>
                            <span className="text-[11px] text-slate-500">→ {tx.new_status}</span>
                          </td>
                          <td className="p-3.5 font-mono text-[#164E57] font-semibold">
                            {tx.liveBlockNumber != null
                              ? `#${tx.liveBlockNumber}`
                              : tx.block_number
                              ? `#${tx.block_number} (DB)`
                              : 'Pending'}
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
                                className="h-7 text-[11px] border-slate-300 bg-white hover:bg-slate-100 text-slate-700 gap-1"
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
        </div>
      )}

      {/* TAB 2: USERS & ACCESS */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#087F8C]"
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#087F8C]"
              >
                <option value="">All roles</option>
                <option value="customer">Customer</option>
                <option value="collector">Collector</option>
                <option value="transporter">Transporter</option>
                <option value="recycler">Recycler</option>
                <option value="authority">Authority</option>
                <option value="admin">Admin</option>
              </select>
              <Button size="sm" variant="outline" onClick={fetchUsers} className="h-8 text-xs">
                Filter
              </Button>
            </div>

            <Button
              size="sm"
              onClick={() => setShowCreateUser((v) => !v)}
              className="bg-[#087F8C] hover:bg-[#164E57] text-white text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreateUser ? 'Close Form' : 'Provision Account'}</span>
            </Button>
          </div>

          {showCreateUser && (
            <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Temporary Password (min 8 chars)</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="collector">Collector</option>
                  <option value="transporter">Transporter</option>
                  <option value="recycler">Recycler</option>
                  <option value="authority">Authority</option>
                  <option value="customer">Customer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Collection Center (optional)</label>
                <select
                  value={newUser.collectionCenterId}
                  onChange={(e) => setNewUser({ ...newUser, collectionCenterId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="">None</option>
                  {collectionCenters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Recycling Facility (optional)</label>
                <select
                  value={newUser.recyclerId}
                  onChange={(e) => setNewUser({ ...newUser, recyclerId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="">None</option>
                  {recyclers.map((r) => (
                    <option key={r.id} value={r.id}>{r.organization_name}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 flex justify-end">
                <Button type="submit" size="sm" disabled={creatingUser} className="bg-[#087F8C] hover:bg-[#164E57] text-white">
                  {creatingUser ? 'Creating...' : 'Create Account'}
                </Button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            {usersLoading ? (
              <div className="p-10 text-center text-xs text-slate-500">Loading accounts...</div>
            ) : usersError ? (
              <div className="p-6 text-center text-xs text-[#B94C45]">{usersError}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                    <tr>
                      <th className="p-3.5">User</th>
                      <th className="p-3.5">Role</th>
                      <th className="p-3.5">Organization</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Created</th>
                      <th className="p-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-900">{u.full_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{u.email}</div>
                        </td>
                        <td className="p-3.5 capitalize font-medium text-[#164E57]">{u.role}</td>
                        <td className="p-3.5 text-slate-600">{u.recycler_name || u.collection_center_name || '—'}</td>
                        <td className="p-3.5">
                          <Badge variant={u.is_active ? 'teal' : 'slate'}>
                            {u.is_active ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </td>
                        <td className="p-3.5 text-slate-500 whitespace-nowrap">
                          {new Date(u.created_at).toLocaleDateString()}
                        </td>
                        <td className="p-3.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={togglingUserId === u.id}
                            onClick={() => handleToggleUserStatus(u)}
                            className="h-7 text-[11px]"
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ORGANIZATIONS */}
      {activeTab === 'organizations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600">
              Platform-managed collection centers and recycling facilities. Verification status reflects internal onboarding state only, not regulatory approval.
            </p>
            <Button
              size="sm"
              onClick={() => setShowCreateOrg((v) => !v)}
              className="bg-[#087F8C] hover:bg-[#164E57] text-white text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreateOrg ? 'Close Form' : 'Add Organization'}</span>
            </Button>
          </div>

          {showCreateOrg && (
            <form onSubmit={handleCreateOrg} className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Type</label>
                <select
                  value={newOrg.type}
                  onChange={(e) => setNewOrg({ ...newOrg, type: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="collection_center">Collection Center</option>
                  <option value="recycler">Recycling Facility</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Organization Name</label>
                <input
                  required
                  value={newOrg.name}
                  onChange={(e) => setNewOrg({ ...newOrg, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Address</label>
                <input
                  required
                  value={newOrg.address}
                  onChange={(e) => setNewOrg({ ...newOrg, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              {newOrg.type === 'collection_center' ? (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">City</label>
                    <input
                      required
                      value={newOrg.city}
                      onChange={(e) => setNewOrg({ ...newOrg, city: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">State</label>
                    <input
                      required
                      value={newOrg.state}
                      onChange={(e) => setNewOrg({ ...newOrg, state: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Postal Code</label>
                    <input
                      required
                      value={newOrg.postalCode}
                      onChange={(e) => setNewOrg({ ...newOrg, postalCode: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </>
              ) : (
                <div className="md:col-span-3">
                  <label className="block font-medium text-slate-700 mb-1">Internal Reference Code (optional)</label>
                  <input
                    value={newOrg.reference}
                    onChange={(e) => setNewOrg({ ...newOrg, reference: e.target.value })}
                    placeholder="Auto-generated if omitted"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              )}
              <div className="md:col-span-3 flex justify-end">
                <Button type="submit" size="sm" disabled={creatingOrg} className="bg-[#087F8C] hover:bg-[#164E57] text-white">
                  {creatingOrg ? 'Saving...' : 'Create Organization'}
                </Button>
              </div>
            </form>
          )}

          {orgsLoading ? (
            <div className="p-10 text-center text-xs text-slate-500">Loading organizations...</div>
          ) : orgsError ? (
            <div className="p-6 text-center text-xs text-[#B94C45]">{orgsError}</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  Collection Centers ({collectionCenters.length})
                </div>
                <ul className="divide-y divide-slate-100 text-xs">
                  {collectionCenters.length === 0 ? (
                    <li className="p-4 text-slate-500">No collection centers registered yet.</li>
                  ) : (
                    collectionCenters.map((c) => (
                      <li key={c.id} className="p-3.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{c.name}</div>
                          <div className="text-[11px] text-slate-500">{c.address}, {c.city}, {c.state} {c.postal_code}</div>
                        </div>
                        <Badge variant={c.is_active ? 'teal' : 'slate'}>{c.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  Recycling Facilities ({recyclers.length})
                </div>
                <ul className="divide-y divide-slate-100 text-xs">
                  {recyclers.length === 0 ? (
                    <li className="p-4 text-slate-500">No recycling facilities registered yet.</li>
                  ) : (
                    recyclers.map((r) => (
                      <li key={r.id} className="p-3.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{r.organization_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{r.registration_or_license_reference}</div>
                          <div className="text-[11px] text-slate-500">{r.address}</div>
                        </div>
                        <Badge variant={r.verification_status === 'verified' ? 'teal' : 'amber'}>
                          {(r.verification_status || 'pending').toUpperCase()}
                        </Badge>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}

export default AdminDashboard;
