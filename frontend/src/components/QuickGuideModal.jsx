import React from 'react';
import { X, BookOpen, Download, ShieldCheck, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { Button } from './ui/Button';

const ROLE_GUIDES = {
  customer: {
    title: 'Consumer Workspace Guide',
    steps: [
      'Register a retired laptop or mobile phone to receive a tracking ID and zero-PII public token.',
      'Open any device to view its 9-stage timeline, QR code, and upload supporting evidence (JPEG/PNG/WebP/PDF, max 10 MB).',
      'Request a doorstep pickup, monitor custody events, and download your print-to-PDF recycling certificate once completed.',
      'If a record looks inaccurate, submit a complaint directly from Complaints & Grievances.',
    ],
  },
  collector: {
    title: 'Collector Workspace Guide',
    steps: [
      'Review assigned pickup jobs using the status tabs and readable search filter.',
      'Schedule a pickup window, confirm physical doorstep handover, and check the item into the collection hub.',
      'Click the Info icon on any row to inspect pickup metadata.',
      'All handovers use PostgreSQL row locks (FOR UPDATE) to prevent duplicate confirmations.',
    ],
  },
  transporter: {
    title: 'Transporter Workspace Guide',
    steps: [
      'Inspect assigned inter-facility shipment manifests showing origin hub, destination facility, and vehicle reference.',
      'Mark prepared manifests as Dispatched when departing the collection hub.',
      'Mark in-transit manifests as Delivered upon arrival at the recycling facility gate.',
      'Receiving facilities then confirm physical intake to take custody.',
    ],
  },
  recycler: {
    title: 'Recycler Workspace Guide',
    steps: [
      'Follow the strict sequence: Gate Intake → Inspection → Dismantle (with hazard isolation check) → Material Recovery → Complete.',
      'Recovered material fraction totals cannot exceed the device’s recorded input weight.',
      'Issuing completion generates a platform certificate reference and print-to-PDF view with an embedded QR code.',
      'Remember: platform certificates are operational records, not government or regulatory certifications.',
    ],
  },
  authority: {
    title: 'Independent Oversight Guide',
    steps: [
      'Review submitted consumer complaints in the prominent investigation table.',
      'Request supporting evidence from the recycling facility when records need clarification.',
      'Document investigation notes and resolve complaints so consumers can inspect the outcome.',
      'Audit custody alerts and hash mismatches without implying statutory or government authority.',
    ],
  },
  admin: {
    title: 'Administrator Workspace Guide',
    steps: [
      'Blockchain Proofs tab: inspect live on-chain receipt verification vs historical missing local proofs.',
      'Users & Access tab: search, filter, provision accounts, and manage active status (last-active-admin is protected with HTTP 409).',
      'Organizations tab: onboard collection centers and recycling facilities.',
      'In DEMO MODE, administrative mutations are safely blocked (HTTP 403) to preserve shared demo data.',
    ],
  },
};

export function QuickGuideModal({ isOpen, onClose, role = 'customer' }) {
  if (!isOpen) return null;
  const guide = ROLE_GUIDES[role] || ROLE_GUIDES.customer;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        className="w-full max-w-lg rounded-md border border-slate-200 bg-white shadow-xl overflow-hidden"
      >
        <div className="bg-[#164E57] text-[#F1F0EB] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#89D0D7]" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#89D0D7]">
                Quick Guide
              </p>
              <h2 id="quick-guide-title" className="font-heading text-base font-bold text-white leading-tight">
                {guide.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick guide"
            className="p-1 text-[#CDE2E5] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs text-[#334155]">
          <div>
            <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
              How to use this workspace
            </h3>
            <ol className="list-decimal list-inside space-y-2 leading-relaxed">
              {guide.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087F8C]" />
              Blockchain Proof Status Legend
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#087F8C] shrink-0" />
                <span><strong>Verified On-Chain:</strong> Live receipt found</span>
              </div>
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-[#D99A25] shrink-0" />
                <span><strong>Historical Missing:</strong> Local chain restarted</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <span><strong>Pending / DB Only:</strong> Not confirmed on-chain</span>
              </div>
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-[#B94C45] shrink-0" />
                <span><strong>Failed / Tampered:</strong> Action required</span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-2">
            <a
              href="/E-Waste-Trace-Interactive-User-Guide.pdf"
              download
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F8C] hover:text-[#164E57]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Full Handbook (PDF)</span>
            </a>
            <Button size="sm" onClick={onClose} className="bg-[#164E57] hover:bg-[#087F8C] text-white text-xs">
              Got it
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default QuickGuideModal;
