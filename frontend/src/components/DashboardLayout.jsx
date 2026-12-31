import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  ShieldCheck, 
  LayoutDashboard, 
  Package, 
  PackageCheck,
  CalendarClock, 
  Truck, 
  Factory, 
  Clock, 
  QrCode, 
  Award, 
  ShieldAlert, 
  FileText, 
  Users, 
  Settings, 
  LogOut, 
  Menu, 
  X, 
  Bell,
  Search,
  ChevronRight,
  ExternalLink,
  Laptop,
  Smartphone,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  BookOpen
} from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Wordmark } from './Wordmark';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../lib/routes';
import { QrScannerModal } from './QrScannerModal';
import { QuickGuideModal } from './QuickGuideModal';
import { api } from '../lib/api';

function getRoleNavigation(role) {
  switch (role) {
    case 'collector':
      return [
        {
          group: 'Collection Hub',
          items: [
            {
              label: 'Assigned Pickups',
              path: '/dashboard/collector',
              icon: Truck,
            },
            {
              label: 'Dispute & Grievance Desk',
              path: '/dashboard/customer/complaints',
              icon: ShieldAlert,
            },
          ],
        },
        {
          group: 'Verification & Ledger',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
          ],
        },
      ];
    case 'transporter':
      return [
        {
          group: 'Transit Logistics',
          items: [
            {
              label: 'Assigned Shipments',
              path: '/dashboard/transporter',
              icon: Truck,
            },
          ],
        },
        {
          group: 'Verification & Ledger',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
          ],
        },
      ];
    case 'recycler':
      return [
        {
          group: 'Recycler Facility',
          items: [
            {
              label: 'Recycler Operations Desk',
              path: '/dashboard/recycler',
              icon: Factory,
            },
            {
              label: 'Doorstep Pickups',
              path: '/dashboard/recycler?tab=pickups',
              icon: Truck,
            },
            {
              label: 'Dispute & Grievance Desk',
              path: '/dashboard/recycler?tab=disputes',
              icon: ShieldAlert,
            },
          ],
        },
        {
          group: 'Verification & Ledger',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
          ],
        },
      ];
    case 'authority':
      return [
        {
          group: 'Independent Oversight',
          items: [
            {
              label: 'Forensic Audit Desk',
              path: '/dashboard/authority',
              icon: FileText,
            },
            {
              label: 'Grievance Investigations',
              path: '/dashboard/authority?tab=complaints',
              icon: ShieldAlert,
            },
          ],
        },
        {
          group: 'Verification & Ledger',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
          ],
        },
      ];
    case 'admin':
      return [
        {
          group: 'Platform Governance',
          items: [
            {
              label: 'System Admin & Health',
              path: '/dashboard/admin',
              icon: Settings,
            },
            {
              label: 'Recycler Operations',
              path: '/dashboard/recycler',
              icon: Factory,
            },
            {
              label: 'Auditor Oversight Desk',
              path: '/dashboard/authority',
              icon: FileText,
            },
            {
              label: 'Grievances & Disputes',
              path: '/dashboard/customer/complaints',
              icon: ShieldAlert,
            },
          ],
        },
        {
          group: 'Verification & Ledger',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
          ],
        },
      ];
    case 'customer':
    default:
      return [
        {
          group: 'Customer Operations',
          items: [
            {
              label: 'Customer Overview',
              path: '/dashboard/customer',
              icon: LayoutDashboard,
            },
            {
              label: 'My Registered Devices',
              path: '/dashboard/customer/items',
              icon: Package,
            },
            {
              label: 'Register New Device',
              path: '/dashboard/customer/register',
              icon: PackageCheck,
            },
            {
              label: 'Pickup Requests',
              path: '/dashboard/customer/pickups',
              icon: CalendarClock,
            },
          ],
        },
        {
          group: 'Trust & Verification',
          items: [
            {
              label: 'Blockchain Ledger Audit',
              path: '/verification',
              icon: ShieldCheck,
            },
            {
              label: 'Complaints & Grievances',
              path: '/dashboard/customer/complaints',
              icon: ShieldAlert,
            },
          ],
        },
      ];
  }
}

