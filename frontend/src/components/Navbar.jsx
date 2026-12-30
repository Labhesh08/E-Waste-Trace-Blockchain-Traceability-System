import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Menu,
  X,
  LogOut,
  Layers,
} from 'lucide-react';
import { Button } from './ui/Button';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const publicNavLinks = [
    { label: 'How it works', path: '/#lifecycle' },
    { label: 'Public tracking', path: '/track' },
  ];

  const isActive = (path) => {
    if (path.startsWith('/#')) return false;
    return location.pathname.startsWith(path);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#0B5A63] bg-[#164E57] text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#087F8C] text-white border border-white/15">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-base tracking-tight text-white">
              E-WASTE <span className="text-[#9EDDE3]">TRACE</span>
            </span>
            <span className="text-[10px] text-[#C8E4E7] tracking-wider uppercase font-medium">
              Custody &amp; Lifecycle Records
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Primary navigation">
          {publicNavLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`transition-colors hover:text-[#9EDDE3] ${
                isActive(link.path) ? 'text-[#9EDDE3] font-semibold' : 'text-white/90'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3 pl-2">
              <Link to={getRoleDashboardPath(user.role)}>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 text-xs font-semibold gap-1.5 bg-[#E4F1F2] text-[#164E57] hover:bg-white"
                >
                  <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Open Workspace</span>
                </Button>
              </Link>
              <div className="flex items-center gap-2 border-l border-white/20 pl-3">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-white leading-tight">
                    {user.fullName || user.email?.split('@')[0]}
                  </span>
                  <span className="text-[10px] uppercase font-mono text-[#9EDDE3]">
                    {user.role}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="h-8 w-8 text-white/80 hover:text-white hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button variant="ghost" size="sm" className="h-9 text-xs text-white hover:bg-white/10 hover:text-white font-semibold">
                  Sign In
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm" className="h-9 text-xs bg-[#087F8C] hover:bg-[#0A93A2] text-white border border-white/20 font-semibold">
                  Register Account
                </Button>
              </Link>
            </div>
          )}
        </div>

        <div className="flex md:hidden items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="text-white hover:bg-white/10 hover:text-white"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/15 bg-[#164E57] px-4 py-4 space-y-3">
          <nav className="flex flex-col space-y-2" aria-label="Mobile navigation">
            {publicNavLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className="py-2 text-sm font-medium text-white/90 hover:text-[#9EDDE3]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="pt-3 border-t border-white/15">
            {user ? (
              <div className="space-y-2">
                <div className="text-xs text-[#C8E4E7]">
                  Signed in as <strong>{user.fullName || user.email}</strong> ({user.role})
                </div>
                <Link to={getRoleDashboardPath(user.role)} onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full text-xs h-9 bg-[#087F8C] hover:bg-[#0A93A2] text-white">
                    Open Workspace
                  </Button>
                </Link>
                <Button
                  onClick={handleLogout}
                  variant="outline"
                  className="w-full text-xs h-9 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full text-xs h-9 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full text-xs h-9 bg-[#087F8C] hover:bg-[#0A93A2] text-white">
                    Register
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
