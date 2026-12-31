import React, { useEffect, useState } from 'react';

const FLOW_NODES = [
  {
    id: 'register',
    step: '01',
    label: 'Device Registration',
    shortLabel: 'Register',
    actor: 'Consumer',
    record: 'Public tracking token & initial event',
    x: 56,
    y: 52,
  },
  {
    id: 'collect',
    step: '02',
    label: 'Collection & Hub',
    shortLabel: 'Collect',
    actor: 'Collector',
    record: 'Condition check & hub intake',
    x: 204,
    y: 52,
  },
  {
    id: 'transport',
    step: '03',
    label: 'Transportation',
    shortLabel: 'Transport',
    actor: 'Transporter',
    record: 'Dispatch manifest & gate delivery',
    x: 352,
    y: 52,
  },
  {
    id: 'recycle',
    step: '04',
    label: 'Inspection & Dismantle',
    shortLabel: 'Inspect',
    actor: 'Recycler',
    record: 'Measured weight & hazard isolation',
    x: 352,
    y: 162,
  },
  {
    id: 'recover',
    step: '05',
    label: 'Material Recovery',
    shortLabel: 'Recover',
    actor: 'Recycler',
    record: 'Mass-balanced fraction weights',
    x: 204,
    y: 162,
  },
  {
    id: 'proof',
    step: '06',
    label: 'Digital Proof',
    shortLabel: 'Proof',
    actor: 'Public Passport',
    record: 'SHA-256 digest & QR verification',
    x: 56,
    y: 162,
  },
];

/**
 * Custom architectural SVG/CSS hero visual illustrating the physical-to-digital
 * e-waste custody flow. Uses conceptual labels only (no fake live tx/metrics).
 */
export function HeroTraceVisual() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % FLOW_NODES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = FLOW_NODES[activeIdx];

  return (
    <div
      className="relative rounded-sm border border-white/15 bg-[#0F3940] p-5 sm:p-6 shadow-[0_24px_60px_-24px_rgba(4,24,28,0.65)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Conceptual device lifecycle diagram"
    >
      {/* Instrument header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-3 border-b border-white/12">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#89D0D7]">
          Traceability Schematic
        </span>
        <span className="font-mono text-[10px] text-[#B8D7DB]">
          9 operational stages
        </span>
      </div>

      {/* Architectural SVG flow loop */}
      <div className="mt-4">
        <svg viewBox="0 0 408 214" className="w-full h-auto block" role="img" aria-label="Device moves from registration through collection, transport, recycling, recovery, and digital proof">
          {/* Connecting track */}
          <path
            d="M 56 52 L 352 52 L 352 162 L 56 162"
            fill="none"
            stroke="#2F6670"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 56 52 L 352 52 L 352 162 L 56 162"
            fill="none"
            stroke="#89D0D7"
            strokeWidth="1.75"
            strokeOpacity="0.6"
            className="anim-trace-dash"
          />

          {/* Subtle cross-grid architectural hairlines */}
          <line x1="56" y1="107" x2="352" y2="107" stroke="#ffffff" strokeOpacity="0.06" strokeDasharray="3 4" />

          {/* Nodes */}
          {FLOW_NODES.map((node, idx) => {
            const isActive = idx === activeIdx;
            const isPassed = idx < activeIdx;
            return (
              <g
                key={node.id}
                onClick={() => {
                  setActiveIdx(idx);
                  setPaused(true);
                }}
                className="cursor-pointer"
              >
                {isActive && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="16"
                    fill="#087F8C"
                    fillOpacity="0.35"
                    className="anim-pulse-ring"
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isActive ? 13 : 10}
                  fill={isActive ? '#087F8C' : isPassed ? '#1E636E' : '#12424A'}
                  stroke={isActive ? '#E4F1F2' : isPassed ? '#89D0D7' : '#4C7E87'}
                  strokeWidth={isActive ? 2 : 1.5}
                  className="transition-all duration-300"
                />
                <text
                  x={node.x}
                  y={node.y + 3.5}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : '#CBE4E7'}
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {node.step}
                </text>
                <text
                  x={node.x}
                  y={node.y < 100 ? node.y - 22 : node.y + 29}
                  textAnchor="middle"
                  fill={isActive ? '#F1F0EB' : '#9DC2C7'}
                  fontSize="9.5"
                  fontWeight={isActive ? 700 : 500}
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  {node.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Active stage readout strip */}
      <div
        key={current.id}
        className="anim-fade-slide mt-3 pt-4 border-t border-white/12 flex items-start justify-between gap-4"
      >
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#89D0D7] block">
            {current.step} &mdash; {current.actor}
          </span>
          <p className="font-heading text-sm font-bold text-[#F1F0EB] mt-0.5">
            {current.label}
          </p>
          <p className="text-xs text-[#BDD8DC] mt-0.5">
            {current.record}
          </p>
        </div>

        {/* Compact stage step controls */}
        <div className="flex items-center gap-1 shrink-0 pt-1">
          {FLOW_NODES.map((node, idx) => (
            <button
              key={node.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                setPaused(true);
              }}
              aria-label={`Inspect ${node.label}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIdx ? 'w-5 bg-[#89D0D7]' : 'w-1.5 bg-white/25 hover:bg-white/45'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default HeroTraceVisual;
