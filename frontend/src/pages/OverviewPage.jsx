import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  PackageCheck, 
  Truck, 
  RotateCw, 
  CheckCircle2, 
  ShieldCheck, 
  ShieldAlert, 
  PlusCircle, 
  Search, 
  ArrowRight, 
  Clock, 
  AlertCircle, 
  Cpu, 
  FileText, 
  Building,
  Laptop,
  Smartphone
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function OverviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    totalRegistered: 0,
    awaitingPickup: 0,
    inProcessing: 0,
    completedRecycling: 0,
  });
  const [authorityStats, setAuthorityStats] = useState(null);
  const [recentItems, setRecentItems] = useState([]);
  const [recentUpdates, setRecentUpdates] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const isPrivileged = ['authority', 'admin'].includes(user?.role);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Fetch general e-waste stats
      const ewasteRes = await api.get('/ewaste/dashboard-stats');
      if (ewasteRes.data.success) {
        setStats(ewasteRes.data.stats || {});
        setRecentItems(ewasteRes.data.recentItems || []);
        setRecentUpdates(ewasteRes.data.recentJourneyUpdates || []);
      }

      // 2. Fetch authority forensic stats if user has permission
      if (isPrivileged) {
        try {
          const authRes = await api.get('/authority/dashboard-stats');
          if (authRes.data.success) {
            setAuthorityStats(authRes.data.stats);
          }
        } catch {
          // If not permitted, ignore
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load operational overview data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/devices?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  return (
    <DashboardLayout
      title="Hardware Traceability Operations"
      subtitle="Operational records for electronic device custody and recycling workflows."
      actions={
        <div className="flex items-center gap-2">
          {['customer', 'collector', 'admin'].includes(user?.role) && (
            <Button
              onClick={() => navigate('/dashboard/customer/register')}
              variant="gradient"
              size="sm"
              className="gap-2 font-semibold shadow-xs"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Register Hardware</span>
            </Button>
          )}
          <Button
            onClick={() => navigate('/custody-transfers')}
            variant="outline"
            size="sm"
            className="gap-1.5 border-slate-200 text-xs"
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Custody Transfers</span>
          </Button>
          <Button
            onClick={fetchDashboardData}
            variant="outline"
            size="sm"
            className="gap-1.5 border-slate-200 text-xs"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      }
    >
      {/* Forensic Alert Notice for Authority/Admin */}
      {isPrivileged && authorityStats && authorityStats.newAlerts > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-xs">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider block">
                Suspicious Activity Alerts Pending Triage
              </span>
              <span className="text-xs text-amber-700">
                {authorityStats.newAlerts} new platform integrity alerts are waiting for review.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={() => navigate('/suspicious-activity')}
              variant="outline"
              size="sm"
              className="h-8 text-xs border-amber-400 text-amber-900 hover:bg-amber-100"
            >
              <span>Review Alerts</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Prominent Fast Search Bar */}
      <Card className="bg-white border-slate-200 shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search across entire registry by E-Waste ID, IMEI, Serial Number, or Asset Tag..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 text-xs bg-slate-50 border-slate-200"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm" className="h-10 px-5 text-xs">
              Search Registry
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Primary Operational Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase text-slate-500">Total Tracked Hardware</span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.totalRegistered}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Laptops, phones & equipment</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
              <PackageCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 2 */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase text-slate-500">In Transit & Processing</span>
              <div className="text-2xl font-extrabold text-cyan-600 mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.inProcessing}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Between hubs and recyclers</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-200">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 3 */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase text-slate-500">Recycling Completed</span>
              <div className="text-2xl font-extrabold text-[#087F8C] mt-1">
                {loading ? <span className="animate-pulse">--</span> : stats.completedRecycling}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Verified material recovery</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 4 */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase text-slate-500">Blockchain Network</span>
              <div className="text-sm font-bold text-slate-900 mt-1.5 flex items-center gap-1.5 font-mono">
                <span className="h-2 w-2 rounded-full bg-[#087F8C]"></span>
                <span>Configured network</span>
              </div>
              <p className="text-[11px] font-mono text-[#087F8C] mt-0.5">
                Check current status in Verification
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Recent Registered Hardware & Custody Events */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols): Recent Device Ingestions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-[#087F8C]" />
                <span>Recent Hardware Ingestions</span>
              </h2>
              <p className="text-xs text-slate-500">Chronological device custody entries</p>
            </div>
            <Link
              to="/devices"
              className="text-xs font-semibold text-[#087F8C] hover:underline flex items-center gap-1"
            >
              <span>View Full Registry</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <Card className="bg-white border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-2.5">E-Waste ID</th>
                    <th className="px-4 py-2.5">Device Specs</th>
                    <th className="px-4 py-2.5">Masked Identifiers</th>
                    <th className="px-4 py-2.5">Lifecycle Status</th>
                    <th className="px-4 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/journey/${item.id}`}
                          className="font-mono font-bold text-[#087F8C] hover:underline"
                        >
                          {item.waste_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {item.brand} {item.model}
                        </div>
                        <div className="text-[10px] text-slate-500 capitalize">{item.device_type}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {item.masked_imei_1 ? `IMEI: ${item.masked_imei_1}` : `S/N: ${item.masked_serial || item.serial_number || 'N/A'}`}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-[10px]">
                          {item.current_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          onClick={() => navigate(`/journey/${item.id}`)}
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs text-slate-600 hover:text-slate-900"
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Right Column (1 col): Recent Custody Events */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-600" />
                <span>Recent Custody Events</span>
              </h2>
              <p className="text-xs text-slate-500">Verifiable milestone handovers</p>
            </div>
          </div>

          <Card className="bg-white border-slate-200 divide-y divide-slate-100 shadow-xs">
            {recentUpdates.map((update) => (
              <div key={update.id} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#087F8C]">
                    {update.waste_code}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(update.occurred_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="font-medium text-slate-800 text-xs">
                  {update.event_description}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-cyan-500" />
                  <span className="uppercase font-semibold tracking-wider text-slate-500">
                    Status: {update.new_status}
                  </span>
                </div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
