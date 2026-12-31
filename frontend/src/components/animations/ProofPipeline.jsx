import React, { useState } from 'react';

const STEPS = [
  {
    id: 'record',
    step: '01',
    title: 'Operational Event',
    code: 'POST /api/... -> journey_events',
    detail: 'Authorized action writes the device state transition and event metadata into PostgreSQL inside a single database transaction.',
  },
  {
    id: 'digest',
    step: '02',
    title: 'Canonical SHA-256 Digest',
    code: 'sha256(canonicalJson(event)) -> bytes32',
    detail: 'Keys are sorted deterministically and personal identifiers (names, phone, email, home address, serial numbers) are excluded before hashing.',
  },
  {
    id: 'outbox',
    step: '03',
    title: 'Durable Outbox Queue',
    code: 'blockchain_outbox (SKIP LOCKED)',
    detail: 'A job is enqueued atomically with the event. If the RPC is offline, exponential retry backoff and lease recovery preserve the job without losing writes.',
  },
  {
    id: 'chain',
    step: '04',
    title: 'Contract Anchor',
    code: 'EWasteTracker.recordJourneyProof()',
    detail: 'The backend worker submits the compact digest to the configured smart contract and stores the genuine transaction hash and block number.',
  },
  {
    id: 'verify',
    step: '05',
    title: 'Integrity Comparison',
    code: 'db.dataHash === onChain.dataHash',
    detail: 'Auditors and public passports recompute the event digest and compare it to the contract proof. Later edits to the database record cause a visible mismatch.',
  },
];

export function ProofPipeline() {
  const [selected, setSelected] = useState(0);
  const active = STEPS[selected];

  return (
    <div className="w-full">
      {/* Horizontal animated SVG pipeline */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[640px] flex items-center gap-0">
          {STEPS.map((item, idx) => {
            const isSelected = idx === selected;
            const isPast = idx < selected;
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelected(idx)}
                  className={`flex-1 text-left py-3 px-3 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89D0D7] cursor-pointer ${
                    isSelected
                      ? 'border-[#89D0D7] bg-white/10 text-white'
                      : isPast
                        ? 'border-[#087F8C] text-[#D8EBED] hover:bg-white/5'
                        : 'border-white/20 text-[#B4D1D5] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#89D0D7] block">
                    {item.step}
                  </span>
                  <span className="text-xs font-semibold block mt-0.5 leading-snug">
                    {item.title}
                  </span>
                </button>
                {idx < STEPS.length - 1 && (
                  <svg viewBox="0 0 28 12" className="w-7 h-3 shrink-0" aria-hidden="true">
                    <line
                      x1="2"
                      y1="6"
                      x2="22"
                      y2="6"
                      stroke={idx < selected ? '#89D0D7' : '#53828A'}
                      strokeWidth="1.5"
                      className={idx === selected ? 'anim-trace-dash' : ''}
                    />
                    <path
                      d="M20 2.5 L25 6 L20 9.5"
                      fill="none"
                      stroke={idx < selected ? '#89D0D7' : '#53828A'}
                      strokeWidth="1.5"
                    />
                  </svg>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Selected step detail */}
      <div
        key={active.id}
        className="anim-fade-slide mt-6 grid gap-6 md:grid-cols-[1.2fr_0.8fr] pt-5 border-t border-white/15 items-start"
      >
        <div>
          <p className="text-[15px] leading-relaxed text-[#E4F1F2]">{active.detail}</p>
          <code className="inline-block mt-4 font-mono text-xs text-[#9EDDE3] bg-black/25 px-3 py-1.5 rounded-sm border border-white/10">
            {active.code}
          </code>
        </div>
        <div className="border-l-2 border-[#D99A25] pl-4">
          <p className="text-xs font-semibold text-[#F5D68E]">What this proof cannot establish</p>
          <p className="mt-1 text-xs leading-5 text-[#CFE3E6]">
            A smart contract confirms that a specific digest was recorded at a point in time. It cannot independently verify that a physical pickup, transport, or recycling step took place.
          </p>
        </div>
      </div>
    </div>
  );
}
