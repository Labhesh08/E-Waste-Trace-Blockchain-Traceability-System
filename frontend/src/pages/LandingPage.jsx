import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Reveal } from '../components/ui/Reveal';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';
import { HeroTraceVisual } from '../components/animations/HeroTraceVisual';
import { JourneySequence } from '../components/animations/JourneySequence';
import { ProofPipeline } from '../components/animations/ProofPipeline';
import { MaterialFlow } from '../components/animations/MaterialFlow';

const ROLES = [
  { id: 'consumer', name: 'Consumer', focus: 'Register retired electronics, schedule doorstep pickups, attach supporting evidence, download print-ready certificates, and file grievances.', outputs: 'Device passport, QR token, pickup request' },
  { id: 'collector', name: 'Collector', focus: 'Accept assigned pickups, verify physical device condition at collection, and log hub intake.', outputs: 'Collection event, hub receipt, shipment creation' },
  { id: 'transporter', name: 'Transporter', focus: 'Manage inter-facility manifests, record vehicle dispatch, and confirm gate delivery.', outputs: 'Dispatch record, delivery confirmation' },
  { id: 'recycler', name: 'Recycler', focus: 'Confirm intake, run inspection, dismantle hazardous components, log material yields within input weight, and issue certificates.', outputs: 'Inspection, mass-balanced yields, certificate' },
  { id: 'authority', name: 'Authority', focus: 'Review consumer complaints, inspect authorized custody milestones, and audit event hash mismatches.', outputs: 'Investigation notes, audit trail' },
  { id: 'admin', name: 'Administrator', focus: 'Provision operational accounts, manage organizations, monitor live on-chain receipts, and oversee the durable outbox.', outputs: 'Org links, proof status, system health' },
];