export function DashboardLayout({ children, currentRole, title, subtitle, actions }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [scannedDevice, setScannedDevice] = useState(null);
  const [isLookupLoading, setIsLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, enterDemoRole, resetDemoWorkspace } = useAuth();

  const effectiveRole = user?.role || currentRole || 'customer';
  const navigationGroups = getRoleNavigation(effectiveRole);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleScanSuccess = async (scannedToken) => {
    setIsScannerOpen(false);
    setIsLookupLoading(true);
    setLookupError(null);
    try {
      const res = await api.get(`/public/tracking/${encodeURIComponent(scannedToken)}`);
      if (res.data?.success && res.data.item) {
        setScannedDevice(res.data.item);
      } else {
        setLookupError('Device information could not be found for the scanned QR code.');
      }
    } catch (err) {
      setLookupError(err.response?.data?.message || 'Failed to retrieve device information. Please check the QR code.');
    } finally {
      setIsLookupLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F0EB] text-[#334155] flex flex-col md:flex-row antialiased font-sans">
      
      {/* Mobile Top Bar */}
      <div className="md:hidden sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[#0B5A63] bg-[#164E57] text-white px-4">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-1.5 text-white hover:bg-white/10 rounded-md"
            aria-label="Open Navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Wordmark tone="light" compact />
        </div>
        <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-white/15 text-[#E4F1F2] font-semibold">
          {effectiveRole}
        </span>
      </div>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Enterprise Left Sidebar — Deep Petroleum & Teal */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 flex-col border-r border-[#0B5A63] bg-[#164E57] text-white p-4 transition-transform duration-200 md:static md:flex ${
        sidebarOpen ? 'translate-x-0 flex' : '-translate-x-full md:translate-x-0'
      }`}>
        {/* Logo / Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/15">
          <Link to={getRoleDashboardPath(effectiveRole)} className="flex items-center">
            <Wordmark tone="light" compact subtitle="Operations" />
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-1 text-white/70 hover:text-white md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Current User Quick Badge */}
        <div className="py-2.5 px-2.5 my-3 rounded-md bg-white/10 border border-white/15 flex items-center justify-between">
          <div className="truncate">
            <div className="text-[11px] font-bold text-white truncate">
              {user?.fullName || user?.email || 'Authenticated User'}
            </div>
            <div className="text-[10px] text-[#C8E4E7] capitalize">
              {effectiveRole} Workspace
            </div>
          </div>
          <span className="bg-[#087F8C] text-white text-[10px] py-0.5 px-1.5 rounded-sm uppercase font-mono font-semibold">
            {effectiveRole.slice(0, 3)}
          </span>
        </div>

        {/* Navigation Groups Filtered by Role */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
          {navigationGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#9EDDE3]/80">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const currentFullPath = location.pathname + (location.search || '');
                const hasQuery = item.path.includes('?');
                const isActive = hasQuery
                  ? currentFullPath === item.path
                  : (location.pathname === item.path && (!location.search || location.search === '')) ||
                    (!['/dashboard', '/dashboard/customer', '/dashboard/authority', '/dashboard/recycler', '/dashboard/admin'].includes(item.path) && location.pathname.startsWith(item.path + '/'));

                return (
                  <Link
                    key={item.label}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#087F8C] text-white font-semibold'
                        : 'text-[#DCEEEF] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#9EDDE3]'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* Sidebar Footer Logout */}
        <div className="pt-3 border-t border-white/15">
          <button
            onClick={handleLogout}
            className="w-full flex h-8 items-center gap-2 rounded-md px-2 text-xs font-semibold text-[#DCEEEF] hover:bg-[#B94C45]/90 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out Workspace</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Enterprise Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 shadow-xs">
          {/* Breadcrumbs / Context */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-500 min-w-0">
            <Link to="/dashboard" className="hidden sm:inline hover:text-slate-900 font-medium shrink-0">
              Enterprise Platform
            </Link>
            <ChevronRight className="hidden sm:inline h-3 w-3 text-slate-300 shrink-0" />
            <span className="font-semibold text-slate-900 capitalize truncate">
              {effectiveRole} Workspace
            </span>
            {title && (
              <>
                <ChevronRight className="hidden md:inline h-3 w-3 text-slate-300 shrink-0" />
                <span className="hidden md:inline text-slate-700 font-semibold truncate max-w-[220px]">
                  {title}
                </span>
              </>
            )}
          </div>

          {/* Header Right: Quick Guide, Scan QR Tool, Notification & Authenticated User */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-[#164E57] hover:bg-[#E4F1F2] gap-1.5 font-medium"
              title="Open Quick Guide"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#087F8C]" />
              <span className="hidden md:inline">Quick Guide</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                setLookupError(null);
                setScannedDevice(null);
                setIsScannerOpen(true);
              }}
              variant="outline"
              size="sm"
              className="h-8 text-xs border-slate-300 text-slate-700 hover:bg-slate-50 gap-1.5 font-semibold"
            >
              <QrCode className="h-3.5 w-3.5 text-[#087F8C]" />
              <span className="hidden sm:inline">Scan Device QR</span>
            </Button>

            <button
              type="button"
              className="relative p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
              title="Operational Notifications"
              aria-label="Operational Notifications"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#087F8C]"></span>
            </button>

            <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
              <div className="text-right hidden sm:block">
                <div className="text-xs font-bold text-slate-900 leading-tight">
                  {user?.fullName || user?.email?.split('@')[0]}
                </div>
                <div className="text-[10px] text-slate-500 font-mono capitalize">
                  {effectiveRole}
                </div>
              </div>
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-700 text-xs font-bold uppercase border border-slate-200">
                {user?.fullName?.charAt(0) || user?.email?.charAt(0) || 'U'}
              </div>
            </div>
          </div>
        </header>

        {/* Persistent DEMO MODE banner when using a short-lived demo session */}
        {user?.isDemo && (
          <div className="bg-[#FEF9EC] border-b border-[#D99A25]/40 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78540D]">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#D99A25] text-white">
                Demo Mode
              </span>
              {user?.workspaceCode && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[#D99A25]/50 bg-white text-[#164E57]">
                  {user.workspaceCode}
                </span>
              )}
              <span>
                Isolated synthetic sandbox (auto-expires after 30 min). Admin mutations are read-only.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resetDemoWorkspace();
                    window.location.reload();
                  } catch {
                    // keep current session
                  }
                }}
                className="text-[11px] font-medium px-2 h-7 rounded border border-[#D99A25]/50 bg-white hover:bg-[#FEF9EC] text-[#164E57]"
              >
                Reset Sandbox
              </button>
              <label htmlFor="demo-role-switch" className="sr-only">Switch demo role</label>
              <select
                id="demo-role-switch"
                value={effectiveRole}
                onChange={async (e) => {
                  const nextRole = e.target.value;
                  try {
                    const nextUser = await enterDemoRole(nextRole, { deferState: true });
                    window.location.assign(getRoleDashboardPath(nextUser.role));
                  } catch {
                    // keep current session
                  }
                }}
                className="h-7 px-2 rounded border border-[#D99A25]/50 bg-white text-[#164E57] text-[11px] font-medium"
              >
                <option value="customer">Consumer</option>
                <option value="collector">Collector</option>
                <option value="transporter">Transporter</option>
                <option value="recycler">Recycler</option>
                <option value="authority">Authority</option>
                <option value="admin">Admin (Read-only)</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/demo');
                }}
                className="text-[11px] font-semibold underline hover:text-[#164E57]"
              >
                Exit Demo
              </button>
            </div>
          </div>
        )}

        {/* Page Content Header */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {(title || actions) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                {title && (
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex items-center gap-2 shrink-0">
                  {actions}
                </div>
              )}
            </div>
          )}

          {children}
        </main>
      </div>

      {/* QR Scanner Camera Modal */}
      {isScannerOpen && (
        <QrScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onScanSuccess={handleScanSuccess}
        />
      )}

      {/* Loading Modal for QR Device Info */}
      {isLookupLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200 text-center space-y-3 max-w-sm w-full">
            <RefreshCw className="h-8 w-8 text-[#087F8C] animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">Loading Device Hardware Passport...</h3>
            <p className="text-xs text-slate-500">Retrieving verified hardware specifications and component details.</p>
          </div>
        </div>
      )}

      {/* Error Modal for QR Device Info */}
      {lookupError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200 text-center space-y-3 max-w-md w-full">
            <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Device Lookup Failed</h3>
            <p className="text-xs text-slate-600">{lookupError}</p>
            <div className="pt-2 flex justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLookupError(null)}
                className="text-xs"
              >
                Close
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setLookupError(null);
                  setIsScannerOpen(true);
                }}
                className="text-xs font-semibold"
              >
                Scan Another QR
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Device Hardware Passport Modal (Info Only, No Tracking Journey) */}
      {scannedDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-8">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-[#E4F1F2] text-[#164E57]">
                  {scannedDevice.deviceCategory === 'laptop' ? (
                    <Laptop className="h-4 w-4" />
                  ) : (
                    <Smartphone className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Device Hardware Passport</h3>
                  <p className="text-[11px] text-slate-500">Verified Hardware Specifications</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScannedDevice(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body: Device Hardware Specs Only */}
            <div className="p-6 space-y-4 text-xs">
              {/* Device Header Info */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">E-Waste Identifier</span>
                  <div className="font-mono text-xs font-bold text-[#087F8C]">{scannedDevice.trackingReference}</div>
                </div>
                <Badge variant="emerald" className="capitalize text-[10px]">
                  {scannedDevice.currentStatus ? scannedDevice.currentStatus.replace(/_/g, ' ') : 'Registered'}
                </Badge>
              </div>

              {/* Hardware Specifications Grid */}
              <div className="grid grid-cols-2 gap-3.5 bg-white border border-slate-200 rounded-xl p-4">
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Brand &amp; Model</span>
                  <p className="font-bold text-slate-900 text-sm mt-0.5">
                    {scannedDevice.brand} {scannedDevice.model || ''}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Device Category</span>
                  <p className="font-semibold text-slate-800 capitalize mt-0.5">
                    {scannedDevice.deviceCategory ? scannedDevice.deviceCategory.replace('_', ' ') : 'Electronics'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Physical Condition</span>
                  <p className="font-semibold text-slate-800 capitalize mt-0.5">
                    {scannedDevice.condition ? scannedDevice.condition.replace(/_/g, ' ') : 'Good'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Calibrated Weight</span>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {scannedDevice.approximateWeightGrams ? `${scannedDevice.approximateWeightGrams}g` : 'Standard'}
                  </p>
                </div>
                {scannedDevice.maskedImei && (
                  <div className="col-span-2 pt-2 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 font-medium">Masked Serial / IMEI</span>
                    <p className="font-mono font-semibold text-slate-700 mt-0.5">
                      {scannedDevice.maskedImei}
                    </p>
                  </div>
                )}
                {scannedDevice.registeredAt && (
                  <div className="col-span-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Registration Date:</span>
                    <span className="font-medium text-slate-800">
                      {new Date(scannedDevice.registeredAt).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-md bg-[#E4F1F2] border border-[#9ED0D5] text-[11px] text-[#164E57] flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087F8C] shrink-0 mt-0.5" />
                <span>Device hardware details loaded from the registry. A record hash does not independently verify physical custody.</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setScannedDevice(null);
                  setIsScannerOpen(true);
                }}
                className="text-xs border-slate-300 text-slate-700 font-medium gap-1.5"
              >
                <QrCode className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>Scan Another</span>
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => setScannedDevice(null)}
                className="text-xs font-semibold px-4"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <QuickGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        role={effectiveRole}
      />

    </div>
  );
}
