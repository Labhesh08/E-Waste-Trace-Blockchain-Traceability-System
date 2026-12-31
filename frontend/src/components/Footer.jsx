import React from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from './Wordmark';

export function Footer() {
  return (
    <footer className="w-full border-t border-[#CBD5E1] bg-[#F1F0EB] text-[#475569]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
        <div className="space-y-3 max-w-md">
          <Wordmark tone="dark" subtitle="Custody & lifecycle verification" />
          <p className="text-xs leading-relaxed text-[#475569]">
            Records electronic waste collection, custody handoffs, recycler processing, and material recovery with SHA-256 event digests anchored through a durable outbox.
          </p>
          <p className="text-[11px] leading-relaxed text-[#64748B]">
            Platform records and certificates document operational events only. They do not represent government authorization or independent verification of physical recycling.
          </p>
        </div>

        <div className="space-y-2.5 text-xs">
          <p className="font-heading font-semibold text-[#164E57]">Navigation</p>
          <ul className="space-y-2">
            <li><Link to="/demo" className="hover:text-[#087F8C] transition-colors">Explore guided demo</Link></li>
            <li><Link to="/track" className="hover:text-[#087F8C] transition-colors">Public device passport</Link></li>
            <li><Link to="/verification" className="hover:text-[#087F8C] transition-colors">Proof verification audit</Link></li>
            <li><Link to="/login" className="hover:text-[#087F8C] transition-colors">Stakeholder sign in</Link></li>
            <li><Link to="/register" className="hover:text-[#087F8C] transition-colors">Consumer registration</Link></li>
            <li><a href="/E-Waste-Trace-Interactive-User-Guide.pdf" download className="hover:text-[#087F8C] transition-colors">User guide (PDF)</a></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-xs">
          <p className="font-heading font-semibold text-[#164E57]">Architecture</p>
          <ul className="space-y-2 text-[#64748B]">
            <li>PostgreSQL operational store</li>
            <li>Transactional outbox &amp; retry worker</li>
            <li>Zero-PII public QR tokens</li>
            <li>SHA-256 off-chain evidence checks</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#D8D6CE]">
        <div className="mx-auto max-w-6xl px-5 py-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>&copy; {new Date().getFullYear()} E-Waste Trace</span>
          <span>No government or regulatory affiliation implied.</span>
        </div>
      </div>
    </footer>
  );
}
