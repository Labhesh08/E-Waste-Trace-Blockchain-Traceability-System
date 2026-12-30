import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, Home, QrCode } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function NotFoundPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 backdrop-blur-xl shadow-2xl text-center space-y-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F8FAFC] text-slate-400 border border-slate-200">
          <FileQuestion className="h-8 w-8 text-[#9EDDE3]" />
        </div>

        <div className="space-y-2">
          <Badge variant="outline" className="text-[11px] font-mono">
            404 NOT FOUND
          </Badge>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Page Not Found
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            The route or item record you requested does not exist or has been moved to a new destination.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link to="/" className="w-full sm:w-auto">
            <Button variant="gradient" className="w-full sm:w-auto h-11 gap-2">
              <Home className="h-4 w-4" />
              <span>Back Home</span>
            </Button>
          </Link>
          <Link to="/track" className="w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto h-11 gap-2 border-slate-200">
              <QrCode className="h-4 w-4 text-[#9EDDE3]" />
              <span>Track E-Waste</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
