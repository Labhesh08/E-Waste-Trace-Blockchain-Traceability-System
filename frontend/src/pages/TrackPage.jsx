import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Search,
  QrCode,
  Laptop,
  Smartphone,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Copy,
  Camera,
  RefreshCw,
  Award,
  Cpu,
  Printer,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { QrScannerModal } from '../components/QrScannerModal';
import { CertificateView } from '../components/CertificateView';
import { api } from '../lib/api';

const PRD_STAGES = [
  { key: 'registered', label: 'Registration', actor: 'Consumer' },
  { key: 'pickup_requested', label: 'Pickup Request', actor: 'Consumer' },
  { key: 'collected', label: 'Collection', actor: 'Collector' },
  { key: 'in_transit', label: 'Transportation', actor: 'Transporter' },
  { key: 'received_by_recycler', label: 'Recycler Receipt', actor: 'Recycler' },
  { key: 'inspected', label: 'Inspection', actor: 'Recycler' },
  { key: 'dismantled', label: 'Dismantling', actor: 'Recycler' },
  { key: 'materials_recovered', label: 'Material Recovery', actor: 'Recycler' },
  { key: 'recycled', label: 'Recycling Completion', actor: 'Recycler' },
];

const STATUS_RANK = {
  registered: 0,
  pickup_requested: 1,
  assigned: 1,
  scheduled: 1,
  collected: 2,
  received_at_hub: 2,
  in_transit: 3,
  dispatched: 3,
  delivered: 3,
  received_by_recycler: 4,
  inspected: 5,
  dismantled: 6,
  materials_recovered: 7,
  recycled: 8,
};

function renderProofBadge(status) {
  switch (status) {
    case 'verified_on_chain':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5]">
          <CheckCircle2 className="h-3 w-3 text-[#087F8C]" />
          Verified On-Chain
        </span>
      );
    case 'historical_receipt_missing':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40">
          <AlertTriangle className="h-3 w-3 text-[#D99A25]" />
          Historical Receipt Missing
        </span>
      );
    case 'failed_on_chain':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FDF2F2] text-[#B94C45] border border-[#B94C45]/40">
          <AlertCircle className="h-3 w-3 text-[#B94C45]" />
          Failed On-Chain
        </span>
      );
    case 'rpc_unavailable':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300">
          <Clock className="h-3 w-3" />
          RPC Unavailable
        </span>
      );
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40">
          <Clock className="h-3 w-3" />
          Pending Anchor
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
          Not Submitted
        </span>
      );
  }
}

