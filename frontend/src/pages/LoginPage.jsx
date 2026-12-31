import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { ArrowRight, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [errorMessage, setErrorMessage] = useState(null);

  React.useEffect(() => {
    if (user) {
      navigate(getRoleDashboardPath(user.role), { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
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
      setErrorMessage(err.message || 'Authentication failed. Please verify your email and password.');
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-5 sm:px-8 bg-[#F1F0EB]">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F8C]">
            Account access
          </p>
          <h1 className="mt-2 font-heading text-2xl sm:text-3xl font-bold text-[#164E57]">
            Sign in to E-Waste Trace
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Use your registered email and password to open your authorized workspace.
          </p>
        </div>

        <div className="border-t border-[#CBD5E1] pt-6">
          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-sm border border-[#B94C45]/40 bg-[#FBECEB] p-3 text-xs text-[#B94C45] flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold text-[#1E293B]">
                Email address
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                {...register('email')}
                className="h-10 text-sm bg-white border-[#CBD5E1]"
                disabled={isSubmitting}
              />
              {errors.email && (
                <p className="text-xs text-[#B94C45]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold text-[#1E293B]">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                {...register('password')}
                className="h-10 text-sm bg-white border-[#CBD5E1]"
                disabled={isSubmitting}
              />
              {errors.password && (
                <p className="text-xs text-[#B94C45]">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full h-10 rounded-sm bg-[#087F8C] hover:bg-[#164E57] text-white font-medium text-sm gap-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#CBD5E1] flex flex-col gap-2 text-xs text-[#475569]">
            <div>
              New consumer?{' '}
              <Link to="/register" className="text-[#087F8C] hover:text-[#164E57] font-semibold">
                Create a consumer account &rarr;
              </Link>
            </div>
            <div>
              <Link to="/demo" className="text-[#087F8C] hover:text-[#164E57] font-semibold">
                Explore guided demo &amp; 6 role workspaces &rarr;
              </Link>
            </div>
            <div>
              <Link to="/track" className="text-[#64748B] hover:text-[#164E57]">
                Track a device without signing in
              </Link>
            </div>
            <p className="text-[11px] text-[#64748B] mt-2">
              Operational accounts (collector, transporter, recycler, authority, administrator) are provisioned by an administrator.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

