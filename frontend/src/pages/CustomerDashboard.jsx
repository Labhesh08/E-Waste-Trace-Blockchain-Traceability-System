import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Laptop, 
  Smartphone, 
  PlusCircle, 
  QrCode, 
  CheckCircle2, 
  Clock, 
  Truck,
  RotateCw,
  Layers,
  ArrowRight,
  AlertCircle,
  PackageCheck,
  Calendar,
  ShieldAlert,
  ShieldCheck,
  FileText
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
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
        setStats(res.data.stats || {
          totalRegistered: 0,
          awaitingPickup: 0,
          inProcessing: 0,
          completedRecycling: 0,
        });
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
        return <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 font-medium">Registered</Badge>;
      case 'pickup_requested':
        return <Badge variant="outline" className="border-amber-200 text-amber-700 bg-amber-50 font-medium">Pickup Scheduled</Badge>;
      case 'collected':
      case 'in_transit':
        return <Badge variant="outline" className="border-cyan-200 text-cyan-700 bg-cyan-50 font-medium">In Transit</Badge>;
      case 'received_by_recycler':
      case 'inspected':
      case 'dismantled':
      case 'materials_recovered':
        return <Badge variant="outline" className="border-purple-200 text-purple-700 bg-purple-50 font-medium">At Recycler</Badge>;
      case 'recycled':
        return <Badge variant="emerald" className="font-medium">Recycled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <DashboardLayout
      currentRole="customer"
      title="Customer Workspace"
      subtitle={`Welcome back, ${user?.fullName || 'Valued User'}. Track your registered electronic assets through certified circular recycling.`}
      actions={
        <div className="flex items-center gap-2">
          <Button
            onClick={() => navigate('/dashboard/customer/register')}
            variant="default"
            size="sm"
            className="gap-2 font-semibold shadow-xs"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Register New Device</span>
          </Button>
        </div>
      }
    >
      {/* Quick Action Navigation Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          to="/dashboard/customer/register"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-[#9ED0D5] bg-[#E4F1F2] hover:bg-[#D1E7E9] transition-all group shadow-xs"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#087F8C] text-white group-hover:scale-105 transition-transform">
            <PlusCircle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#172033] group-hover:text-[#087F8C] transition-colors">Register Device</div>
            <div className="text-[11px] text-[#64748B]">Issue Digital Passport</div>
          </div>
        </Link>

        <Link
          to="/dashboard/customer/items"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-all group shadow-xs"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 border border-blue-100 group-hover:scale-105 transition-transform">
            <PackageCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#172033] group-hover:text-blue-700 transition-colors">My Devices</div>
            <div className="text-[11px] text-[#64748B]">View all {stats.totalRegistered} items</div>
          </div>
        </Link>

        <Link
          to="/dashboard/customer/pickups"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-all group shadow-xs"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 border border-amber-100 group-hover:scale-105 transition-transform">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#172033] group-hover:text-amber-700 transition-colors">Pickup Requests</div>
            <div className="text-[11px] text-[#64748B]">{stats.awaitingPickup} pending pickup</div>
          </div>
        </Link>

        <Link
          to="/dashboard/customer/complaints"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-all group shadow-xs"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700 border border-rose-100 group-hover:scale-105 transition-transform">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#172033] group-hover:text-rose-700 transition-colors">Complaints &amp; Audit</div>
            <div className="text-[11px] text-[#64748B]">Dispute &amp; investigate</div>
          </div>
        </Link>
      </div>

      {/* Error Banner with Retry */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between text-rose-800 shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <Button onClick={fetchDashboardData} variant="outline" size="sm" className="gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-100">
            <RotateCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Real Statistics Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Total Registered */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Total Registered
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#172033] mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.totalRegistered}
              </div>
              <p className="text-xs text-[#64748B] mt-1">Laptops, phones &amp; electronics</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
              <PackageCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 2: Awaiting Pickup */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Awaiting Pickup
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#172033] mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.awaitingPickup}
              </div>
              <p className="text-xs text-[#64748B] mt-1">Pending doorstep collection</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-100">
              <Truck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 3: In Processing */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-700">
                In Custody Transit
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#172033] mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.inProcessing}
              </div>
              <p className="text-xs text-[#64748B] mt-1">Transit, triage &amp; dismantling</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 border border-cyan-100">
              <RotateCw className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 4: Completed Recycling */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#087F8C]">
                Recycling Completed
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#172033] mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.completedRecycling}
              </div>
              <p className="text-xs text-[#64748B] mt-1">Verified circular recovery</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#C6DCE0]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Area: Recent Items & Recent Journey Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols): Recent Items */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-[#087F8C]" />
                <span>My Registered Items</span>
              </h2>
              <p className="text-xs text-[#64748B]">Your registered e-waste custody assets</p>
            </div>
            <Link
              to="/dashboard/customer/items"
              className="text-xs font-semibold text-[#087F8C] hover:text-[#164E57] flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-8 text-center text-[#64748B] rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#087F8C] border-t-transparent mb-2" />
              <p className="text-xs">Loading items...</p>
            </div>
          ) : recentItems.length === 0 ? (
            <Card className="bg-white border-slate-200 text-center p-8 shadow-xs">
              <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl bg-slate-100 text-[#64748B] mb-3">
                <PackageCheck className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-[#172033]">No Registered E-Waste Items Yet</h3>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto mt-1 mb-4">
                You haven't registered any electronic devices. Register your laptop, phone, or electronics to track its circular recycling journey.
              </p>
              <Button
                onClick={() => navigate('/dashboard/customer/register')}
                variant="default"
                size="sm"
                className="gap-2 font-semibold"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Register Your First Item</span>
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {recentItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white hover transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] text-slate-700 border border-slate-200">
                      {item.device_type === 'laptop' ? (
                        <Laptop className="h-5 w-5 text-blue-600" />
                      ) : (
                        <Smartphone className="h-5 w-5 text-[#087F8C]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#087F8C] tracking-wider">
                          {item.waste_code}
                        </span>
                        {getStatusBadge(item.current_status)}
                      </div>
                      <div className="text-sm font-semibold text-[#172033] truncate mt-0.5">
                        {item.brand} {item.model || ''}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Registered on {new Date(item.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    {item.current_status === 'registered' && (
                      <Button
                        onClick={() => navigate(`/dashboard/customer/items/${item.id}/pickup`)}
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-amber-300 text-amber-800 hover:bg-amber-50 gap-1 font-medium"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>Request Pickup</span>
                      </Button>
                    )}
                    <Button
                      onClick={() => navigate(`/dashboard/customer/items/${item.id}`)}
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
                    >
                      <span>Details</span>
                      <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column (1 col): Recent Journey Updates */}
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Clock className="h-5 w-5 text-cyan-700" />
              <span>Recent Custody Events</span>
            </h2>
            <p className="text-xs text-[#64748B]">Chronological lifecycle milestones</p>
          </div>

          {loading ? (
            <div className="p-8 text-center text-[#64748B] rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent mb-2" />
              <p className="text-xs">Loading updates...</p>
            </div>
          ) : recentUpdates.length === 0 ? (
            <Card className="bg-white border-slate-200 p-6 text-center text-[#64748B] shadow-xs">
              <Clock className="h-8 w-8 mx-auto text-slate-400 mb-2" />
              <p className="text-xs">No recent journey events logged yet.</p>
            </Card>
          ) : (
            <Card className="bg-white border-slate-200 divide-y divide-slate-100 shadow-xs">
              {recentUpdates.map((update) => (
                <div key={update.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#087F8C]">
                      {update.waste_code}
                    </span>
                    <span className="text-[10px] text-[#64748B]">
                      {new Date(update.occurred_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="font-medium text-[#172033]">
                    {update.event_description}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#64748B]">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#087F8C]" />
                    <span className="uppercase font-semibold tracking-wider text-[#64748B]">
                      Status: {update.new_status}
                    </span>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
