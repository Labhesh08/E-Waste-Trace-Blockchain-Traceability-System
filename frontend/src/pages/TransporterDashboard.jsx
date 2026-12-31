import React, { useState, useEffect, useCallback } from 'react';
import { 
  Truck, 
  PackageCheck, 
  MapPin, 
  Clock, 
  ArrowRight, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Search, 
  PlusCircle, 
  Building2, 
  Factory, 
  X, 
  Info, 
  ChevronLeft, 
  ChevronRight,
  ShieldCheck,
  Send,
  FileCheck2
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function TransporterDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const isRecycler = user?.role === 'recycler';

  // State
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Filters & Pagination
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 });

  // Modals
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDispatchOpen, setIsDispatchOpen] = useState(false);
  const [isDeliverOpen, setIsDeliverOpen] = useState(false);
  const [isReceiveOpen, setIsReceiveOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Action forms state
  const [actionLoading, setActionLoading] = useState(false);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [gatePassNumber, setGatePassNumber] = useState('');
  const [intakeNotes, setIntakeNotes] = useState('');

  // Create Shipment form state (Admin / Operations)
  const [transportersList, setTransportersList] = useState([]);
  const [recyclersList, setRecyclersList] = useState([]);
  const [centersList, setCentersList] = useState([]);
  const [createEwasteItemId, setCreateEwasteItemId] = useState('');
  const [createOriginCenterId, setCreateOriginCenterId] = useState('');
  const [createDestinationRecyclerId, setCreateDestinationRecyclerId] = useState('');
  const [createTransporterId, setCreateTransporterId] = useState('');
  const [createVehicle, setCreateVehicle] = useState('');
  const [createNotes, setCreateNotes] = useState('');

  // Fetch Shipments
  const fetchShipments = useCallback(async () => {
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

      const res = await api.get('/transport/shipments', { params });
      if (res.data.success) {
        setShipments(res.data.shipments || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      }
    } catch (err) {
      console.error('Failed to load shipments:', err);
      setError(err.response?.data?.message || 'Failed to load transport shipments.');
    } finally {
      setLoading(false);
    }
  }, [page, activeTab, searchQuery]);

  // Load auxiliary data for Create Shipment
  useEffect(() => {
    if (isAdmin) {
      api.get('/transport/transporters')
        .then((res) => res.data.success && setTransportersList(res.data.transporters || []))
        .catch((err) => console.warn('Could not load transporters:', err));

      api.get('/transport/recyclers')
        .then((res) => res.data.success && setRecyclersList(res.data.recyclers || []))
        .catch((err) => console.warn('Could not load recyclers:', err));

      api.get('/collection/centers')
        .then((res) => res.data.success && setCentersList(res.data.centers || []))
        .catch((err) => console.warn('Could not load centers:', err));
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchShipments();
  };

  const triggerSuccess = (msg) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 5000);
  };

  // 1. Dispatch Shipment
  const handleDispatchSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await api.post(`/transport/shipments/${selectedShipment.id}/dispatch`, {
        vehicleNumber: vehicleNumber || undefined,
        dispatchNotes: dispatchNotes || undefined,
      });

      if (res.data.success) {
        triggerSuccess(`Shipment ${selectedShipment.shipment_reference || selectedShipment.shipmentReference} successfully dispatched! Status is now In Transit.`);
        setIsDispatchOpen(false);
        fetchShipments();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to dispatch shipment.');
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Deliver Shipment
  const handleDeliverSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await api.post(`/transport/shipments/${selectedShipment.id}/deliver`, {
        deliveryNotes: deliveryNotes || undefined,
      });

      if (res.data.success) {
        triggerSuccess(`Shipment marked as arrived/delivered at destination facility.`);
        setIsDeliverOpen(false);
        fetchShipments();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record delivery.');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Confirm Recycler Intake
  const handleReceiveSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const res = await api.post(`/transport/shipments/${selectedShipment.id}/confirm-receipt`, {
        gatePassNumber: gatePassNumber || undefined,
        intakeNotes: intakeNotes || undefined,
      });

      if (res.data.success) {
        triggerSuccess(`Facility intake confirmed! Item is now received by recycler and ready for dismantling.`);
        setIsReceiveOpen(false);
        fetchShipments();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to confirm intake.');
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Create Shipment
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createEwasteItemId || !createOriginCenterId || !createTransporterId) {
      alert('Please fill out all required fields.');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.post('/transport/shipments', {
        ewasteItemId: createEwasteItemId,
        originCollectionCenterId: createOriginCenterId,
        destinationRecyclerId: createDestinationRecyclerId || undefined,
        assignedTransporterId: createTransporterId,
        vehicleNumber: createVehicle || undefined,
        handoffNotes: createNotes || undefined,
      });

      if (res.data.success) {
        triggerSuccess('New shipment manifest prepared successfully.');
        setIsCreateOpen(false);
        fetchShipments();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create shipment.');
    } finally {
      setActionLoading(false);
    }
  };

  // Status Badge Helper (high-contrast industrial teal/slate semantics)
  const getShipmentBadge = (status) => {
    switch (status) {
      case 'prepared':
        return <Badge variant="amber">Prepared</Badge>;
      case 'dispatched':
      case 'in_transit':
        return <Badge variant="cyan">In Transit</Badge>;
      case 'delivered':
        return <Badge variant="teal">Arrived at Plant</Badge>;
      case 'received':
        return <Badge variant="emerald">Intake Verified</Badge>;
      case 'cancelled':
        return <Badge variant="rose">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // Compute local counts
  const countPrepared = shipments.filter((s) => s.status === 'prepared').length;
  const countInTransit = shipments.filter((s) => ['dispatched', 'in_transit'].includes(s.status)).length;
  const countDelivered = shipments.filter((s) => s.status === 'delivered').length;
  const countReceived = shipments.filter((s) => s.status === 'received').length;

  return (
    <DashboardLayout
      currentRole="transporter"
      title="Transportation & Transit Fleet"
      subtitle="Dispatch secured batches from collection centers, monitor transit corridors, and verify delivery handoffs."
      actions={
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              onClick={() => setIsCreateOpen(true)}
              variant="gradient"
              size="sm"
              className="h-9 gap-1.5 text-xs font-semibold"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Create Manifest</span>
            </Button>
          )}
          <Button
            onClick={fetchShipments}
            variant="outline"
            size="sm"
            disabled={loading}
            className="h-9 gap-1.5 border-slate-200 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      }
    >
      {/* Alert Flash Message */}
      {actionSuccess && (
        <div className="rounded-xl border border-[#087F8C]/40 bg-[#164E57] p-4 text-[#E4F1F2] text-xs sm:text-sm flex items-center gap-3 animate-fade-in shadow-lg">
          <CheckCircle2 className="h-5 w-5 text-[#9EDDE3] shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Compact Operational Metrics Strip (replaces KPI card grid) */}
      <div className="border-y border-[#CBD5E1] py-3.5 grid grid-cols-2 sm:grid-cols-5 gap-4 sm:gap-0 sm:divide-x divide-[#CBD5E1]">
        <div className="sm:pr-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B] block">Total Manifests</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{pagination.total || shipments.length}</div>
        </div>
        <div className="sm:px-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9A6E14] block">Prepared</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{countPrepared}</div>
        </div>
        <div className="sm:px-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">In Transit</span>
          <div className="font-heading text-xl font-bold text-[#087F8C] tabular-nums mt-0.5">{countInTransit}</div>
        </div>
        <div className="sm:px-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#164E57] block">Delivered</span>
          <div className="font-heading text-xl font-bold text-[#164E57] tabular-nums mt-0.5">{countDelivered}</div>
        </div>
        <div className="sm:pl-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#087F8C] block">Intake Verified</span>
          <div className="font-heading text-xl font-bold text-[#087F8C] tabular-nums mt-0.5">{countReceived}</div>
        </div>
      </div>

      {/* Filter Tabs & Search Header */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none border-b md:border-b-0 border-slate-200">
            {[
              { id: 'all', label: 'All Shipments' },
              { id: 'prepared', label: 'Prepared' },
              { id: 'dispatched', label: 'In Transit' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'received', label: 'Intake Verified' },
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

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm w-full">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search manifest, ID, vehicle..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:border-[#087F8C]"
              />
            </div>
            <Button type="submit" variant="outline" size="sm" className="h-8 text-xs border-slate-300 text-[#164E57]">
              Filter
            </Button>
          </form>
        </div>

        {/* Shipments Listing */}
        {loading ? (
          <div className="p-16 text-center text-slate-500 rounded-xl border border-slate-200 bg-white shadow-xs">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-cyan-500 mb-3" />
            <p className="text-sm">Fetching verified transit manifests...</p>
          </div>
        ) : error ? (
          <Card className="border-rose-300 bg-rose-50 p-6 text-center space-y-3">
            <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto" />
            <div className="text-sm font-bold text-rose-900">Error Loading Shipments</div>
            <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
            <Button onClick={fetchShipments} variant="outline" size="sm" className="mt-2 text-xs">
              Retry Query
            </Button>
          </Card>
        ) : shipments.length === 0 ? (
          <Card className="border-slate-200 bg-white p-12 text-center text-slate-500 space-y-3">
            <Truck className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900">No Shipments Found</h3>
            <p className="text-xs max-w-md mx-auto">
              {searchQuery || activeTab !== 'all'
                ? 'No shipments match your active query. Try resetting filters.'
                : 'There are no active or historical transport shipments in your fleet queue.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="bg-white border border-[#CBD5E1] rounded-sm overflow-hidden">
              <div className="hidden lg:grid lg:grid-cols-[155px_1.1fr_1.4fr_115px_130px_auto] gap-4 px-4 py-2.5 bg-slate-50 border-b border-[#CBD5E1] font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                <span>Manifest</span>
                <span>Cargo / Device</span>
                <span>Route (Origin → Dest.)</span>
                <span>Vehicle</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              <div className="divide-y divide-slate-200">
                {shipments.map((s) => (
                  <div
                    key={s.id}
                    className="px-4 py-3.5 grid grid-cols-1 lg:grid-cols-[155px_1.1fr_1.4fr_115px_130px_auto] gap-2.5 lg:gap-4 lg:items-center hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 lg:block">
                      <span className="font-mono text-xs font-bold text-[#087F8C]">
                        {s.shipment_reference || s.shipmentReference}
                      </span>
                      <div className="flex items-center gap-1.5 lg:hidden">
                        {getShipmentBadge(s.status)}
                        <Button
                          onClick={() => {
                            setSelectedShipment(s);
                            setIsDetailOpen(true);
                          }}
                          variant="ghost"
                          size="sm"
                          title="Inspect manifest"
                          className="h-7 w-7 p-0 text-[#475569] hover:text-[#164E57]"
                        >
                          <Info className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#172033] truncate">
                        {s.brand} {s.model || ''}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B] truncate">
                        {s.waste_code || s.wasteCode}
                      </div>
                    </div>

                    <div className="text-xs text-[#334155] space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        <Building2 className="h-3 w-3 text-[#087F8C] shrink-0" />
                        <span className="truncate">{s.origin_center_name || 'Origin Hub'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate text-[#64748B]">
                        <Factory className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.destination_recycler_name || 'Receiving Facility'}</span>
                      </div>
                    </div>

                    <div className="text-xs font-mono text-[#164E57]">
                      {s.vehicle_number || '—'}
                    </div>

                    <div className="hidden lg:block">{getShipmentBadge(s.status)}</div>

                    <div className="flex flex-wrap lg:justify-end items-center gap-1.5 pt-1 lg:pt-0">
                      {s.status === 'prepared' && (
                        <Button
                          onClick={() => {
                            setSelectedShipment(s);
                            setVehicleNumber(s.vehicle_number || '');
                            setDispatchNotes('');
                            setIsDispatchOpen(true);
                          }}
                          size="sm"
                          className="h-8 text-xs gap-1 font-semibold bg-[#087F8C] hover:bg-[#164E57] text-white"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Dispatch</span>
                        </Button>
                      )}

                      {['dispatched', 'in_transit'].includes(s.status) && (
                        <Button
                          onClick={() => {
                            setSelectedShipment(s);
                            setDeliveryNotes('');
                            setIsDeliverOpen(true);
                          }}
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-[#087F8C]/50 text-[#164E57] hover:bg-[#E4F1F2] gap-1"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#087F8C]" />
                          <span>Mark Delivered</span>
                        </Button>
                      )}

                      {['delivered', 'in_transit'].includes(s.status) && (isRecycler || isAdmin) && (
                        <Button
                          onClick={() => {
                            setSelectedShipment(s);
                            setGatePassNumber('');
                            setIntakeNotes('');
                            setIsReceiveOpen(true);
                          }}
                          size="sm"
                          className="h-8 text-xs gap-1 bg-[#164E57] hover:bg-[#087F8C] text-white"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" />
                          <span>Intake</span>
                        </Button>
                      )}

                      <Button
                        onClick={() => {
                          setSelectedShipment(s);
                          setIsDetailOpen(true);
                        }}
                        variant="ghost"
                        size="sm"
                        title="Inspect manifest"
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

      {/* MODAL 1: Confirm Dispatch */}
      {isDispatchOpen && selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Send className="h-5 w-5 text-cyan-600" />
                <span>Confirm Transit Departure</span>
              </h3>
              <button onClick={() => setIsDispatchOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleDispatchSubmit} className="space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                <div className="text-slate-700">Manifest: <strong className="text-cyan-600 font-mono">{selectedShipment.shipment_reference || selectedShipment.shipmentReference}</strong></div>
                <div className="text-slate-700">Destination: <span className="font-semibold text-slate-900">{selectedShipment.destination_recycler_name}</span></div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Vehicle License Plate / Fleet ID</label>
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="e.g. KA-04-TR-8812"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Departure Notes / Odometer</label>
                <textarea
                  rows={2}
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  placeholder="Departure timestamp, security seals applied..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsDispatchOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading}>
                  {actionLoading ? 'Dispatching...' : 'Dispatch Shipment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Confirm Delivery Arrival */}
      {isDeliverOpen && selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-teal-600" />
                <span>Arrival at Recycling Facility</span>
              </h3>
              <button onClick={() => setIsDeliverOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleDeliverSubmit} className="space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Confirm vehicle arrival at the gate of <strong className="text-slate-900">{selectedShipment.destination_recycler_name}</strong>.
              </p>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Arrival Handover Notes</label>
                <textarea
                  rows={3}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Arrived at Gate #2, awaiting recycler intake inspection..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsDeliverOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading}>
                  {actionLoading ? 'Recording Arrival...' : 'Confirm Delivery Arrival'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Recycler Facility Intake Confirmation */}
      {isReceiveOpen && selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-[#087F8C]" />
                <span>Confirm Recycler Plant Intake</span>
              </h3>
              <button onClick={() => setIsReceiveOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleReceiveSubmit} className="space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                This operation signs off custody to the authorized recycler. The item status will advance to <strong className="text-[#087F8C] font-semibold">received_by_recycler</strong> (Stage 5).
              </p>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Facility Gate Pass Reference *</label>
                <input
                  type="text"
                  value={gatePassNumber}
                  onChange={(e) => setGatePassNumber(e.target.value)}
                  placeholder="e.g. GP-BLR-2026-948"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-[#087F8C] font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Intake Verification Notes</label>
                <textarea
                  rows={2}
                  value={intakeNotes}
                  onChange={(e) => setIntakeNotes(e.target.value)}
                  placeholder="Physical seal intact, barcode scanned into plant database..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-[#087F8C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsReceiveOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading || !gatePassNumber}>
                  {actionLoading ? 'Verifying Intake...' : 'Sign Intake & Accept Custody'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Admin Create Shipment Manifest */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-cyan-600" />
                <span>Prepare New Shipment Manifest</span>
              </h3>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">E-Waste Item ID (UUID) *</label>
                <input
                  type="text"
                  value={createEwasteItemId}
                  onChange={(e) => setCreateEwasteItemId(e.target.value)}
                  placeholder="Enter e-waste item UUID (must be collected or received_at_hub)"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Origin Collection Center Hub *</label>
                <select
                  value={createOriginCenterId}
                  onChange={(e) => setCreateOriginCenterId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- Choose Origin Hub --</option>
                  {centersList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.city})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Destination Recycler Plant *</label>
                <select
                  value={createDestinationRecyclerId}
                  onChange={(e) => setCreateDestinationRecyclerId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- Choose Destination Recycler --</option>
                  {recyclersList.map((r) => (
                    <option key={r.id} value={r.id}>{r.organization_name} - {r.registration_or_license_reference}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Assigned Fleet Transporter *</label>
                <select
                  value={createTransporterId}
                  onChange={(e) => setCreateTransporterId(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- Assign Transporter Driver --</option>
                  {transportersList.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name} ({t.city || 'Transit Fleet'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Assigned Vehicle Plate</label>
                <input
                  type="text"
                  value={createVehicle}
                  onChange={(e) => setCreateVehicle(e.target.value)}
                  placeholder="e.g. KA-04-TR-9988"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Manifest Notes</label>
                <textarea
                  rows={2}
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="Batch references, safety equipment details..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" onClick={() => setIsCreateOpen(false)} variant="outline" size="sm">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" size="sm" disabled={actionLoading}>
                  {actionLoading ? 'Creating...' : 'Create Shipment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DRAWER: Shipment Details */}
      {isDetailOpen && selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Shipment Manifest</div>
                <h3 className="text-base font-bold text-slate-900 font-mono">{selectedShipment.shipment_reference || selectedShipment.shipmentReference}</h3>
              </div>
              <button onClick={() => setIsDetailOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Cargo Item</div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Tracking Code:</span>
                  <span className="font-mono text-cyan-600 font-bold">{selectedShipment.waste_code || selectedShipment.wasteCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Device:</span>
                  <span className="font-semibold text-slate-900">{selectedShipment.brand} {selectedShipment.model || ''}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Current Status:</span>
                  <span>{getShipmentBadge(selectedShipment.status)}</span>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Corridor Routing</div>
                <div className="space-y-1 text-slate-700">
                  <div><strong>Origin:</strong> {selectedShipment.origin_center_name || 'Collection Center Hub'}</div>
                  <div><strong>Destination:</strong> {selectedShipment.destination_recycler_name || 'Recycling Plant'}</div>
                  <div><strong>Assigned Transporter:</strong> {selectedShipment.transporter_name}</div>
                  <div><strong>Vehicle Plate:</strong> <span className="font-mono text-cyan-600 font-medium">{selectedShipment.vehicle_number || 'Standard Fleet'}</span></div>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1 text-slate-700">
                <div className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider">Timestamps & Audit</div>
                <div>Created: {new Date(selectedShipment.created_at || selectedShipment.createdAt).toLocaleString()}</div>
                {selectedShipment.dispatched_at && <div>Dispatched: {new Date(selectedShipment.dispatched_at).toLocaleString()}</div>}
                {selectedShipment.delivered_at && <div>Delivered: {new Date(selectedShipment.delivered_at).toLocaleString()}</div>}
                {selectedShipment.received_at && <div>Recycler Intake: {new Date(selectedShipment.received_at).toLocaleString()}</div>}
                {selectedShipment.handoff_notes && (
                  <div className="pt-1 text-slate-500 border-t border-slate-200">
                    Notes: <span className="text-slate-700 italic">{selectedShipment.handoff_notes}</span>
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

export default TransporterDashboard;