export function TrackPage() {
  const { publicToken: routeToken } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeToken = routeToken || searchParams.get('id') || searchParams.get('token') || '';
  const [searchInput, setSearchInput] = useState(activeToken);

  const [loading, setLoading] = useState(Boolean(activeToken));
  const [itemData, setItemData] = useState(null);
  const [apiError, setApiError] = useState(null);

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCertOpen, setIsCertOpen] = useState(false);
  const [copiedHash, setCopiedHash] = useState(null);
  const [expandedEventId, setExpandedEventId] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchDevicePassport() {
      if (!activeToken) {
        setLoading(false);
        setItemData(null);
        setApiError(null);
        setSearchInput('');
        return;
      }

      setLoading(true);
      setApiError(null);
      setSearchInput(activeToken);

      try {
        const res = await api.get(`/public/tracking/${encodeURIComponent(activeToken)}`);
        if (res.data.success && isMounted) {
          setItemData(res.data);
          setLoading(false);
        }
      } catch (err) {
        if (!isMounted) return;
        setLoading(false);
        setItemData(null);
        const msg = err.response?.data?.message || `No e-waste record found for identifier: ${activeToken}`;
        setApiError(msg);
      }
    }

    fetchDevicePassport();
    return () => {
      isMounted = false;
    };
  }, [activeToken]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    const clean = searchInput.trim();
    if (clean.startsWith('trk_')) {
      navigate(`/track/${encodeURIComponent(clean)}`);
    } else {
      setSearchParams({ id: clean });
    }
  };

  const handleScanSuccess = (decodedToken) => {
    setIsScannerOpen(false);
    if (decodedToken.startsWith('trk_')) {
      navigate(`/track/${encodeURIComponent(decodedToken)}`);
    } else {
      setSearchParams({ id: decodedToken });
    }
  };

  const copyToClipboard = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedHash(key);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  const summary = itemData?.blockchainSummary || {};
  const currentRank = STATUS_RANK[itemData?.item?.currentStatus] ?? 0;
  const events = itemData?.events || [];

  const terminalEvent = events.find((e) => e.newStatus === 'recycled') || null;

  let summaryBadgeVariant = 'default';
  let summaryHeadline = 'No on-chain receipts verified';
  if ((summary.failedOnChain || 0) > 0) {
    summaryBadgeVariant = 'rose';
    summaryHeadline = `${summary.failedOnChain} failed receipt(s) detected`;
  } else if ((summary.rpcUnavailable || 0) > 0 && (summary.verifiedOnChain || 0) === 0) {
    summaryBadgeVariant = 'default';
    summaryHeadline = 'Blockchain RPC currently unavailable';
  } else if ((summary.verifiedOnChain || 0) > 0 && (summary.historicalReceiptMissing || 0) === 0) {
    summaryBadgeVariant = 'teal';
    summaryHeadline = `${summary.verifiedOnChain} of ${summary.totalMilestones || events.length} event(s) verified on-chain`;
  } else if ((summary.verifiedOnChain || 0) > 0 && (summary.historicalReceiptMissing || 0) > 0) {
    summaryBadgeVariant = 'amber';
    summaryHeadline = `${summary.verifiedOnChain} verified on-chain · ${summary.historicalReceiptMissing} historical receipt(s) missing`;
  } else if ((summary.historicalReceiptMissing || 0) > 0) {
    summaryBadgeVariant = 'amber';
    summaryHeadline = `${summary.historicalReceiptMissing} historical receipt(s) missing on active chain`;
  }

  return (
    <div className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full space-y-6">
      {/* Header & Search */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <Badge variant="teal" className="gap-1.5">
          <QrCode className="h-3.5 w-3.5" />
          <span>Public Zero-PII Device Passport</span>
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#164E57] tracking-tight">
          Device Passport &amp; Integrity Lookup
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          Enter a public tracking token or scan a device QR code. Personal data, addresses, serial numbers, and private evidence are excluded.
        </p>

        <form onSubmit={handleSearchSubmit} className="pt-2 flex flex-col sm:flex-row gap-2 max-w-xl mx-auto">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="EW-2026-... or trk_ token"
              className="w-full pl-10 pr-4 py-2 rounded-lg bg-white border border-slate-300 text-[#172033] placeholder:text-slate-400 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#087F8C] font-mono shadow-xs"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold"
            >
              <Camera className="h-4 w-4 text-[#087F8C]" />
              <span>Scan QR</span>
            </Button>
            <Button type="submit" variant="default" size="sm" className="font-semibold">
              Search
            </Button>
          </div>
        </form>
      </div>

      {/* States */}
      {loading ? (
        <Card className="bg-white border-slate-200 p-12 text-center space-y-3 shadow-xs">
          <RefreshCw className="h-8 w-8 text-[#087F8C] animate-spin mx-auto" />
          <h3 className="text-sm font-bold text-[#172033]">Loading Device Passport...</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Querying operational milestones and live on-chain transaction receipts.
          </p>
        </Card>
      ) : apiError ? (
        <Card className="bg-white border-rose-200 p-8 text-center space-y-4 shadow-xs max-w-lg mx-auto">
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl w-12 h-12 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#172033]">Record Not Found</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">{apiError}</p>
          </div>
          <div className="pt-2 flex justify-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsScannerOpen(true)} className="gap-1.5">
              <Camera className="h-3.5 w-3.5 text-[#087F8C]" />
              <span>Scan Another QR</span>
            </Button>
            <Link to="/">
              <Button variant="default" size="sm">Return Home</Button>
            </Link>
          </div>
        </Card>
      ) : itemData && itemData.item ? (
        <div className="space-y-6">
          {/* Device Header & Safe Metadata */}
          <Card className="bg-white border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="bg-[#164E57] text-[#F1F0EB] px-6 py-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-md bg-white/10 text-[#89D0D7] border border-white/15">
                    {itemData.item.deviceCategory === 'laptop' ? (
                      <Laptop className="h-6 w-6" />
                    ) : (
                      <Smartphone className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#89D0D7]">
                      {itemData.item.trackingReference}
                    </p>
                    <h2 className="font-heading text-xl font-bold text-white leading-tight mt-0.5">
                      {itemData.item.brand} {itemData.item.model || ''}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="teal" className="capitalize text-xs font-semibold px-3 py-1 bg-[#087F8C] text-white border-transparent">
                    {itemData.item.currentStatus ? itemData.item.currentStatus.replace(/_/g, ' ') : 'Registered'}
                  </Badge>
                  <Button
                    onClick={() => copyToClipboard(itemData.item.trackingReference, 'ref')}
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 border-white/30 bg-transparent text-[#F1F0EB] hover:bg-white/10 hover:text-white gap-1.5 text-xs"
                  >
                    {copiedHash === 'ref' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedHash === 'ref' ? 'Copied' : 'Copy ID'}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* Flat Typographic Spec Strip (no nested box soup) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-5 border-b border-slate-200 text-xs">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Category</span>
                  <span className="font-semibold text-slate-900 capitalize text-sm mt-0.5 block">
                    {itemData.item.deviceCategory?.replace('_', ' ')}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Condition</span>
                  <span className="font-semibold text-slate-900 capitalize text-sm mt-0.5 block">
                    {itemData.item.condition?.replace(/_/g, ' ')}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Approx. Weight</span>
                  <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                    {itemData.item.approximateWeightGrams ? `${itemData.item.approximateWeightGrams} g` : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Registered</span>
                  <span className="font-semibold text-slate-900 text-sm mt-0.5 block">
                    {itemData.item.registeredAt ? new Date(itemData.item.registeredAt).toLocaleDateString() : '—'}
                  </span>
                </div>
              </div>

              {/* Honest Live Blockchain Proof Summary */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-slate-200">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#087F8C] shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#164E57]">
                      Blockchain Proof Verification
                    </span>
                    <Badge variant={summaryBadgeVariant} className="font-mono text-[10px]">
                      {summaryHeadline}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-600 max-w-2xl leading-relaxed">
                    Each event digest is checked directly against live receipts on the configured EVM network. A confirmed receipt verifies data integrity at anchoring time; it <strong>cannot</strong> independently prove that a physical pickup, transport, or recycling action occurred.
                  </p>
                </div>
                <div className="flex gap-3 text-[11px] font-mono text-slate-600 shrink-0">
                  <span>Verified: <strong className="text-[#087F8C]">{summary.verifiedOnChain ?? 0}</strong></span>
                  <span>Missing: <strong className="text-[#9A6E14]">{summary.historicalReceiptMissing ?? 0}</strong></span>
                  <span>Pending: <strong>{summary.pending ?? 0}</strong></span>
                </div>
              </div>

              {/* 9-Stage Progress Rail (matches docs/PRD.md & real lifecycle state machine) */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Lifecycle Progress (9 Operational Stages)
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                  {PRD_STAGES.map((stage, idx) => {
                    const done = idx <= currentRank;
                    const active = idx === currentRank;
                    return (
                      <div
                        key={stage.key}
                        className={`px-2 py-2 rounded border text-center transition-colors ${
                          active
                            ? 'bg-[#164E57] text-white border-[#164E57]'
                            : done
                            ? 'bg-[#E4F1F2] text-[#164E57] border-[#9ED0D5]'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                      >
                        <span className="font-mono text-[9px] block opacity-80">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-[10px] font-semibold leading-tight block mt-0.5">
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Chronological Recorded Custody Timeline */}
              <div className="pt-2 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                  Recorded Custody Events ({events.length})
                </h3>
                {events.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No custody events recorded yet.</p>
                ) : (
                  <ol className="relative border-l border-slate-200 ml-2.5 space-y-5 pl-6">
                    {events.map((ev) => {
                      const isExpanded = expandedEventId === ev.id;
                      return (
                        <li key={ev.id} className="relative">
                          <span
                            className={`absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 ${
                              ev.liveVerificationStatus === 'verified_on_chain'
                                ? 'bg-[#087F8C] border-[#164E57]'
                                : ev.liveVerificationStatus === 'historical_receipt_missing'
                                ? 'bg-[#D99A25] border-[#9A6E14]'
                                : ev.liveVerificationStatus === 'failed_on_chain'
                                ? 'bg-[#B94C45] border-[#B94C45]'
                                : 'bg-white border-slate-400'
                            }`}
                          />
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {ev.eventType.replace(/_/g, ' ')}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500">
                                  → {ev.newStatus}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-0.5">{ev.eventDescription}</p>
                              <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-3">
                                <span>{new Date(ev.occurredAt).toLocaleString()}</span>
                                <span>Location: {ev.locationDescription}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {renderProofBadge(ev.liveVerificationStatus)}
                              <button
                                type="button"
                                onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                                className="text-[11px] font-medium text-[#087F8C] hover:text-[#164E57] flex items-center gap-0.5"
                              >
                                {isExpanded ? 'Hide' : 'Proof'}
                                {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-2.5 p-3 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700 space-y-1.5 break-all">
                              <div>
                                <span className="text-slate-400 mr-1.5">Data Hash (SHA-256):</span>
                                {ev.dataHash || '—'}
                              </div>
                              <div>
                                <span className="text-slate-400 mr-1.5">Transaction Hash:</span>
                                {ev.blockchainTransactionHash || 'Not submitted'}
                              </div>
                              <div>
                                <span className="text-slate-400 mr-1.5">Live Block:</span>
                                {ev.liveBlockNumber != null ? `#${ev.liveBlockNumber}` : 'Unavailable on active chain'}
                                {ev.liveContractMatch === false && (
                                  <span className="ml-2 text-[#B94C45] font-semibold">Contract mismatch!</span>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Material Recovery Fractions */}
              {itemData.materialYields && itemData.materialYields.length > 0 && (
                <div className="pt-4 border-t border-slate-200">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Cpu className="h-4 w-4 text-[#087F8C]" />
                    <span>Recorded Material Recovery Fractions</span>
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {itemData.materialYields.map((y, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-2.5 border border-slate-200 rounded bg-[#F8FAFC]">
                        <span className="capitalize font-medium text-slate-800 text-xs">{y.materialType}</span>
                        <span className="font-mono text-[#087F8C] font-bold text-xs">{y.quantityGrams} g</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2">
                    CO&#8322; offset estimate is not currently calculated; no unverified emission factors are applied.
                  </p>
                </div>
              )}

              {/* Platform Recycling Certificate Section */}
              {itemData.certificate && (
                <div className="p-4 rounded-lg bg-[#E4F1F2] border border-[#9ED0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[#164E57] font-bold text-sm">
                      <Award className="h-5 w-5 text-[#087F8C]" />
                      <span>Platform Recycling Certificate Recorded</span>
                      <Badge variant="teal" className="font-mono text-[10px] bg-white text-[#164E57] border-[#9ED0D5]">
                        {itemData.certificate.certificateNumber}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-700">
                      Facility: <span className="font-semibold">{itemData.certificate.recyclerFacility}</span>
                      {' · '}Not a government or regulatory certification.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsCertOpen(true)}
                    className="bg-[#164E57] hover:bg-[#087F8C] text-white text-xs gap-1.5 shrink-0"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>View / Print PDF</span>
                  </Button>
                </div>
              )}

              {/* Privacy Notice */}
              <div className="text-[11px] text-slate-500 flex items-start gap-2 pt-2 border-t border-slate-100">
                <ShieldCheck className="h-4 w-4 text-[#087F8C] shrink-0 mt-0.5" />
                <span>
                  Public tracking excludes owner names, contact details, pickup addresses, hardware serial numbers, and private evidence files.
                </span>
              </div>

              {/* Bottom Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsScannerOpen(true)}
                  className="w-full sm:w-auto gap-2 border-slate-300 font-medium"
                >
                  <QrCode className="h-4 w-4 text-[#087F8C]" />
                  <span>Scan Another Device QR</span>
                </Button>

                <Link to="/" className="w-full sm:w-auto">
                  <Button variant="default" size="sm" className="w-full sm:w-auto font-semibold">
                    Back to Portal
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="mx-auto max-w-lg border-slate-200 bg-white p-8 text-center shadow-xs">
          <Search className="mx-auto h-7 w-7 text-[#087F8C]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#164E57]">Enter a tracking code or public token</h2>
          <p className="mt-2 text-xs leading-5 text-[#64748B]">
            The public page only shows records associated with a valid, active tracking identifier.
          </p>
        </Card>
      )}

      {/* Printable Recycling Certificate Modal */}
      {isCertOpen && itemData?.certificate && (
        <CertificateView
          asModal
          certificate={itemData.certificate}
          device={itemData.item}
          materialYields={itemData.materialYields || []}
          blockchain={{
            liveVerificationStatus: terminalEvent?.liveVerificationStatus || 'not_submitted',
            blockchainTransactionHash: terminalEvent?.blockchainTransactionHash || null,
            liveBlockNumber: terminalEvent?.liveBlockNumber ?? null,
          }}
          onClose={() => setIsCertOpen(false)}
        />
      )}

      {/* QR Scanner Modal */}
      {isScannerOpen && (
        <QrScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onScanSuccess={handleScanSuccess}
        />
      )}
    </div>
  );
}
