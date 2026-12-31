import React, { useState } from 'react';
import { 
  FilePlus, 
  CalendarClock, 
  Truck, 
  Send, 
  Building2, 
  Microscope, 
  Wrench, 
  Layers, 
  Award, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  ExternalLink,
  Copy,
  Check,
  AlertCircle
} from 'lucide-react';
import { LIFECYCLE_STAGES } from '../constants/lifecycleStages';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

const STAGE_ICONS = {
  1: FilePlus,
  2: CalendarClock,
  3: Truck,
  4: Send,
  5: Building2,
  6: Microscope,
  7: Wrench,
  8: Layers,
  9: Award,
};

const STAGE_ACTORS = {
  1: 'Consumer',
  2: 'Consumer',
  3: 'Collector',
  4: 'Transporter',
  5: 'Recycler',
  6: 'Recycler',
  7: 'Recycler',
  8: 'Recycler',
  9: 'Recycler / Public',
};

export function LifecycleTimeline({ currentStageId = 1, timelineEvents = [] }) {
  const [copiedTx, setCopiedTx] = useState(null);

  const copyToClipboard = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedTx(key);
      setTimeout(() => setCopiedTx(null), 2000);
    }
  };

  const getEventForStage = (stageId) => {
    return timelineEvents.find(e => e.stageId === stageId);
  };

  return (
    <div className="w-full space-y-6">
      
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#172033] uppercase tracking-wider flex items-center gap-2">
            <span>Circular Custody Lifecycle Trail</span>
            <span className="font-mono text-xs text-[#64748B] font-normal">
              (Stage {currentStageId} of {LIFECYCLE_STAGES.length})
            </span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Chronological chain-of-custody records and live on-chain receipt verification status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="emerald" className="text-xs py-0.5">
            {currentStageId >= LIFECYCLE_STAGES.length ? 'Lifecycle Complete' : 'In Progress'}
          </Badge>
        </div>
      </div>

      {/* Professional Vertical Timeline */}
      <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
        {LIFECYCLE_STAGES.map((stage) => {
          const Icon = STAGE_ICONS[stage.id] || CheckCircle2;
          const isCompleted = stage.id < currentStageId;
          const isCurrent = stage.id === currentStageId;
          const isPending = stage.id > currentStageId;
          const event = getEventForStage(stage.id);

          // Real live receipt verification — NEVER label verified merely because a hash exists
          const txHash = event?.tx || event?.blockchain_transaction_hash || null;
          const blockNumber = event?.liveBlockNumber ?? event?.block_number ?? event?.blockNumber ?? null;
          const liveStatus = event?.liveVerificationStatus || null;
          const isVerifiedOnChain = liveStatus === 'verified_on_chain';

          // Get Honest Status Label
          let statusBadge = (
            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-slate-200">
              Pending
            </span>
          );

          if (isCompleted || isCurrent) {
            if (liveStatus === 'verified_on_chain') {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5] flex items-center gap-1 font-mono">
                  <CheckCircle2 className="h-3 w-3 text-[#087F8C]" />
                  <span>Verified On-Chain</span>
                </span>
              );
            } else if (liveStatus === 'historical_receipt_missing') {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40 flex items-center gap-1 font-mono">
                  <AlertCircle className="h-3 w-3 text-[#D99A25]" />
                  <span>Historical (Missing on Chain)</span>
                </span>
              );
            } else if (liveStatus === 'failed_on_chain') {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FDF2F2] text-[#B94C45] border border-[#B94C45]/40 flex items-center gap-1 font-mono">
                  <AlertCircle className="h-3 w-3 text-[#B94C45]" />
                  <span>Failed On-Chain</span>
                </span>
              );
            } else if (liveStatus === 'rpc_unavailable') {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300 flex items-center gap-1 font-mono">
                  <Clock className="h-3 w-3" />
                  <span>RPC Unavailable</span>
                </span>
              );
            } else if (liveStatus === 'pending') {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40 flex items-center gap-1 font-mono">
                  <Clock className="h-3 w-3" />
                  <span>Pending Anchor</span>
                </span>
              );
            } else if (isCompleted) {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1 font-mono">
                  <CheckCircle2 className="h-3 w-3 text-slate-500" />
                  <span>Database Record</span>
                </span>
              );
            } else {
              statusBadge = (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1 font-mono">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600 animate-pulse"></span>
                  <span>Active Stage</span>
                </span>
              );
            }
          }

          return (
            <div key={stage.id} className="relative group">
              
              {/* Timeline Node Pip */}
              <div
                className={`absolute -left-6 sm:-left-8 top-1 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full border-2 transition-all ${
                  isCompleted
                    ? 'bg-[#087F8C] border-[#087F8C] text-white shadow-xs'
                    : isCurrent
                    ? 'bg-white border-[#087F8C] text-[#087F8C] ring-4 ring-emerald-50 font-bold'
                    : 'bg-white border-slate-300 text-slate-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <span className="text-[10px] font-bold">{stage.id}</span>
                )}
              </div>

              {/* Stage Card */}
              <div className={`rounded-xl border p-4 sm:p-5 transition-all ${
                isCurrent 
                  ? 'bg-white border-[#087F8C]/40 shadow-sm ring-1 ring-[#D1E7E9]'
                  : isCompleted
                  ? 'bg-white border-slate-200 hover'
                  : 'bg-[#F8FAFC] border-slate-200/80 opacity-80'
              }`}>
                {/* Stage Title & Status */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      isCompleted ? 'bg-[#E4F1F2] text-[#087F8C]' : isCurrent ? 'bg-[#E4F1F2] text-[#087F8C]' : 'bg-slate-100 text-slate-400'
                    }`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#64748B] uppercase tracking-wider">
                        Stage {stage.id} of {LIFECYCLE_STAGES.length}
                      </div>
                      <h4 className="text-sm sm:text-base font-bold text-[#172033] leading-tight">
                        {stage.name}
                      </h4>
                    </div>
                  </div>
                  <div>{statusBadge}</div>
                </div>

                {/* Objective Description */}
                <p className="text-xs text-[#64748B] leading-relaxed mt-2.5">
                  {stage.description}
                </p>

                {/* Event Details / Custody Evidence */}
                {(isCompleted || isCurrent) ? (
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#64748B]">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Responsible Stakeholder</span>
                        <span className="font-semibold text-[#172033]">
                          {event?.actor || STAGE_ACTORS[stage.id]}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Custody Location</span>
                        <span className="text-[#172033] font-medium">
                          {event?.location || 'Certified Operational Facility'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Timestamp</span>
                        <span className="text-[#172033] font-medium flex items-center gap-1 mt-0.5">
                          <Clock className="h-3 w-3 text-slate-400" />
                          <span>{event?.timestamp || new Date().toLocaleString()}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Verification Type</span>
                        <span className="font-mono text-slate-700">
                          {isVerifiedOnChain
                            ? 'Live On-Chain Receipt Verified'
                            : liveStatus === 'historical_receipt_missing'
                            ? 'Historical Hash (Missing on Active Chain)'
                            : liveStatus === 'failed_on_chain'
                            ? 'Transaction Reverted On-Chain'
                            : liveStatus === 'rpc_unavailable'
                            ? 'RPC Unavailable (Unverified)'
                            : liveStatus === 'pending'
                            ? 'Pending Outbox Submission'
                            : 'Database Record Only'}
                        </span>
                      </div>
                    </div>

                    {/* Blockchain Anchoring Reference */}
                    <div className="mt-2.5 p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
                      <div className="flex items-center gap-2 truncate flex-1">
                        <ShieldCheck className={`h-4 w-4 ${isVerifiedOnChain ? 'text-[#087F8C]' : liveStatus === 'historical_receipt_missing' ? 'text-[#D99A25]' : 'text-slate-500'} shrink-0`} />
                        {txHash ? (
                          <>
                            <span className="text-[#64748B]">Tx:</span>
                            <span className="font-semibold text-[#172033] truncate">{txHash}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(txHash, `tx-${stage.id}`)}
                              className="p-1 text-slate-400 hover:text-slate-700"
                              title="Copy Transaction Hash"
                            >
                              {copiedTx === `tx-${stage.id}` ? <Check className="h-3 w-3 text-[#087F8C]" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </>
                        ) : (
                          <span className="text-[#64748B]">Record Hash: <strong className="text-[#172033]">{event?.dataHash ? event.dataHash.substring(0, 20) + '...' : 'Recorded in Database'}</strong></span>
                        )}
                      </div>
                      <div className="text-[#64748B] font-semibold shrink-0">
                        {blockNumber != null ? `Block #${blockNumber}` : isVerifiedOnChain ? 'Verified' : 'No live receipt'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 text-[11px] text-[#64748B] italic">
                    Scheduled milestone. Custody proof will be committed upon physical handover verification.
                  </div>
                )}
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
}
