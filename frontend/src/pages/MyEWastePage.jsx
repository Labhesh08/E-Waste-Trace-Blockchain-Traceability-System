import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Laptop, 
  Smartphone, 
  Tablet,
  Headphones,
  Search, 
  Filter, 
  PlusCircle, 
  Truck, 
  ArrowRight, 
  QrCode, 
  RotateCw, 
  AlertCircle, 
  ChevronLeft, 
  ChevronRight, 
  PackageCheck, 
  CheckCircle2,
  ShieldCheck,
  FileText
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';

export function MyEWastePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters state
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [deviceType, setDeviceType] = useState(searchParams.get('device_type') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(parseInt(searchParams.get('page') || '1', 10));

  const fetchItems = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
      };
      if (search.trim()) params.search = search.trim();
      if (deviceType) params.device_type = deviceType;
      if (status) params.status = status;

      const res = await api.get('/ewaste', { params });
      if (res.data.success) {
        setItems(res.data.items || []);
        setPagination(res.data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
      }
    } catch (err) {
      console.error('Error fetching customer ewaste items:', err);
      setError(err.response?.data?.message || 'Failed to load your e-waste items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [page, deviceType, status]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchItems();
  };

  const getStatusBadge = (currentStatus) => {
    switch (currentStatus) {
      case 'registered':
        return <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50">Registered</Badge>;
      case 'pickup_requested':
      case 'pickup_accepted':
        return <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50">Pickup Scheduled</Badge>;
      case 'collected':
      case 'in_transit':
        return <Badge variant="outline" className="border-cyan-300 text-cyan-700 bg-cyan-50">In Transit</Badge>;
      case 'received_by_recycler':
      case 'inspected':
      case 'dismantled':
      case 'materials_recovered':
        return <Badge variant="outline" className="border-purple-300 text-purple-700 bg-purple-50">At Recycler</Badge>;
      case 'recycled':
        return <Badge variant="emerald">Recycled</Badge>;
      case 'cancelled':
        return <Badge variant="outline" className="border-rose-300 text-rose-700 bg-rose-50">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{currentStatus}</Badge>;
    }
  };

  const getDeviceIcon = (type) => {
    switch (type) {
      case 'laptop':
        return <Laptop className="h-5 w-5 text-blue-600" />;
      case 'tablet':
        return <Tablet className="h-5 w-5 text-purple-600" />;
      case 'other':
        return <Headphones className="h-5 w-5 text-slate-600" />;
      case 'mobile_phone':
      default:
        return <Smartphone className="h-5 w-5 text-[#087F8C]" />;
    }
  };

  return (
    <DashboardLayout
      currentRole="customer"
      title="My Electronic Assets"
      subtitle="Complete inventory of your registered electronic devices, custody handoffs, and cryptographic on-chain proofs."
      actions={
        <Button
          onClick={() => navigate('/dashboard/customer/register')}
          variant="default"
          size="sm"
          className="gap-2 font-semibold shadow-xs"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Register New Device</span>
        </Button>
      }
    >
      <div className="space-y-4">
        
        {/* Search & Filter Toolbar */}
        <Card className="bg-white border-slate-200 p-4 shadow-xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                placeholder="Search by Tracking Code (EW-...), Brand, or Model..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-[#F8FAFC]"
              />
            </div>

            <div className="w-full md:w-44">
              <select
                value={deviceType}
                onChange={(e) => {
                  setDeviceType(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
              >
                <option value="">All Categories</option>
                <option value="mobile_phone">Smartphones</option>
                <option value="laptop">Laptops</option>
                <option value="tablet">Tablets</option>
                <option value="other">Small Electronics</option>
              </select>
            </div>

            <div className="w-full md:w-48">
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
              >
                <option value="">All Statuses</option>
                <option value="registered">Registered</option>
                <option value="pickup_requested">Pickup Scheduled</option>
                <option value="collected">Collected</option>
                <option value="in_transit">In Transit</option>
                <option value="received_by_recycler">At Recycler</option>
                <option value="recycled">Recycling Completed</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" variant="default" size="sm" className="h-9 px-4 font-semibold">
                Filter
              </Button>
              {(search || deviceType || status) && (
                <Button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDeviceType('');
                    setStatus('');
                    setPage(1);
                  }}
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs text-[#64748B] hover:text-[#172033]"
                >
                  Reset
                </Button>
              )}
            </div>
          </form>
        </Card>

        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between text-rose-700 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <Button onClick={fetchItems} variant="outline" size="sm" className="h-7 border-rose-300 text-rose-700 text-xs">
              <RotateCw className="h-3 w-3 mr-1" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* Devices List */}
        {loading ? (
          <div className="p-12 text-center text-[#64748B] rounded-xl border border-slate-200 bg-white shadow-xs">
            <RotateCw className="h-6 w-6 animate-spin mx-auto text-[#087F8C] mb-2" />
            <p className="text-xs">Loading registered device inventory...</p>
          </div>
        ) : items.length === 0 ? (
          <Card className="text-center p-12 space-y-4 bg-white border-slate-200 shadow-xs">
            <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-[#F8FAFC] text-slate-400 border border-slate-200">
              <PackageCheck className="h-7 w-7 text-[#087F8C]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#172033]">No E-Waste Assets Found</h3>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                {search || deviceType || status
                  ? 'No items match your active filters. Try resetting the criteria.'
                  : 'You have not registered any electronic devices yet. Start by creating a digital passport for your retired phone, laptop or tablet.'}
              </p>
            </div>
            <Button
              onClick={() => navigate('/dashboard/customer/register')}
              variant="default"
              size="sm"
              className="gap-2 font-semibold"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Register First Device</span>
            </Button>
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-white hover shadow-xs transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] border border-slate-200">
                    {getDeviceIcon(item.deviceType)}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#087F8C]">
                        {item.wasteCode}
                      </span>
                      {getStatusBadge(item.currentStatus)}
                      <Badge variant="outline" className="text-[10px] text-[#64748B] border-slate-200">
                        CUSTOMER DECLARED
                      </Badge>
                      <span className="text-[10px] text-[#64748B] uppercase font-semibold">
                        • {item.deviceType.replace('_', ' ')}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-[#172033] truncate">
                      {item.brand} {item.model || ''}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                      <span>
                        Registered: <strong className="text-[#172033] font-medium">{new Date(item.createdAt).toLocaleDateString()}</strong>
                      </span>
                      <span>
                        Condition: <strong className="text-[#172033] font-medium capitalize">{item.condition.replace('_', ' ')}</strong>
                      </span>
                      {item.approximateWeightGrams && (
                        <span>
                          Weight: <strong className="text-[#172033] font-medium">{item.approximateWeightGrams}g</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto justify-end pt-2 md:pt-0 border-t border-slate-100 md:border-t-0">
                  {item.currentStatus === 'registered' && !item.pickupStatus && (
                    <Button
                      onClick={() => navigate(`/dashboard/customer/items/${item.id}/pickup`)}
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 font-semibold text-xs"
                    >
                      <Truck className="h-3.5 w-3.5 text-amber-700" />
                      <span>Request Pickup</span>
                    </Button>
                  )}

                  <Button
                    onClick={() => navigate(`/dashboard/customer/items/${item.id}`)}
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs border-slate-300 text-slate-700 hover:text-[#172033]"
                  >
                    <span>View Custody &amp; Blockchain</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white text-xs text-[#64748B] shadow-xs">
                <div>
                  Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.total} total assets)
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={pagination.page <= 1}
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs border-slate-200"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                    <span>Previous</span>
                  </Button>
                  <Button
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    disabled={pagination.page >= pagination.totalPages}
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs border-slate-200"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
