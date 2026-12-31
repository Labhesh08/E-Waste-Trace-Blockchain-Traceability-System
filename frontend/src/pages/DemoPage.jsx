import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Download,
  Lock,
  ShieldCheck,
  User,
  Truck,
  Factory,
  Scale,
  Settings,
  Package,
  AlertCircle,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';
import { api } from '../lib/api';

const ROLES = [
  {
    id: 'customer',
    name: 'Consumer',
    icon: User,
    summary: 'Register retired laptops/phones, request pickups, attach evidence, inspect 9-stage passports, and print certificates.',
    action: 'Enter Consumer Workspace',
  },
  {
    id: 'collector',
    name: 'Collector',
    icon: Package,
    summary: 'View assigned doorstep pickups, schedule windows, verify physical handover, and check items into the hub.',
    action: 'Enter Collector Workspace',
  },
  {
    id: 'transporter',
    name: 'Transporter',
    icon: Truck,
    summary: 'Manage inter-facility manifests, dispatch consignments, and confirm gate delivery to recycling plants.',
    action: 'Enter Transporter Workspace',
  },
  {
    id: 'recycler',
    name: 'Recycler',
    icon: Factory,
    summary: 'Confirm intake, inspect, dismantle with hazard isolation checks, log mass-balanced yields, and issue certificates.',
    action: 'Enter Recycler Workspace',
  },
  {
    id: 'authority',
    name: 'Authority',
    icon: Scale,
    summary: 'Independent platform dispute review: examine complaints, request facility evidence, and record resolutions.',
    action: 'Enter Authority Workspace',
  },
  {
    id: 'admin',
    name: 'Administrator',
    icon: Settings,
    summary: 'Read-only demo inspection of live on-chain receipts, users, and organizations (mutations blocked in demo mode).',
    action: 'Enter Admin Workspace',
  },
];

const NINE_STAGES = [
  'Registration', 'Pickup Request', 'Collection',
  'Transportation', 'Intake', 'Inspect',
  'Dismantle', 'Recover', 'Complete',
];

export function DemoPage() {
  const navigate = useNavigate();
  const { enterDemoRole } = useAuth();
  const [demoStatus, setDemoStatus] = useState({ loading: true, enabled: false, ttl: 30 });
  const [enteringRole, setEnteringRole] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/demo-status')
      .then((res) => {
        if (!active) return;
        setDemoStatus({
          loading: false,
          enabled: Boolean(res.data?.demoModeEnabled),
          ttl: res.data?.sessionTtlMinutes || 30,
        });
      })
      .catch(() => {
        if (active) setDemoStatus({ loading: false, enabled: false, ttl: 30 });
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEnterRole = async (roleId) => {
    setError(null);
    setEnteringRole(roleId);
    try {
      const user = await enterDemoRole(roleId);
      navigate(getRoleDashboardPath(user.role));
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to start demo session.');
    } finally {
      setEnteringRole(null);
    }
  };

  return (
    <div className="bg-[#F1F0EB] text-[#334155]">
      {/* Header */}
      <section className="bg-[#164E57] text-[#F1F0EB]">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#89D0D7] mb-3">
              Guided Demo &amp; Walkthrough
            </p>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold leading-tight text-white">
              Explore all six E-Waste Trace workspaces.
            </h1>
            <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[#CDE2E5]">
              Follow one electronic device through nine operational stages — from consumer registration to mass-balanced material recovery, SHA-256 evidence checks, live receipt verification, and zero-PII public passports.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <a href="/E-Waste-Trace-Interactive-User-Guide.pdf" download>
              <Button className="bg-[#F1F0EB] text-[#164E57] hover:bg-white text-xs font-semibold gap-1.5">
                <Download className="h-3.5 w-3.5" />
                <span>Download User Guide (PDF)</span>
              </Button>
            </a>
            <Link to="/track">
              <Button variant="outline" className="border-white/35 bg-transparent text-white hover:bg-white/10 text-xs gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Public Passport</span>
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 space-y-12">
        {/* Status Banner */}
        {!demoStatus.loading && !demoStatus.enabled && (
          <div className="rounded-sm border border-[#D99A25]/50 bg-[#FEF9EC] px-4 py-3.5 text-xs text-[#78540D] flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-[#D99A25] shrink-0 mt-0.5" />
            <div>
              <strong>One-click demo sessions are currently disabled on this server.</strong>{' '}
              To enable safe 30-minute synthetic demo sessions locally, start the backend with{' '}
              <code className="font-mono bg-white/70 px-1 rounded">ENABLE_DEMO_MODE=true</code>.
              You can still browse the 9-stage walkthrough below, download the PDF handbook, or{' '}
              <Link to="/login" className="underline font-semibold">sign in with a provisioned account</Link>.
            </div>
          </div>
        )}

        {demoStatus.enabled && (
          <div className="rounded-sm border border-[#087F8C]/40 bg-[#E4F1F2] px-4 py-3 text-xs text-[#164E57] flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#087F8C] shrink-0" />
            <span>
              <strong>Short-lived demo mode active:</strong> Sessions expire automatically after{' '}
              <strong>{demoStatus.ttl} minutes</strong>, use synthetic data only, require no passwords, and block destructive admin mutations.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-sm border border-[#B94C45]/40 bg-[#FBECEB] px-4 py-3 text-xs text-[#B94C45] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Six-Role Selector */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[#CBD5E1]">
            <div>
              <h2 className="font-heading text-xl font-bold text-[#164E57]">
                Select a Role Workspace
              </h2>
              <p className="text-xs text-[#64748B]">
                No permanent credentials are published here. Server-issued demo sessions expire automatically.
              </p>
            </div>
            <Badge variant="teal" className="font-mono text-[10px]">
              6 Roles &bull; RBAC Enforced
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ROLES.map((role) => {
              const Icon = role.icon;
              const isBusy = enteringRole === role.id;
              return (
                <div
                  key={role.id}
                  className="bg-white border border-[#CBD5E1] rounded-sm p-5 flex flex-col justify-between gap-4 hover:border-[#087F8C] transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="h-9 w-9 rounded-sm bg-[#E4F1F2] text-[#164E57] flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="font-heading text-base font-bold text-[#164E57]">{role.name}</h3>
                    </div>
                    <p className="text-xs leading-relaxed text-[#475569]">{role.summary}</p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={!demoStatus.enabled || Boolean(enteringRole)}
                    onClick={() => handleEnterRole(role.id)}
                    className="w-full justify-between bg-[#164E57] hover:bg-[#087F8C] text-white text-xs disabled:opacity-50"
                  >
                    <span>{isBusy ? 'Starting demo session…' : role.action}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 9-Stage Journey Reference */}
        <section className="space-y-4 pt-4 border-t border-[#D6D4CB]">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#087F8C]" />
            <h2 className="font-heading text-lg font-bold text-[#164E57]">
              Nine-Stage Traceability Sequence
            </h2>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
            {NINE_STAGES.map((label, idx) => (
              <div key={label} className="bg-white border border-[#CBD5E1] rounded-sm px-2 py-2.5 text-center">
                <span className="font-mono text-[10px] text-[#087F8C] block">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-[11px] font-semibold text-[#164E57] leading-tight block mt-0.5">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default DemoPage;
