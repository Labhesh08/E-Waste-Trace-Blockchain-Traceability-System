import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  UserPlus, 
  Mail, 
  Lock, 
  User, 
  MapPin, 
  Phone, 
  ArrowRight, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw, 
  ShieldCheck,
  Building2
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../context/AuthContext';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
  phone: z.string().trim().optional(),
  city: z.string().trim().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export function RegisterPage() {
  const { register: authRegister, user } = useAuth();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState(null);

  React.useEffect(() => {
    if (user) {
      navigate('/dashboard/customer', { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      phone: '',
      city: '',
    },
  });

  const onSubmit = async (data) => {
    setErrorMessage(null);
    try {
      await authRegister({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        phone: data.phone,
        city: data.city,
      });
      navigate('/dashboard/customer', { replace: true });
    } catch (err) {
      setErrorMessage(err.message || 'Registration failed. Please check your details.');
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC]">
      <div className="max-w-xl w-full">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#9ED0D5] bg-[#E4F1F2] px-3 py-1 text-xs font-semibold text-[#087F8C]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087F8C]" />
              <span>Consumer &amp; Asset Custodian Registry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172033] tracking-tight">
              Create Customer Account
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto">
              Register electronic devices, issue digital product passports, schedule doorstep pickups, and track circular recycling on blockchain.
            </p>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-700 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="fullName" className="text-xs font-semibold text-[#172033]">Full Name</Label>
                <div className="relative">
                  <Input
                    id="fullName"
                    placeholder="e.g. Aditi Sharma"
                    autoComplete="name"
                    {...register('fullName')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <User className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
                {errors.fullName && (
                  <p className="text-xs text-rose-600">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-[#172033]">Email Address</Label>
                <div className="relative">
                  <Input
                    id="email"
                    type="email"
                    placeholder="aditi@example.com"
                    autoComplete="email"
                    {...register('email')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
                {errors.email && (
                  <p className="text-xs text-rose-600">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-semibold text-[#172033]">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••••••"
                    autoComplete="new-password"
                    {...register('password')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
                {errors.password && (
                  <p className="text-xs text-rose-600">{errors.password.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword" className="text-xs font-semibold text-[#172033]">Confirm Password</Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="••••••••••••"
                    autoComplete="new-password"
                    {...register('confirmPassword')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
                {errors.confirmPassword && (
                  <p className="text-xs text-rose-600">{errors.confirmPassword.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="phone" className="text-xs font-semibold text-[#172033]">Phone Number (Optional)</Label>
                <div className="relative">
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    autoComplete="tel"
                    {...register('phone')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="city" className="text-xs font-semibold text-[#172033]">City / Region (Optional)</Label>
                <div className="relative">
                  <Input
                    id="city"
                    placeholder="e.g. Bengaluru, Mumbai"
                    {...register('city')}
                    className="pl-9 bg-[#F8FAFC]"
                    disabled={isSubmitting}
                  />
                  <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 text-xs text-[#64748B] flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#087F8C] shrink-0 mt-0.5" />
              <span>
                By registering, your account receives the standard <strong>Customer</strong> role with full access to device registration, digital product passports, doorstep pickups, and independent audit complaint filing.
              </span>
            </div>

            <Button
              type="submit"
              variant="default"
              className="w-full h-10 font-semibold text-sm shadow-xs gap-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Creating Customer Account...</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  <span>Complete Customer Registration</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <div className="pt-2 border-t border-slate-100 text-center text-xs text-[#64748B]">
            <span>Already have an account? </span>
            <Link to="/login" className="text-[#087F8C] hover:underline font-semibold">
              Sign In Here &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
