import React from 'react';

/**
 * Refined typographic wordmark for E-Waste Trace.
 * No generic icon box or generated logo symbol.
 */
export function Wordmark({ tone = 'light', compact = false, subtitle = null }) {
  const isLight = tone === 'light';
  return (
    <span className="inline-flex flex-col leading-none select-none">
      <span
        className={`font-heading font-bold tracking-[-0.03em] ${
          compact ? 'text-[15px]' : 'text-[17px]'
        } ${isLight ? 'text-[#F1F0EB]' : 'text-[#164E57]'}`}
      >
        E-Waste{' '}
        <span className={isLight ? 'text-[#89D0D7]' : 'text-[#087F8C]'}>Trace</span>
      </span>
      {subtitle && (
        <span
          className={`mt-1 text-[10px] font-medium tracking-[0.04em] ${
            isLight ? 'text-[#B9D8DC]' : 'text-[#64748B]'
          }`}
        >
          {subtitle}
        </span>
      )}
    </span>
  );
}
