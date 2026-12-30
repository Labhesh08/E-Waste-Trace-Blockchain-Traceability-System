import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Database, FileCheck2 } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full border-t border-[#D5DFE1] bg-white text-[#475569]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 lg:col-span-2">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#164E57] text-white">
                <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              </div>
              <span className="text-base font-bold text-[#1E293B]">
                E-WASTE <span className="text-[#087F8C]">TRACE</span>
              </span>
            </Link>
            <p className="text-xs leading-relaxed text-[#475569] max-w-md">
              Operational traceability workspace for electronic waste collection, custody handoffs, recycler processing, and cryptographic event integrity checks.
            </p>
            <p className="text-[11px] leading-relaxed text-[#64748B] max-w-md">
              A blockchain proof establishes integrity of recorded event data. It cannot independently verify that a physical collection, transfer, or recycling action occurred. Platform records are not government-issued certifications.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#164E57]">
              Tracking &amp; Access
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="/track" className="hover:text-[#087F8C] transition-colors">
                  Public Device Passport
                </Link>
              </li>
              <li>
                <Link to="/verification" className="hover:text-[#087F8C] transition-colors">
                  Blockchain Proof Audit
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#087F8C] transition-colors">
                  Stakeholder Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[#087F8C] transition-colors">
                  Consumer Registration
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#164E57]">
              System Boundaries
            </h4>
            <ul className="space-y-2 text-xs text-[#475569]">
              <li className="flex items-center gap-2">
                <Database aria-hidden="true" className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>PostgreSQL operational store</span>
              </li>
              <li className="flex items-center gap-2">
                <Lock aria-hidden="true" className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>SHA-256 canonical event digests</span>
              </li>
              <li className="flex items-center gap-2">
                <FileCheck2 aria-hidden="true" className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>Public-token zero-PII views</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-[#E2E8F0] pt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <p>&copy; {new Date().getFullYear()} E-WASTE TRACE. Operational E-Waste Journey Tracking.</p>
          <span>No government or regulatory affiliation implied.</span>
        </div>
      </div>
    </footer>
  );
}