export function LandingPage() {
  const { user } = useAuth();
  const [searchId, setSearchId] = useState('');
  const [selectedRole, setSelectedRole] = useState('consumer');
  const navigate = useNavigate();

  const activeRole = ROLES.find((r) => r.id === selectedRole) || ROLES[0];

  const handleSearch = (event) => {
    event.preventDefault();
    const query = searchId.trim();
    navigate(query ? `/track?id=${encodeURIComponent(query)}` : '/track');
  };

  return (
    <div className="bg-[#F1F0EB] text-[#334155]">
      {/* 1. Cinematic Editorial Hero — Deep Petroleum */}
      <section className="relative bg-[#164E57] text-[#F1F0EB] overflow-hidden">
        {/* Subtle structural hairline background grid (no neon/glow) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #E4F1F2 1px, transparent 1px), linear-gradient(to bottom, #E4F1F2 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />

        <div className="relative mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-20 grid gap-10 lg:gap-12 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#89D0D7] mb-4">
              Electronic waste traceability platform
            </p>
            <h1 className="font-heading text-3xl sm:text-5xl lg:text-[50px] font-bold leading-[1.06] tracking-[-0.035em] text-[#F1F0EB]">
              Every handoff recorded. Every proof auditable.
            </h1>
            <p className="mt-5 text-[15px] sm:text-base leading-relaxed text-[#CDE2E5] max-w-lg">
              E-Waste Trace makes electronic waste traceable from device registration through responsible recycling — with six role-based workspaces, zero-PII QR passports, and independently checkable event digests.
            </p>

            {/* Primary CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={user ? getRoleDashboardPath(user.role) : '/demo'}>
                <Button size="lg" className="rounded-sm bg-[#087F8C] hover:bg-[#0A93A2] text-white text-sm font-semibold gap-2 px-5 h-11">
                  {user ? 'Open workspace' : 'Explore demo'} <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/track">
                <Button
                  variant="outline"
                  size="lg"
                  className="rounded-sm border-white/35 bg-transparent text-[#F1F0EB] hover:bg-white/10 hover:text-white text-sm font-medium px-5 h-11"
                >
                  Track a device
                </Button>
              </Link>
            </div>

            {/* Integrated Public Passport Lookup */}
            <form onSubmit={handleSearch} className="mt-8 pt-6 border-t border-white/15 max-w-md">
              <label htmlFor="hero-tracking-input" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9BC4C9] mb-2">
                Public passport lookup (no account required)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#89D0D7]" />
                  <input
                    id="hero-tracking-input"
                    value={searchId}
                    onChange={(e) => setSearchId(e.target.value)}
                    placeholder="EW-2026-... or trk_ token"
                    className="h-10 w-full rounded-sm border border-white/25 bg-black/20 pl-9 pr-3 text-sm font-mono text-white placeholder:text-[#98C1C6] outline-none focus:border-[#89D0D7]"
                  />
                </div>
                <Button
                  type="submit"
                  className="h-10 rounded-sm bg-[#F1F0EB] text-[#164E57] hover:bg-white font-semibold text-xs px-4 shrink-0"
                >
                  Lookup
                </Button>
              </div>
            </form>
          </div>

          {/* Animated conceptual traceability schematic */}
          <div className="w-full">
            <HeroTraceVisual />
          </div>
        </div>
      </section>

      {/* Continuous dominant Warm Grey (#F1F0EB) body canvas — separated by hairline rules */}
      <div className="mx-auto max-w-6xl px-5 sm:px-8 divide-y divide-[#D6D4CB]">
        {/* 2. Animation A — Interactive 9-Stage E-Waste Journey */}
        <section id="lifecycle" className="py-16 lg:py-22">
          <Reveal>
            <div className="max-w-2xl mb-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F8C]">
                01 &mdash; Nine-stage lifecycle
              </p>
              <h2 className="mt-2 font-heading text-2xl sm:text-3xl lg:text-[34px] font-bold leading-tight text-[#164E57]">
                One continuous custody chain from owner to recovery.
              </h2>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#475569]">
                Aligned with the core state machine: Registration, Pickup Request, Collection, Transportation, Intake, Inspect, Dismantle, Recover, and Complete.
              </p>
            </div>
            <JourneySequence />
          </Reveal>
        </section>

        {/* 3. Interactive Six-Role Explorer */}
        <section className="py-16 lg:py-22">
          <Reveal delayMs={40}>
            <div className="max-w-xl mb-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F8C]">
                02 &mdash; Role workspaces
              </p>
              <h2 className="mt-2 font-heading text-2xl sm:text-3xl lg:text-[34px] font-bold leading-tight text-[#164E57]">
                Six focused workspaces. Strict server-side boundaries.
              </h2>
            </div>

            <div className="grid gap-8 md:grid-cols-[220px_1fr] items-start">
              <div className="flex md:flex-col overflow-x-auto md:overflow-visible border-b md:border-b-0 md:border-r border-[#CBD5E1]">
                {ROLES.map((r) => {
                  const active = r.id === selectedRole;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRole(r.id)}
                      className={`shrink-0 text-left px-4 py-2.5 text-sm font-medium transition-colors border-b-2 md:border-b-0 md:border-r-2 -mb-px md:mb-0 md:-mr-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] ${
                        active
                          ? 'border-[#087F8C] text-[#164E57] font-semibold bg-[#E4F1F2]/75'
                          : 'border-transparent text-[#476B71] hover:text-[#164E57]'
                      }`}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>

              <div key={activeRole.id} className="anim-fade-slide md:pl-2 max-w-2xl">
                <h3 className="font-heading text-2xl font-bold text-[#164E57]">
                  {activeRole.name} workspace
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[#334155]">
                  {activeRole.focus}
                </p>
                <div className="mt-5 pt-4 border-t border-[#D6D4CB] flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#087F8C] block">
                      Recorded outputs
                    </span>
                    <span className="text-xs font-medium text-[#164E57]">{activeRole.outputs}</span>
                  </div>
                  <Link to="/login" className="text-xs font-semibold text-[#087F8C] hover:text-[#164E57] transition-colors">
                    Sign in as {activeRole.name.toLowerCase()} &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* 4. Animation B — Blockchain Verification Pipeline (focused inset panel on same canvas) */}
        <section id="verification" className="py-16 lg:py-22">
          <Reveal delayMs={40}>
            <div className="max-w-2xl mb-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F8C]">
                03 &mdash; Tamper-evident verification
              </p>
              <h2 className="mt-2 font-heading text-2xl sm:text-3xl lg:text-[34px] font-bold leading-tight text-[#164E57]">
                Operations stay in PostgreSQL. Event digests anchor asynchronously.
              </h2>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#475569]">
                A durable outbox decouples daily operations from RPC outages. Verification checks live chain receipts and honestly labels any historical local proof missing after a node restart.
              </p>
            </div>

            <div className="rounded-sm bg-[#164E57] text-[#F1F0EB] p-6 sm:p-8 shadow-[0_20px_50px_-30px_rgba(22,78,87,0.55)]">
              <ProofPipeline />
            </div>
          </Reveal>
        </section>

        {/* 5. Animation C — Circular Material Transformation */}
        <section className="py-16 lg:py-22">
          <Reveal delayMs={40}>
            <div className="max-w-2xl mb-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F8C]">
                04 &mdash; Material recovery &amp; certificates
              </p>
              <h2 className="mt-2 font-heading text-2xl sm:text-3xl lg:text-[34px] font-bold leading-tight text-[#164E57]">
                From retired hardware to mass-balanced material fractions.
              </h2>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#475569]">
                Recovered fractions cannot exceed recorded input weight. Completed devices generate a print-ready certificate linked to a zero-PII public passport.
              </p>
            </div>
            <MaterialFlow />
          </Reveal>
        </section>

        {/* 6. Quiet Direct Action Row */}
        <section className="py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="font-heading text-xl font-bold text-[#164E57]">
              Inspect a device record or start tracking.
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Public verification requires no account. Operational roles are provisioned by an administrator.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href="/E-Waste-Trace-Interactive-User-Guide.pdf" download>
              <Button variant="outline" className="rounded-sm border-[#CBD5E1] bg-white hover:bg-[#E4F1F2]/60">
                User Guide (PDF)
              </Button>
            </a>
            <Link to="/demo">
              <Button variant="outline" className="rounded-sm border-[#CBD5E1] bg-white hover:bg-[#E4F1F2]/60">
                Explore demo
              </Button>
            </Link>
            <Link to="/register">
              <Button className="rounded-sm bg-[#087F8C] hover:bg-[#164E57] text-white">
                Register as consumer
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
