import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  Lock, 
  Mail, 
  ArrowRight, 
  User, 
  Truck, 
  Factory, 
  ShieldCheck, 
  ShieldAlert,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  KeyRound,
  Building2,
  Cpu
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid official email address'),
  password: z.string().min(1, 'Password is required'),
});

const AUTHORIZED_STAKEHOLDERS = [
  {
    role: 'customer',
    institution: 'Consumer & Asset Custodian',
    label: 'Registered Asset Owner',
    email: 'aditi.sharma@example.com',
    password: 'password123',
    badge: 'Customer Portal',
    icon: User,
    variant: 'emerald',
    desc: 'Register electronic devices, issue Digital Passports, schedule pickups & file audit complaints',
    jurisdiction: 'Consumer Asset Registry'
  },
  {
    role: 'recycler',
    institution: 'EcoTech Recyclers Pvt Ltd (Facility #4)',
    label: 'Certified Recycling Facility',
    email: 'spatel@ecotechrecyclers.example',
    password: 'password123',
    badge: 'Recycler Portal',
    icon: Factory,
    variant: 'amber',
    desc: 'Logistics intake, triage inspection, safe dismantling, recovery yield proofs & dispute responses',
    jurisdiction: 'R2-Certified Facility #4'
  },
  {
    role: 'authority',
    institution: 'Independent Audit & Oversight Desk',
    label: 'Independent Compliance Auditor',
    email: 'auditor@ewaste-trace.org',
    password: 'password123',
    badge: 'Independent Auditor',
    icon: ShieldAlert,
    variant: 'rose',
    desc: 'Investigate consumer complaints, audit lifecycle milestones & verify on-chain smart contract cryptographic proofs',
    jurisdiction: 'Independent Third-Party Regulatory Oversight'
  },
  {
    role: 'admin',
    institution: 'E-WASTE TRACE Systems Administration',
    label: 'System Administrator',
    email: 'admin@ewaste.example',
    password: 'password123',
    badge: 'Platform Admin',
    icon: ShieldCheck,
    variant: 'blue',
    desc: 'Manage institutional accounts, monitor EVM smart contract anchoring & system health',
    jurisdiction: 'Enterprise Platform Governance'
  },
];

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [errorMessage, setErrorMessage] = useState(null);
  const [activeKeyLabel, setActiveKeyLabel] = useState(null);

  React.useEffect(() => {
    if (user) {
      navigate(getRoleDashboardPath(user.role), { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data) => {
    setErrorMessage(null);
    try {
      const loggedInUser = await login(data.email, data.password);
      const targetRoleDashboard = getRoleDashboardPath(loggedInUser.role);

      const fromPath = location.state?.from?.pathname;
      const canAccessFromPath = Boolean(
        fromPath &&
        !fromPath.includes('login') &&
        !fromPath.includes('access-denied') &&
        (fromPath.startsWith(targetRoleDashboard) || !fromPath.startsWith('/dashboard/'))
      );

      if (canAccessFromPath) {
        navigate(fromPath, { replace: true });
      } else {
        navigate(targetRoleDashboard, { replace: true });
      }
    } catch (err) {
      setErrorMessage(err.message || 'Authentication failed. Please verify credentials.');
    }
  };

  const loadStakeholderKey = (stakeholder) => {
    setValue('email', stakeholder.email, { shouldValidate: true });
    setValue('password', stakeholder.password, { shouldValidate: true });
    setActiveKeyLabel(stakeholder.label);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC]">
      <div className="max-w-5xl w-full space-y-6">
        
        {/* Top Header Badge */}
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#9ED0D5] bg-[#E4F1F2] px-3.5 py-1 text-xs font-semibold text-[#087F8C]">
            <ShieldCheck className="h-4 w-4" />
            <span>National E-Waste Circularity & Traceability Gateway</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172033] tracking-tight">
            Stakeholder Custody Sign In
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B]">
            Cryptographically anchored chain-of-custody platform compliant with CPCB Guidelines &amp; MoEFCC Rules.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Authentication Form */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#172033]">
                  Access Portal
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Enter registered institutional credentials to access your workspace.
                </p>
              </div>

              {activeKeyLabel && (
                <div className="rounded-lg border border-[#9ED0D5] bg-[#E4F1F2] p-2.5 text-xs text-[#087F8C] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#087F8C] shrink-0" />
                  <span>Key Loaded: <strong>{activeKeyLabel}</strong></span>
                </div>
              )}

              {errorMessage && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
                <div className="space-y-1">
                  <Label htmlFor="email" className="text-xs font-semibold text-[#172033]">
                    Official Email / Stakeholder ID
                  </Label>
                  <div className="relative">
                    <Input
                      id="email"
                      type="email"
                      placeholder="stakeholder@domain.gov.in"
                      autoComplete="email"
                      {...register('email')}
                      className="pl-9 text-xs sm:text-sm bg-[#F8FAFC]"
                      disabled={isSubmitting}
                    />
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  </div>
                  {errors.email && (
                    <p className="text-xs text-rose-600">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="password" className="text-xs font-semibold text-[#172033]">
                    Passkey / Security Phrase
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••••••"
                      autoComplete="current-password"
                      {...register('password')}
                      className="pl-9 text-xs sm:text-sm bg-[#F8FAFC]"
                      disabled={isSubmitting}
                    />
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  </div>
                  {errors.password && (
                    <p className="text-xs text-rose-600">{errors.password.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="default"
                  className="w-full h-9 font-semibold text-xs sm:text-sm shadow-xs gap-2"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Authenticating Signature...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Verified Workspace</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="pt-3 border-t border-slate-100 text-center space-y-1.5 text-xs text-[#64748B]">
                <div>
                  <span>Need to register a device? </span>
                  <Link to="/register" className="text-[#087F8C] hover:underline font-bold">
                    Create Customer Account &rarr;
                  </Link>
                </div>
                <div>
                  <Link to="/track" className="text-slate-600 hover:underline">
                    Public Tracking &amp; Verification Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Pre-Configured Enterprise Roles Directory */}
          <div className="lg:col-span-7 order-1 lg:order-2 space-y-3">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="text-xs uppercase font-bold text-[#172033] tracking-wider flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#087F8C]" />
                  <span>Authorized Stakeholder Key Directory</span>
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Select a certified regulatory role to load its pre-provisioned cryptographic keys:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {AUTHORIZED_STAKEHOLDERS.map((stakeholder) => {
                const Icon = stakeholder.icon;
                return (
                  <div
                    key={stakeholder.role}
                    onClick={() => loadStakeholderKey(stakeholder)}
                    className="p-3 rounded-xl border border-slate-200 bg-white hover:border-[#087F8C] hover:bg-[#F8FAFC] transition-all cursor-pointer flex items-center justify-between group shadow-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-slate-700 group-hover:text-[#087F8C] transition-colors shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-[#172033]">
                            {stakeholder.label}
                          </span>
                          <Badge variant={stakeholder.variant} className="text-[10px] py-0 px-1.5 font-semibold">
                            {stakeholder.badge}
                          </Badge>
                        </div>
                        <div className="text-[11px] font-mono text-[#087F8C] mt-0.5">
                          {stakeholder.email}
                        </div>
                        <p className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                          {stakeholder.desc}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs shrink-0 ml-2 border-slate-200 text-slate-700 group-hover:border-[#087F8C] group-hover:text-[#087F8C] font-semibold"
                    >
                      Load Key
                    </Button>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] text-[#64748B] flex items-center gap-2 shadow-xs">
              <Cpu className="h-4 w-4 text-[#087F8C] shrink-0" />
              <span>
                <strong>Proof verification:</strong> When the configured network and contract are available, recorded event digests can be checked against on-chain proofs.
              </span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
