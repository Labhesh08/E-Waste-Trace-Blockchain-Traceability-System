import React from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut, Home, Lock } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

export function AccessDeniedPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const requiredRoles = location.state?.requiredRoles || [];
  const currentRole = user?.role || 'anonymous';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC]">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <Badge variant="rose" className="gap-1.5 uppercase tracking-wider text-[11px] bg-rose-50 text-rose-700 border-rose-200">
            <Lock className="h-3 w-3" />
            <span>403 Forbidden</span>
          </Badge>
          <h1 className="text-2xl font-extrabold text-[#172033] tracking-tight">
            Access Denied
          </h1>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Your authenticated account does not have permission to access this resource or dashboard.
          </p>
        </div>

        {/* Roles Details Box */}
        <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-200 text-xs space-y-2 text-left">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 font-medium">Your Current Role:</span>
            <Badge variant="emerald" className="capitalize font-mono">
              {currentRole}
            </Badge>
          </div>
          {requiredRoles.length > 0 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-slate-600 font-medium">Required Role(s):</span>
              <div className="flex gap-1.5 flex-wrap">
                {requiredRoles.map((r) => (
                  <Badge key={r} variant="outline" className="capitalize text-[10px] text-slate-700 bg-white border-slate-300 font-medium">
                    {r}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5 pt-2">
          {user && (
            <Link to={getRoleDashboardPath(user.role)}>
              <Button variant="default" className="w-full h-10 font-semibold gap-2">
                <Home className="h-4 w-4" />
                <span>Go to My {user.role.toUpperCase()} Workspace</span>
              </Button>
            </Link>
          )}

          <Button
            variant="outline"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="w-full h-10 gap-2 border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold"
          >
            <LogOut className="h-4 w-4 text-rose-600" />
            <span>Sign Out &amp; Switch Account</span>
          </Button>

          <Link to="/">
            <Button variant="ghost" size="sm" className="w-full text-xs text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              <span>Back to Home</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
