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

  // Status Badge Helper
  const getShipmentBadge = (status) => {
    switch (status) {
      case 'prepared':
        return <Badge variant="outline" className="border-amber-500/40 text-amber-400 bg-amber-500/10">Prepared (Awaiting Dispatch)</Badge>;
      case 'dispatched':
      case 'in_transit':
        return <Badge variant="cyan">In Transit</Badge>;
      case 'delivered':
        return <Badge variant="outline" className="border-teal-500/40 text-teal-300 bg-teal-500/10">Arrived at Plant</Badge>;
      case 'received':
        return <Badge variant="emerald">Intake Verified (Plant)</Badge>;
      case 'cancelled':
        return <Badge variant="outline" className="border-rose-500/40 text-rose-400 bg-rose-500/10">Cancelled</Badge>;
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

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Manifests</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{pagination.total || shipments.length}</div>
          <span className="text-xs text-slate-500">Tracked corridors</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prepared</span>
          <div className="text-2xl font-bold text-amber-600 mt-1">{countPrepared}</div>
          <span className="text-xs text-amber-600/80">Awaiting departure</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">In Active Transit</span>
          <div className="text-2xl font-bold text-cyan-600 mt-1">{countInTransit}</div>
          <span className="text-xs text-cyan-600/80">En route to plants</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Completed Intake</span>
          <div className="text-2xl font-bold text-[#087F8C] mt-1">{countReceived}</div>
          <span className="text-xs text-[#087F8C]/80">Plant verified</span>
        </div>
      </div>

      {/* Filter Tabs & Search Header */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { id: 'all', label: 'All Shipments' },
              { id: 'prepared', label: 'Prepared' },
              { id: 'dispatched', label: 'In Transit' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'received', label: 'Intake Completed' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200:bg-[#F8FAFC] border border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm w-full">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference, tracking ID, vehicle..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <Button type="submit" variant="outline" size="sm" className="h-8 text-xs border-slate-200">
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
            {shipments.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs backdrop-blur-sm space-y-3 hover transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 border border-cyan-500/20 shrink-0">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-600 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-500/30">
                          {s.shipment_reference || s.shipmentReference}
                        </span>
                        {getShipmentBadge(s.status)}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">
                        Cargo: {s.brand} {s.model || ''} <span className="text-xs text-slate-500 font-normal">({s.waste_code || s.wasteCode})</span>
                      </h3>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Dispatch Button */}
                    {s.status === 'prepared' && (
                      <Button
                        onClick={() => {
                          setSelectedShipment(s);
                          setVehicleNumber(s.vehicle_number || '');
                          setDispatchNotes('');
                          setIsDispatchOpen(true);
                        }}
                        variant="gradient"
                        size="sm"
                        className="h-9 text-xs gap-1.5 font-semibold"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Confirm Dispatch</span>
                      </Button>
                    )}

                    {/* Deliver Button */}
                    {['dispatched', 'in_transit'].includes(s.status) && (
                      <Button
                        onClick={() => {
                          setSelectedShipment(s);
                          setDeliveryNotes('');
                          setIsDeliverOpen(true);
                        }}
                        variant="outline"
                        size="sm"
                        className="h-9 text-xs border-teal-500/40 text-teal-300 hover:bg-teal-950/40 gap-1.5"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>Arrived at Recycler</span>
                      </Button>
                    )}

                    {/* Confirm Recycler Intake Button */}
                    {['delivered', 'in_transit'].includes(s.status) && (isRecycler || isAdmin) && (
                      <Button
                        onClick={() => {
                          setSelectedShipment(s);
                          setGatePassNumber('');
                          setIntakeNotes('');
                          setIsReceiveOpen(true);
                        }}
                        variant="cyber"
                        size="sm"
                        className="h-9 text-xs gap-1.5"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        <span>Confirm Facility Intake</span>
                      </Button>
                    )}

                    {/* Details Drawer */}
                    <Button
                      onClick={() => {
                        setSelectedShipment(s);
                        setIsDetailOpen(true);
                      }}
                      variant="ghost"
                      size="sm"
                      className="h-9 text-xs text-slate-500 hover:text-slate-900"
                    >
                      <Info className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Route Route Info Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div className="flex items-center gap-1.5 text-slate-600 truncate">
                    <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">From: <strong className="text-slate-900">{s.origin_center_name || 'Origin Hub'}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 truncate">
                    <Factory className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">To: <strong className="text-slate-900">{s.destination_recycler_name || 'Authorized Recycler Plant'}</strong></span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Transporter: <strong className="text-slate-900">{s.transporter_name || 'Assigned Driver'}</strong></span>
                    {s.vehicle_number && (
                      <span className="font-mono text-cyan-600 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded text-[10px]">
                        {s.vehicle_number}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}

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
