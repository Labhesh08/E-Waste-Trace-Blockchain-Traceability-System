import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Laptop,
  Smartphone,
  PlusCircle,
  Truck,
  RotateCw,
  ArrowRight,
  AlertCircle,
  PackageCheck,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function CustomerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    totalRegistered: 0,
    awaitingPickup: 0,
    inProcessing: 0,
    completedRecycling: 0,
  });
  const [recentItems, setRecentItems] = useState([]);
  const [recentUpdates, setRecentUpdates] = useState([]);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/ewaste/dashboard-stats');
      if (res.data.success) {
        setStats(
          res.data.stats || {
            totalRegistered: 0,
            awaitingPickup: 0,
            inProcessing: 0,
            completedRecycling: 0,
          }
        );
        setRecentItems(res.data.recentItems || []);
        setRecentUpdates(res.data.recentJourneyUpdates || []);
      }
    } catch (err) {
      console.error('Error fetching customer dashboard data:', err);
      setError(err.response?.data?.message || 'Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'registered':
        return <Badge variant="outline">Registered</Badge>;
      case 'pickup_requested':
        return <Badge variant="amber">Pickup Requested</Badge>;
      case 'collected':
      case 'in_transit':
        return <Badge variant="cyan">In Transit</Badge>;
      case 'received_by_recycler':
      case 'inspected':
      case 'dismantled':
      case 'materials_recovered':
        return <Badge variant="teal">At Recycler</Badge>;
      case 'recycled':
        return <Badge variant="emerald">Recycled</Badge>;
      default:
        return <Badge variant="outline">{status?.replace(/_/g, ' ')}</Badge>;
    }
  };

  return (
    <DashboardLayout
      currentRole="customer"
      title="Consumer Workspace"
      subtitle={`Signed in as ${user?.fullName || 'Consumer'}. Register devices, request doorstep pickups, and open your device passports.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/dashboard/customer/pickups">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs border-slate-300 text-[#164E57]">
              <Truck className="h-3.5 w-3.5" />
              <span>Pickups</span>
            </Button>
          </Link>
          <Link to="/dashboard/customer/complaints">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs border-slate-300 text-[#164E57]">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Complaints</span>
            </Button>
          </Link>
          <Button
            onClick={() => navigate('/dashboard/customer/register')}
            variant="default"
            size="sm"
            className="gap-1.5 font-semibold text-xs bg-[#087F8C] hover:bg-[#164E57] text-white"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Register Device</span>
          </Button>
        </div>
      }
    >
      {/* Error Banner with Retry */}
      {error && (
        <div className="rounded-sm border border-[#B94C45]/40 bg-[#FBECEB] px-4 py-3 flex items-center justify-between gap-3 text-[#B94C45] text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <Button onClick={fetchDashboardData} variant="outline" size="sm" className="h-7 gap-1 border-[#B94C45]/40 text-[#B94C45]">
            <RotateCw className="h-3 w-3" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Compact Typographic Metrics Strip (replaces 8 stacked cards) */}
      <div className="border-y border-[#CBD5E1] py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x divide-[#CBD5E1]">
        <div className="lg:pr-6">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#64748B] block">
            Registered Devices
          </span>
          <div className="font-heading text-2xl font-bold text-[#164E57] mt-0.5 tabular-nums">
            {loading ? '—' : stats.totalRegistered}
          </div>
        </div>
        <div className="lg:px-6">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A6E14] block">
            Awaiting Pickup
          </span>
          <div className="font-heading text-2xl font-bold text-[#164E57] mt-0.5 tabular-nums">
            {loading ? '—' : stats.awaitingPickup}
          </div>
        </div>
        <div className="lg:px-6">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#087F8C] block">
            In Custody Transit
          </span>
          <div className="font-heading text-2xl font-bold text-[#164E57] mt-0.5 tabular-nums">
            {loading ? '—' : stats.inProcessing}
          </div>
        </div>
        <div className="lg:pl-6">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#087F8C] block">
            Recycling Completed
          </span>
          <div className="font-heading text-2xl font-bold text-[#087F8C] mt-0.5 tabular-nums">
            {loading ? '—' : stats.completedRecycling}
          </div>
        </div>
      </div>

      {/* Primary Operational Workspace: Devices List + Custody Activity Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-8 items-start">
        {/* Left: Registered Devices (above the fold on laptop & desktop) */}
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-4 pb-2 border-b border-[#CBD5E1]">
            <div>
              <h2 className="font-heading text-base font-bold text-[#164E57]">
                My Registered Devices
              </h2>
              <p className="text-xs text-[#64748B]">
                Select any device to inspect its custody timeline, QR passport, evidence, or certificate.
              </p>
            </div>
            <Link
              to="/dashboard/customer/items"
              className="text-xs font-semibold text-[#087F8C] hover:text-[#164E57] flex items-center gap-1 shrink-0"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              <RotateCw className="h-5 w-5 animate-spin mx-auto text-[#087F8C] mb-2" />
              Loading devices...
            </div>
          ) : recentItems.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-[#CBD5E1] rounded-sm bg-white/60">
              <PackageCheck className="h-8 w-8 mx-auto text-[#64748B] mb-2" />
              <h3 className="text-sm font-semibold text-[#164E57]">No registered devices yet</h3>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto mt-1 mb-4">
                Register a laptop or mobile phone to receive a public tracking token and schedule pickup.
              </p>
              <Button
                onClick={() => navigate('/dashboard/customer/register')}
                size="sm"
                className="gap-1.5 bg-[#087F8C] hover:bg-[#164E57] text-white"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Register your first device</span>
              </Button>
            </div>
          ) : (
            <div className="bg-white border border-[#CBD5E1] rounded-sm divide-y divide-slate-200 overflow-hidden">
              {recentItems.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#E4F1F2] text-[#164E57]">
                      {item.device_type === 'laptop' ? (
                        <Laptop className="h-4 w-4" />
                      ) : (
                        <Smartphone className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#087F8C]">
                          {item.waste_code}
                        </span>
                        {getStatusBadge(item.current_status)}
                      </div>
                      <div className="text-sm font-semibold text-[#172033] truncate mt-0.5">
                        {item.brand} {item.model || ''}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Registered {new Date(item.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    {item.current_status === 'registered' && (
                      <Button
                        onClick={() => navigate(`/dashboard/customer/items/${item.id}/pickup`)}
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-[#D99A25]/60 text-[#8F6412] hover:bg-[#FDF6E7] gap-1"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>Request Pickup</span>
                      </Button>
                    )}
                    <Button
                      onClick={() => navigate(`/dashboard/customer/items/${item.id}`)}
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs border-slate-300 text-[#164E57] hover:bg-[#E4F1F2] gap-1 font-medium"
                    >
                      <span>Passport</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Chronological Custody Activity Rail */}
        <section className="space-y-3">
          <div className="pb-2 border-b border-[#CBD5E1]">
            <h2 className="font-heading text-base font-bold text-[#164E57]">
              Recent Custody Activity
            </h2>
            <p className="text-xs text-[#64748B]">Latest recorded lifecycle events across your devices.</p>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-[#64748B]">Loading activity...</div>
          ) : recentUpdates.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] border border-dashed border-[#CBD5E1] rounded-sm bg-white/60">
              <Clock className="h-6 w-6 mx-auto text-slate-400 mb-1.5" />
              No lifecycle events recorded yet.
            </div>
          ) : (
            <ol className="relative border-l border-[#CBD5E1] ml-2 pl-5 space-y-4">
              {recentUpdates.map((update) => (
                <li key={update.id} className="relative text-xs">
                  <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#087F8C] ring-4 ring-[#F1F0EB]" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#087F8C]">
                      {update.waste_code}
                    </span>
                    <span className="text-[10px] text-[#64748B] tabular-nums">
                      {new Date(update.occurred_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[#172033] leading-snug mt-0.5">{update.event_description}</p>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block mt-0.5">
                    {update.new_status?.replace(/_/g, ' ')}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
