import React, { useState } from 'react';

const STAGES = [
  { key: 'register', label: 'Register', actor: 'Consumer', summary: 'Device specifications, condition, and approximate weight are logged. An unpredictable public tracking token is generated without exposing owner identity.' },
  { key: 'pickup', label: 'Pickup', actor: 'Consumer', summary: 'Owner schedules a collection window and address. A pickup request record and durable anchoring job are written in the same database transaction.' },
  { key: 'collect', label: 'Collect', actor: 'Collector', summary: 'Assigned collector verifies physical device handover, records condition notes, and checks the device into the collection hub.' },
  { key: 'transport', label: 'Transport', actor: 'Transporter', summary: 'Inter-facility shipment manifest records vehicle reference, dispatch timestamp, and gate delivery to the receiving plant.' },
  { key: 'receipt', label: 'Intake', actor: 'Recycler', summary: 'Receiving facility confirms physical arrival, records intake notes, and locks custody inside the database transaction.' },
  { key: 'inspect', label: 'Inspect', actor: 'Recycler', summary: 'Quality and safety specialist logs device condition, category verification, and calibrated measured weight before dismantling.' },
  { key: 'dismantle', label: 'Dismantle', actor: 'Recycler', summary: 'Separated components (PCB, battery, chassis, screen) and hazardous-material isolation checks are logged prior to recovery.' },
  { key: 'recover', label: 'Recover', actor: 'Recycler', summary: 'Quantified material fractions (aluminum, copper, plastics, etc.) are validated against recorded input weight.' },
  { key: 'complete', label: 'Complete', actor: 'Recycler / Public', summary: 'Completion record and platform certificate are issued and verifiable via the zero-PII QR passport alongside live receipt status.' },
];

export function JourneySequence() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = STAGES[activeIndex];
  const pct = (activeIndex / (STAGES.length - 1)) * 100;

  return (
    <div className="w-full">
      {/* Interactive SVG trace track */}
      <div className="relative py-4 overflow-x-auto">
        <div className="min-w-[680px]">
          <svg viewBox="0 0 800 34" className="w-full h-9 block" aria-hidden="true">
            <line x1="28" y1="17" x2="772" y2="17" stroke="#CBD5E1" strokeWidth="2" />
            <line
              x1="28"
              y1="17"
              x2={28 + (744 * pct) / 100}
              y2="17"
              stroke="#087F8C"
              strokeWidth="2.5"
              className="transition-all duration-300"
            />
            {activeIndex < STAGES.length - 1 && (
              <line
                x1={28 + (744 * pct) / 100}
                y1="17"
                x2="772"
                y2="17"
                stroke="#087F8C"
                strokeWidth="1.5"
                strokeOpacity="0.45"
                className="anim-trace-dash"
              />
            )}
            {STAGES.map((stage, idx) => {
              const x = 28 + (744 * idx) / (STAGES.length - 1);
              const done = idx < activeIndex;
              const active = idx === activeIndex;
              return (
                <g key={stage.key}>
                  <circle
                    cx={x}
                    cy="17"
                    r={active ? 8 : 5.5}
                    fill={done || active ? '#087F8C' : '#F1F0EB'}
                    stroke={done || active ? '#164E57' : '#94A3B8'}
                    strokeWidth={active ? 2.5 : 1.5}
                    className="transition-all duration-200"
                  />
                  {active && (
                    <circle cx={x} cy="17" r="2.5" fill="#F1F0EB" />
                  )}
                </g>
              );
            })}
          </svg>

          <div className="grid grid-cols-9 gap-1 mt-1">
            {STAGES.map((stage, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`text-center py-1.5 px-1 text-xs transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] ${
                    active
                      ? 'border-[#087F8C] text-[#164E57] font-semibold'
                      : 'border-transparent text-[#64748B] hover:text-[#164E57]'
                  }`}
                >
                  <span className="font-mono text-[10px] block text-[#087F8C]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{stage.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Open editorial stage detail (no nested card) */}
      <div
        key={current.key}
        className="anim-fade-slide mt-6 pt-5 border-t border-[#CBD5E1] grid gap-4 md:grid-cols-[200px_1fr] items-baseline"
      >
        <div>
          <span className="font-mono text-xs text-[#087F8C] block">
            Stage {String(activeIndex + 1).padStart(2, '0')} of {String(STAGES.length).padStart(2, '0')}
          </span>
          <h3 className="font-heading text-xl font-bold text-[#164E57] mt-0.5">
            {current.label}
          </h3>
          <span className="text-xs text-[#64748B]">Actor: {current.actor}</span>
        </div>
        <div className="max-w-2xl">
          <p className="text-[15px] leading-relaxed text-[#334155]">{current.summary}</p>
          <div className="mt-4 flex items-center gap-4 text-xs">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="font-medium text-[#164E57] hover:text-[#087F8C] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              &larr; Previous stage
            </button>
            <button
              type="button"
              disabled={activeIndex === STAGES.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(STAGES.length - 1, i + 1))}
              className="font-medium text-[#087F8C] hover:text-[#164E57] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Next stage &rarr;
            </button>
            <span className="ml-auto text-[11px] text-[#64748B]">
              Conceptual lifecycle walkthrough
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
