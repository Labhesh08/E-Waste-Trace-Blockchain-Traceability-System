import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  Database,
  FileCheck2,
  Fingerprint,
  Recycle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

const lifecycleSteps = [
  { step: '01', title: 'Register device', detail: 'Consumer logs device details and receives a private public tracking token.', icon: Boxes },
  { step: '02', title: 'Pickup & collect', detail: 'Authorized collector verifies condition, weight, and pickup handover.', icon: Truck },
  { step: '03', title: 'Transport custody', detail: 'Dispatch, delivery, and discrepancy records track inter-facility movement.', icon: Users },
  { step: '04', title: 'Inspect & dismantle', detail: 'Recycler verifies intake, separates components, and logs recovery yields.', icon: Wrench },
  { step: '05', title: 'Certify & verify', detail: 'Completion certificate and event digest can be audited publicly without PII.', icon: FileCheck2 },
];

const workspaceRoles = [
  { role: 'Consumer', scope: 'Device passports, pickups, certificates & complaints' },
  { role: 'Collector', scope: 'Assigned pickups, weight verification & custody handovers' },
  { role: 'Transporter', scope: 'Assigned shipments, dispatch & delivery exceptions' },
  { role: 'Recycler', scope: 'Intake QA, dismantling, material yields & completion' },
  { role: 'Authority', scope: 'Evidence review, integrity alerts & complaint resolution' },
  { role: 'Administrator', scope: 'Organizations, accounts, permissions & system health' },
];

