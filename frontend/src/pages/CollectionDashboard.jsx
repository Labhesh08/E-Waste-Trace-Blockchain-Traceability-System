import React, { useState, useEffect, useCallback } from 'react';
import { 
  Truck, 
  QrCode, 
  CheckCircle2, 
  MapPin, 
  Clock, 
  ArrowRight, 
  PackageCheck, 
  AlertTriangle,
  RefreshCw,
  Search,
  Calendar,
  User,
  ShieldCheck,
  Building2,
  X,
  Phone,
  Filter,
  ChevronLeft,
  ChevronRight,
  Info
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function CollectionDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  // State
  const [pickups, setPickups] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    pending_assignment: 0,
    assigned: 0,
    scheduled: 0,
    collected: 0,
    received_at_hub: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Filters & Pagination
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 });

  // Modal states
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [isHubReceiptOpen, setIsHubReceiptOpen] = useState(false);

  // Form states for modals
  const [actionLoading, setActionLoading] = useState(false);
  const [collectors, setCollectors] = useState([]);
  const [centers, setCenters] = useState([]);
  
  // Assign form
  const [assignCollectorId, setAssignCollectorId] = useState('');
  const [assignCenterId, setAssignCenterId] = useState('');
  const [assignDate, setAssignDate] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  // Schedule form
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleNotes, setScheduleNotes] = useState('');

  // Collect form
  const [collectNotes, setCollectNotes] = useState('');
  const [verifiedChassis, setVerifiedChassis] = useState(false);

  // Hub receipt form
  const [hubNotes, setHubNotes] = useState('');

  // Fetch Pickup Queue
  const fetchPickups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
      };
      if (activeTab !== 'all') {
        params.status = activeTab;
      }
      if (searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      const [pickupsRes, statsRes] = await Promise.all([
        api.get('/collection/pickups', { params }),
        api.get('/collection/stats'),
      ]);

      if (pickupsRes.data.success) {
        setPickups(pickupsRes.data.pickups || []);
        if (pickupsRes.data.pagination) {
          setPagination(pickupsRes.data.pagination);
        }
      }

      if (statsRes.data.success) {
        setStats(statsRes.data.stats || {});
      }
    } catch (err) {
      console.error('Failed to load collection queue:', err);
      setError(err.response?.data?.message || 'Failed to load collection queue from server.');
    } finally {
      setLoading(false);
    }
  }, [page, activeTab, searchQuery]);

  // Load collectors & centers for admin assignment
  useEffect(() => {
    if (isAdmin) {
      api.get('/collection/collectors')
        .then((res) => res.data.success && setCollectors(res.data.collectors || []))
        .catch((err) => console.warn('Could not fetch collectors list:', err));

      api.get('/collection/centers')
        .then((res) => res.data.success && setCenters(res.data.centers || []))
        .catch((err) => console.warn('Could not fetch collection centers list:', err));
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchPickups();
  }, [fetchPickups]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchPickups();
  };

  // Helper flash message
  const triggerSuccess = (msg) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 5000);
  };

  // 1. Assign Collector
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignCollectorId) return;
    setActionLoading(true);
    try {
      const res = await api.post(`/collection/pickups/${selectedPickup.id}/assign`, {
        collectorId: assignCollectorId,
        collectionCenterId: assignCenterId || undefined,
        scheduledDate: assignDate || undefined,
        reassignmentReason: reassignReason || undefined,
      });

      if (res.data.success) {
        triggerSuccess(`Collector successfully assigned to pickup ${selectedPickup.wasteCode}.`);
        setIsAssignOpen(false);
        fetchPickups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign collector.');
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Schedule Pickup
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleDate) return;
    setActionLoading(true);
    try {
      const res = await api.post(`/collection/pickups/${selectedPickup.id}/schedule`, {
        scheduledDate: scheduleDate,
        slotNotes: scheduleNotes || undefined,
      });

      if (res.data.success) {
        triggerSuccess(`Pickup date confirmed for ${scheduleDate}.`);
        setIsScheduleOpen(false);
        fetchPickups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to schedule pickup.');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Confirm Doorstep Collection
  const handleCollectSubmit = async (e) => {
    e.preventDefault();
    if (!verifiedChassis) {
      alert('Please confirm that you have physically inspected and verified the customer device.');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.post(`/collection/pickups/${selectedPickup.id}/confirm-collection`, {
        notes: collectNotes || 'Physically verified and collected at customer doorstep.',
      });

      if (res.data.success) {
        triggerSuccess(`Item ${selectedPickup.wasteCode} confirmed as collected! Immutable audit record generated.`);
        setIsCollectOpen(false);
        fetchPickups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to confirm collection.');
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Confirm Hub Receipt
  const handleHubReceiptSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await api.post(`/collection/pickups/${selectedPickup.id}/confirm-receipt`, {
        intakeNotes: hubNotes || 'Received and secured at collection center storage hub.',
      });

      if (res.data.success) {
        triggerSuccess(`Item ${selectedPickup.wasteCode} checked in at Collection Center Hub.`);
        setIsHubReceiptOpen(false);
        fetchPickups();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to check in item at hub.');
    } finally {
      setActionLoading(false);
    }
  };

  // Badges helper
  const getStatusBadge = (status) => {
    switch (status) {
      case 'requested':
        return <Badge variant="outline" className="border-amber-500/40 text-amber-400 bg-amber-500/10">Pending Assignment</Badge>;
      case 'assigned':
        return <Badge variant="cyan">Assigned to Staff</Badge>;
      case 'scheduled':
        return <Badge variant="outline" className="border-cyan-500/40 text-cyan-400 bg-cyan-500/10">Scheduled</Badge>;
      case 'collected':
        return <Badge variant="emerald">Collected (Doorstep)</Badge>;
      case 'received_at_hub':
        return <Badge variant="purple">Received at Hub</Badge>;
      case 'cancelled':
        return <Badge variant="outline" className="border-rose-500/40 text-rose-400 bg-rose-500/10">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <DashboardLayout
      currentRole="collection"
      title="Collection & Logistics Hub"
      subtitle="Manage assigned doorstep customer collections, schedule route windows, and register facility intake."
      actions={
        <div className="flex items-center gap-2">
          <Button
            onClick={fetchPickups}
            variant="outline"
            size="sm"
            disabled={loading}
            className="h-9 gap-1.5 border-slate-200 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </Button>
        </div>
      }
    >
      {/* Action Flash Alert */}
      {actionSuccess && (
        <div className="rounded-xl border border-[#087F8C]/40 bg-[#164E57] p-4 text-[#E4F1F2] text-xs sm:text-sm flex items-center gap-3 animate-fade-in shadow-lg">
          <CheckCircle2 className="h-5 w-5 text-[#9EDDE3] shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Compact Operational Metrics Strip (replaces 6 bulky KPI cards) */}
      <div className="border-y border-[#CBD5E1] py-3.5 grid grid-cols-3 sm:grid-cols-6 gap-4 sm:gap-0 sm:divide-x divide-[#CBD5E1]">
        <div className="sm:pr-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B] block">Total</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{stats.total || 0}</div>
        </div>
        <div className="sm:px-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9A6E14] block">Unassigned</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{stats.pending_assignment || 0}</div>
        </div>
        <div className="sm:px-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">Assigned</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{stats.assigned || 0}</div>
        </div>
        <div className="sm:px-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">Scheduled</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{stats.scheduled || 0}</div>
        </div>
        <div className="sm:px-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">Collected</span>
          <div className="font-heading text-xl font-bold text-[#087F8C] tabular-nums mt-0.5">{stats.collected || 0}</div>
        </div>
        <div className="sm:pl-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#164E57] block">At Hub</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{stats.received_at_hub || 0}</div>
        </div>
      </div>

      {/* Filter Tabs & Search Header */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none border-b md:border-b-0 border-slate-200">
            {[
              { id: 'all', label: 'All Jobs' },
              { id: 'requested', label: 'Requested' },
              { id: 'assigned', label: 'Assigned' },
              { id: 'scheduled', label: 'Scheduled' },
              { id: 'collected', label: 'Collected' },
              { id: 'received_at_hub', label: 'At Hub' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-sm text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#164E57] text-[#F1F0EB]'
                    : 'text-[#475569] hover:text-[#164E57] hover:bg-[#E4F1F2]/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Form (fixed readable dark text on white background) */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm w-full">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, brand, customer..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:border-[#087F8C]"
              />
            </div>
            <Button type="submit" variant="outline" size="sm" className="h-8 text-xs border-slate-300 text-[#164E57]">
              Filter
            </Button>
          </form>
        </div>

        {/* Pickup Requests Queue Table/Cards */}
        {loading ? (
          <div className="p-16 text-center text-slate-500 rounded-xl border border-slate-200 bg-white shadow-sm">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-cyan-600 mb-3" />
            <p className="text-sm font-medium">Fetching verified pickup requests...</p>
          </div>
        ) : error ? (
          <Card className="border-rose-300 bg-rose-50 p-6 text-center space-y-3 shadow-sm">
            <AlertTriangle className="h-8 w-8 text-rose-600 mx-auto" />
            <div className="text-sm font-bold text-rose-900">Error Loading Pickup Queue</div>
            <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
            <Button onClick={fetchPickups} variant="outline" size="sm" className="mt-2 text-xs border-rose-300 text-rose-700">
              Retry Query
            </Button>
          </Card>
        ) : pickups.length === 0 ? (
          <Card className="border-slate-200 bg-white p-12 text-center text-slate-500 space-y-3 shadow-sm">
            <PackageCheck className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900">No Pickups Found</h3>
            <p className="text-xs max-w-md mx-auto">
              {searchQuery || activeTab !== 'all'
                ? 'No collection requests match your active filters. Try resetting the search or filter tab.'
                : 'There are currently no collection requests assigned or pending in your regional queue.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="bg-white border border-[#CBD5E1] rounded-sm overflow-hidden">
              {/* Desktop dispatch table header */}
              <div className="hidden lg:grid lg:grid-cols-[145px_1.15fr_1.1fr_115px_135px_auto] gap-4 px-4 py-2.5 bg-slate-50 border-b border-[#CBD5E1] font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                <span>Tracking ID</span>
                <span>Device</span>
                <span>Pickup Location</span>
                <span>Scheduled</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              <div className="divide-y divide-slate-200">
                {pickups.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 grid grid-cols-1 lg:grid-cols-[145px_1.15fr_1.1fr_115px_135px_auto] gap-2.5 lg:gap-4 lg:items-center hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 lg:block">
                      <span className="font-mono text-xs font-bold text-[#087F8C]">
                        {item.wasteCode}
                      </span>
                      <div className="flex items-center gap-1.5 lg:hidden">
                        {getStatusBadge(item.status)}
                        <Button
                          onClick={() => {
                            setSelectedPickup(item);
                            setIsDetailOpen(true);
                          }}
                          variant="ghost"
                          size="sm"
                          title="Inspect pickup details"
                          className="h-7 w-7 p-0 text-[#475569] hover:text-[#164E57]"
                        >
                          <Info className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#172033] truncate">
                        {item.brand} {item.model || ''}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        {item.deviceType === 'laptop' ? 'Laptop' : 'Mobile Phone'} &bull;{' '}
                        {item.collectorName || 'Unassigned'}
                        {item.customerPhone ? ` · ${item.customerPhone}` : ''}
                      </div>
                    </div>

                    <div className="text-xs text-[#334155] flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#087F8C] shrink-0" />
                      <span className="truncate" title={item.pickupAddress}>
                        {item.pickupAddress || item.city || 'Location recorded'}
                      </span>
                    </div>

                    <div className="text-xs text-[#475569] tabular-nums flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0 lg:hidden" />
                      <span>
                        {item.requestedPickupDate
                          ? new Date(item.requestedPickupDate).toLocaleDateString()
                          : 'Unscheduled'}
                      </span>
                    </div>

                    <div className="hidden lg:block">{getStatusBadge(item.status)}</div>

                    <div className="flex flex-wrap lg:justify-end items-center gap-1.5 pt-1 lg:pt-0">
                      {isAdmin && (
                        <Button
                          onClick={() => {
                            setSelectedPickup(item);
                            setAssignCollectorId(item.assignedCollectorId || '');
                            setAssignCenterId(item.collectionCenterId || '');
                            setAssignDate(item.requestedPickupDate ? item.requestedPickupDate.split('T')[0] : '');
                            setReassignReason('');
                            setIsAssignOpen(true);
                          }}
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-[#087F8C]/40 text-[#087F8C] hover:bg-[#E4F1F2]"
                        >
                          <User className="h-3.5 w-3.5 mr-1" />
                          <span>{item.assignedCollectorId ? 'Reassign' : 'Assign'}</span>
                        </Button>
                      )}

                      {['assigned', 'requested'].includes(item.status) && (
                        <Button
                          onClick={() => {
                            setSelectedPickup(item);
                            setScheduleDate(item.requestedPickupDate ? item.requestedPickupDate.split('T')[0] : '');
                            setScheduleNotes(item.notes || '');
                            setIsScheduleOpen(true);
                          }}
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-slate-300 text-[#164E57] hover:bg-[#E4F1F2]"
                        >
                          <Calendar className="h-3.5 w-3.5 mr-1" />
                          <span>Schedule</span>
                        </Button>
                      )}

                      {['assigned', 'scheduled', 'requested'].includes(item.status) && (
                        <Button
                          onClick={() => {
                            setSelectedPickup(item);
                            setCollectNotes('');
                            setVerifiedChassis(false);
                            setIsCollectOpen(true);
                          }}
                          size="sm"
                          className="h-8 text-xs gap-1 font-semibold bg-[#087F8C] hover:bg-[#164E57] text-white"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>Confirm</span>
                        </Button>
                      )}

                      {item.status === 'collected' && (
                        <Button
                          onClick={() => {
                            setSelectedPickup(item);
                            setHubNotes('');
                            setIsHubReceiptOpen(true);
                          }}
                          size="sm"
                          className="h-8 text-xs gap-1 bg-[#164E57] hover:bg-[#087F8C] text-white"
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          <span>Hub Intake</span>
                        </Button>
                      )}

                      <Button
                        onClick={() => {
                          setSelectedPickup(item);
                          setIsDetailOpen(true);
                        }}
                        variant="ghost"
                        size="sm"
                        title="Inspect pickup details"
                        className="hidden lg:inline-flex h-8 w-8 p-0 text-[#475569] hover:text-[#164E57]"
                      >
                        <Info className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs text-slate-500">
                <span>
                  Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs border-slate-200"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Prev
                  </Button>
                  <Button
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    disabled={page >= pagination.totalPages}
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs border-slate-200"
                  >
                    Next
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: Admin Assign Collector */}
      {isAssignOpen && selectedPickup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <User className="h-5 w-5 text-cyan-600" />
                <span>Assign Field Collector</span>
              </h3>
              <button onClick={() => setIsAssignOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                <div className="text-slate-700">Target Item: <strong className="text-slate-900 font-mono">{selectedPickup.wasteCode}</strong> ({selectedPickup.brand} {selectedPickup.model})</div>
                <div className="text-slate-700 truncate">Address: <span className="text-slate-900">{selectedPickup.pickupAddress}</span></div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Select Active Collector *</label>
                <select
                  value={assignCollectorId}
                  onChange={(e) => setAssignCollectorId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- Choose verified collector --</option>
                  {collectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || c.fullName} ({c.city || 'Regional'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Designate Collection Center Hub</label>
                <select
                  value={assignCenterId}
                  onChange={(e) => setAssignCenterId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- Select storage hub (optional) --</option>
                  {centers.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} - {h.city}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Scheduled Collection Date</label>
                <input
                  type="date"
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {selectedPickup.assignedCollectorId && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Reassignment Reason *</label>
                  <input
                    type="text"
                    value={reassignReason}
                    onChange={(e) => setReassignReason(e.target.value)}
                    placeholder="e.g. Area route reassignment, collector leave..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsAssignOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading || !assignCollectorId}>
                  {actionLoading ? 'Saving Assignment...' : 'Confirm Assignment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Schedule Date */}
      {isScheduleOpen && selectedPickup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-teal-600" />
                <span>Confirm Route Schedule</span>
              </h3>
              <button onClick={() => setIsScheduleOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Planned Pickup Date *</label>
                <input
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Dispatch / Time Window Notes</label>
                <textarea
                  rows={3}
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  placeholder="e.g. Afternoon window 2:00 PM - 5:00 PM, gate code provided..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsScheduleOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading || !scheduleDate}>
                  {actionLoading ? 'Scheduling...' : 'Set Scheduled Route'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Confirm Doorstep Collection */}
      {isCollectOpen && selectedPickup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#087F8C]" />
                <span>Confirm Doorstep Collection</span>
              </h3>
              <button onClick={() => setIsCollectOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCollectSubmit} className="space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">Tracking Code:</span>
                  <span className="font-mono text-[#087F8C] font-bold">{selectedPickup.wasteCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Hardware:</span>
                  <span className="text-slate-900 font-medium">{selectedPickup.brand} {selectedPickup.model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Customer:</span>
                  <span className="text-slate-800">{selectedPickup.customerName}</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Operational Handover Notes</label>
                <textarea
                  rows={2}
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="Notes on physical condition, charger/accessories included..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-[#087F8C]"
                />
              </div>

              <div className="rounded-lg bg-[#E4F1F2] border border-[#9ED0D5] p-3 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="verify-chassis"
                  checked={verifiedChassis}
                  onChange={(e) => setVerifiedChassis(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#087F8C] focus:ring-[#087F8C]"
                />
                <label htmlFor="verify-chassis" className="text-slate-700 text-[11px] leading-tight cursor-pointer">
                  I certify that I have physically inspected the hardware and verified customer custody handover in compliance with E-Waste logistics protocol.
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsCollectOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading || !verifiedChassis}>
                  {actionLoading ? 'Recording Handover...' : 'Sign & Collect Item'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Hub Receipt Check-in */}
      {isHubReceiptOpen && selectedPickup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="h-5 w-5 text-purple-600" />
                <span>Collection Center Hub Intake</span>
              </h3>
              <button onClick={() => setIsHubReceiptOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleHubReceiptSubmit} className="space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Confirm that item <strong className="text-slate-900 font-mono">{selectedPickup.wasteCode}</strong> has been transported to and securely logged inside the collection center storage facility.
              </p>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Intake Storage Notes</label>
                <textarea
                  rows={3}
                  value={hubNotes}
                  onChange={(e) => setHubNotes(e.target.value)}
                  placeholder="e.g. Shelved in secure transit cage A-14, barcode scanned..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsHubReceiptOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="cyber" size="sm" disabled={actionLoading}>
                  {actionLoading ? 'Checking In...' : 'Confirm Hub Receipt'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DRAWER: Item & Customer Details */}
      {isDetailOpen && selectedPickup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Manifest Record</div>
                <h3 className="text-base font-bold text-slate-900 font-mono">{selectedPickup.wasteCode}</h3>
              </div>
              <button onClick={() => setIsDetailOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Device Specs</div>
                <div className="grid grid-cols-2 gap-2 text-slate-600">
                  <div>Brand: <strong className="text-slate-900">{selectedPickup.brand}</strong></div>
                  <div>Model: <strong className="text-slate-900">{selectedPickup.model || 'Standard'}</strong></div>
                  <div>Type: <strong className="text-slate-900 capitalize">{selectedPickup.deviceType}</strong></div>
                  <div>Condition: <strong className="text-slate-900 capitalize">{selectedPickup.condition || 'N/A'}</strong></div>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Customer Contact & Address</div>
                <div className="space-y-1 text-slate-600">
                  <div>Name: <span className="text-slate-900 font-medium">{selectedPickup.customerName}</span></div>
                  <div>Phone: <span className="text-cyan-600 font-mono">{selectedPickup.customerPhone || 'Not provided'}</span></div>
                  <div>Address: <span className="text-slate-800">{selectedPickup.pickupAddress}</span></div>
                  {selectedPickup.notes && (
                    <div className="pt-1 text-slate-500 border-t border-slate-200">
                      Customer Instructions: <span className="text-slate-700 italic">{selectedPickup.notes}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5 text-slate-600">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Operational Tracking</div>
                <div className="flex justify-between">
                  <span>Current Status:</span>
                  <span>{getStatusBadge(selectedPickup.status)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Assigned Collector:</span>
                  <span className="text-slate-900 font-medium">{selectedPickup.collectorName || 'None'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Collection Center:</span>
                  <span className="text-slate-900 font-medium">{selectedPickup.collectionCenterName || 'Pending Hub Routing'}</span>
                </div>
                {selectedPickup.reassignmentReason && (
                  <div className="pt-1 text-amber-600 text-[11px]">
                    Reassignment Note: {selectedPickup.reassignmentReason}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <Button onClick={() => setIsDetailOpen(false)} variant="outline" size="sm">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default CollectionDashboard;
