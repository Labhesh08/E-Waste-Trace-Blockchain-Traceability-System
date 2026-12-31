import React, { useState } from 'react';

const FRACTIONS = [
  { id: 'aluminum', name: 'Aluminum', role: 'Device chassis, frames, and structural brackets', y: 24, color: '#087F8C' },
  { id: 'copper', name: 'Copper', role: 'Circuit traces, windings, connectors, and cabling', y: 66, color: '#164E57' },
  { id: 'plastics', name: 'Plastics', role: 'Outer housings and sorted polymer casings', y: 108, color: '#4E7B82' },
  { id: 'isolated', name: 'Safeguarded Fractions', role: 'Lithium batteries and hazardous assemblies isolated before refining', y: 150, color: '#D99A25' },
];

export function MaterialFlow() {
  const [activeId, setActiveId] = useState('aluminum');
  const active = FRACTIONS.find((f) => f.id === activeId) || FRACTIONS[0];

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_1fr] items-center">
      {/* Original minimal SVG material transformation diagram */}
      <svg viewBox="0 0 420 176" className="w-full h-auto" role="img" aria-label="Conceptual transformation from retired electronic device to sorted material fractions">
        {/* Input node: retired device */}
        <rect x="6" y="54" width="110" height="68" rx="3" fill="#164E57" />
        <text x="61" y="84" textAnchor="middle" fill="#F1F0EB" fontSize="12" fontWeight="600" fontFamily="Manrope, sans-serif">
          Retired Device
        </text>
        <text x="61" y="102" textAnchor="middle" fill="#9EDDE3" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          Input weight (g)
        </text>

        {/* Flow curves */}
        {FRACTIONS.map((frac) => {
          const isActive = frac.id === activeId;
          return (
            <g key={frac.id}>
              <path
                d={`M 116 88 C 175 88, 175 ${frac.y}, 234 ${frac.y}`}
                fill="none"
                stroke={frac.color}
                strokeWidth={isActive ? 2.8 : 1.4}
                strokeOpacity={isActive ? 1 : 0.35}
                className={isActive ? 'anim-trace-dash' : 'transition-all duration-200'}
              />
              <circle
                cx="234"
                cy={frac.y}
                r={isActive ? 5 : 3.5}
                fill={isActive ? frac.color : '#CBD5E1'}
              />
              <text
                x="248"
                y={frac.y + 4}
                fontSize="12"
                fontWeight={isActive ? 700 : 500}
                fill={isActive ? '#164E57' : '#475569'}
                fontFamily="IBM Plex Sans, sans-serif"
                className="cursor-pointer select-none"
                onClick={() => setActiveId(frac.id)}
              >
                {frac.name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Open editorial selector */}
      <div>
        <div className="divide-y divide-[#CBD5E1] border-y border-[#CBD5E1]">
          {FRACTIONS.map((frac) => {
            const isActive = frac.id === activeId;
            return (
              <button
                key={frac.id}
                type="button"
                onClick={() => setActiveId(frac.id)}
                className={`w-full text-left py-3 flex items-center justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] ${
                  isActive ? 'text-[#164E57]' : 'text-[#475569] hover:text-[#164E57]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: frac.color }}
                  />
                  {frac.name}
                </span>
                <span className="text-xs text-[#64748B] truncate max-w-[220px]">
                  {isActive ? 'Selected' : 'Inspect'}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[#334155]">
          {active.role}. In live workflows, recyclers cannot record total recovered fractions exceeding the device&apos;s recorded input weight.
        </p>
        <p className="mt-2 text-xs text-[#64748B]">
          Conceptual breakdown only. Actual recovered weights appear on individual verified Device Passports.
        </p>
      </div>
    </div>
  );
}