export function LandingPage() {
  const { user } = useAuth();
  const [searchId, setSearchId] = useState('');
  const navigate = useNavigate();

  const handleSearch = (event) => {
    event.preventDefault();
    const query = searchId.trim();
    navigate(query ? `/track?id=${encodeURIComponent(query)}` : '/track');
  };

  return (
    <div className="bg-[#F1F0EB] text-[#334155]">
      {/* Hero Section — Industrial Deep Petroleum & Teal */}
      <section className="bg-[#164E57] text-white border-b border-[#0B5A63]">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-10 lg:py-20 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-sm border border-[#9EDDE3]/40 bg-[#087F8C]/35 px-3 py-1 text-xs font-semibold text-[#E4F1F2] mb-5">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              Operational E-Waste Traceability Platform
            </div>
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              Trace every device handoff from doorstep to recovery.
            </h1>
            <p className="mt-5 text-sm leading-6 text-[#D8EBED] sm:text-base max-w-xl">
              Authorized participants record registration, collection, transport, inspection, and material recovery in PostgreSQL. Compact event digests are queued through a durable outbox for blockchain integrity verification.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/track">
                <Button size="lg" className="w-full sm:w-auto gap-2 bg-[#087F8C] hover:bg-[#0A93A2] text-white border border-white/20">
                  Open Public Tracker <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </Link>
              {user ? (
                <Link to={getRoleDashboardPath(user.role)}>
                  <Button variant="outline" size="lg" className="w-full sm:w-auto border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
                    Go to Workspace
                  </Button>
                </Link>
              ) : (
                <Link to="/register">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
                    Register as Consumer
                  </Button>
                </Link>
              )}
            </div>
            <p className="mt-4 text-xs text-[#C2DFE2]">
              No invented metrics or government certifications. Verification states reflect actual database and chain records.
            </p>
          </div>

          {/* Public Tracking Lookup Panel */}
          <div className="rounded-md border border-[#9EDDE3]/25 bg-white p-6 text-[#334155]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#087F8C]">
                  Public Verification
                </p>
                <h2 className="text-lg font-bold text-[#1E293B] mt-0.5">
                  Look up a device passport
                </h2>
              </div>
              <div className="rounded-md bg-[#E4F1F2] p-2 text-[#164E57]">
                <Recycle aria-hidden="true" className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-[#475569]">
              Enter a public tracking token or tracking code to inspect recorded lifecycle stages, proof status, and non-personal device details.
            </p>
            <form onSubmit={handleSearch} className="mt-4 space-y-3">
              <div>
                <label htmlFor="landing-tracking-input" className="block text-xs font-semibold text-[#334155] mb-1">
                  Tracking code or public token
                </label>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    id="landing-tracking-input"
                    value={searchId}
                    onChange={(event) => setSearchId(event.target.value)}
                    placeholder="e.g. EW-... or public token"
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#087F8C] focus:ring-2 focus:ring-[#E4F1F2]"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full gap-2">
                Verify Device Journey <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </form>
            <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span>Zero-PII public view</span>
              <Link to="/login" className="font-semibold text-[#087F8C] hover:underline">
                Staff sign in &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Real Lifecycle Sequence */}
      <section id="lifecycle" className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-10">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#087F8C]">
            Operational Lifecycle
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#1E293B] sm:text-3xl">
            How collection and recycling are recorded
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Each stage enforces role checks, state validation, and transactional database writes before queuing cryptographic proof submission.
          </p>
        </div>

        <ol className="grid gap-3 md:grid-cols-5">
          {lifecycleSteps.map(({ step, title, detail, icon: Icon }) => (
            <li key={step} className="rounded-md border border-[#CBD5E1] bg-white p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold text-[#087F8C] bg-[#E4F1F2] px-2 py-0.5 rounded-sm">
                    {step}
                  </span>
                  <Icon aria-hidden="true" className="h-4 w-4 text-[#164E57]" />
                </div>
                <h3 className="text-sm font-bold text-[#1E293B]">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-[#475569]">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Architecture & Integrity Boundary */}
      <section className="border-y border-[#D5DFE1] bg-[#E4F1F2]/65">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10 grid gap-6 md:grid-cols-3">
          <article className="rounded-md border border-[#C6DCE0] bg-white p-5">
            <div className="inline-flex rounded-sm bg-[#E4F1F2] p-2 text-[#164E57] mb-3">
              <Database aria-hidden="true" className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-[#1E293B]">Authoritative database</h3>
            <p className="mt-1.5 text-xs leading-5 text-[#475569]">
              PostgreSQL stores accounts, devices, pickup schedules, custody handoffs, material yields, complaints, and the durable anchoring outbox.
            </p>
          </article>

          <article className="rounded-md border border-[#C6DCE0] bg-white p-5">
            <div className="inline-flex rounded-sm bg-[#E4F1F2] p-2 text-[#164E57] mb-3">
              <Fingerprint aria-hidden="true" className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-[#1E293B]">Tamper-evident digests</h3>
            <p className="mt-1.5 text-xs leading-5 text-[#475569]">
              Canonical SHA-256 event hashes are recorded on the configured smart contract so later edits to stored records can be detected.
            </p>
          </article>

          <article className="rounded-md border border-[#D99A25]/40 bg-[#FDF6E7] p-5">
            <div className="inline-flex rounded-sm bg-[#D99A25]/20 p-2 text-[#8F6412] mb-3">
              <ShieldAlert aria-hidden="true" className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-[#1E293B]">Honest trust boundary</h3>
            <p className="mt-1.5 text-xs leading-5 text-[#475569]">
              A blockchain proof verifies the integrity of recorded data. It cannot independently prove that a physical pickup or recycling step occurred.
            </p>
          </article>
        </div>
      </section>

      {/* Six Role Workspaces */}
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#087F8C]">
              Stakeholder Workspaces
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#1E293B]">
              Focused tools for each operational role
            </h2>
          </div>
          <Link to="/login">
            <Button variant="outline" size="sm" className="gap-1.5">
              Sign in to your workspace <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>

        <div className="border border-[#CBD5E1] bg-white rounded-md divide-y divide-[#E2E8F0] md:grid md:grid-cols-2 lg:grid-cols-3 md:divide-y-0">
          {workspaceRoles.map(({ role, scope }) => (
            <div key={role} className="p-4 border-[#E2E8F0] md:border-b md:border-r last:border-r-0">
              <h3 className="text-sm font-bold text-[#164E57]">{role}</h3>
              <p className="mt-1 text-xs leading-5 text-[#475569]">{scope}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
