import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RefreshCw } from 'lucide-react';

export function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex items-center gap-3 bg-white border border-slate-200 p-6 rounded-2xl shadow-xl">
          <RefreshCw className="h-6 w-6 text-[#9EDDE3] animate-spin" />
          <span className="text-sm font-medium text-slate-300">Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/access-denied" state={{ requiredRoles: allowedRoles, userRole: user.role }} replace />;
  }

  return children;
}
