import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut } from 'lucide-react';
import { Button } from './ui/Button';
import { Wordmark } from './Wordmark';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const publicNavLinks = [
    { label: 'Lifecycle', path: '/#lifecycle' },
    { label: 'Verification', path: '/#verification' },
    { label: 'Track a device', path: '/track' },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#164E57] text-[#F1F0EB]">
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-5 sm:px-8 py-3.5">
        <Link to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89D0D7] rounded-sm">
          <Wordmark tone="light" />
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium" aria-label="Primary navigation">
          {publicNavLinks.map((link) => {
            const active = !link.path.startsWith('/#') && location.pathname.startsWith(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`transition-colors hover:text-white ${
                  active ? 'text-[#89D0D7]' : 'text-[#C8E4E7]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <Link to={getRoleDashboardPath(user.role)}>
                <Button
                  size="sm"
                  className="h-8 rounded-sm bg-[#087F8C] hover:bg-[#0A93A2] text-white text-xs font-medium px-3.5"
                >
                  Open workspace
                </Button>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 text-[#C8E4E7] hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-[13px] font-medium text-[#D8EBED] hover:text-white px-2 py-1 transition-colors"
              >
                Sign in
              </Link>
              <Link to="/register">
                <Button
                  size="sm"
                  className="h-8 rounded-sm bg-[#087F8C] hover:bg-[#0A93A2] text-white text-xs font-medium px-3.5"
                >
                  Register
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-1.5 text-[#F1F0EB] hover:bg-white/10 rounded-sm"
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#164E57] px-5 py-4 space-y-3">
          <nav className="flex flex-col space-y-2.5" aria-label="Mobile navigation">
            {publicNavLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm text-[#D8EBED] hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="pt-3 border-t border-white/10 flex gap-2">
            {user ? (
              <Link to={getRoleDashboardPath(user.role)} className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full h-9 text-xs bg-[#087F8C] text-white">Open workspace</Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full h-9 text-xs border-white/30 bg-transparent text-white hover:bg-white/10">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full h-9 text-xs bg-[#087F8C] text-white">Register</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
