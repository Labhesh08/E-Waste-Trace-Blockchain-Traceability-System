import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  Laptop, 
  Smartphone, 
  ArrowLeft, 
  Copy, 
  CheckCircle2, 
  Clock, 
  Truck, 
  ShieldCheck, 
  Lock, 
  Calendar, 
  MapPin, 
  FileText, 
  RotateCw, 
  AlertCircle,
  Layers,
  ChevronRight,
  Info,
  Hash,
  ExternalLink
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { LifecycleTimeline } from '../components/LifecycleTimeline';
import { EvidencePanel } from '../components/EvidencePanel';
import { QrCodeCard } from '../components/QrCodeCard';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const STATUS_TO_STAGE_MAP = {
  registered: 1,
  pickup_requested: 2,
  assigned: 2,
  scheduled: 2,
  collected: 3,
  received_at_hub: 3,
  in_transit: 4,
  dispatched: 4,
  delivered: 4,
  received_by_recycler: 5,
  inspected: 6,
  dismantled: 7,
  materials_recovered: 8,
  recycled: 9,
  cancelled: 1,
};

export function ItemDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [item, setItem] = useState(null);
  const [pickupRequest, setPickupRequest] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [blockchainSummary, setBlockchainSummary] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleBack = () => {
    if (user?.role === 'recycler') navigate('/dashboard/recycler');
    else if (user?.role === 'authority') navigate('/dashboard/authority');
    else if (user?.role === 'admin') navigate('/dashboard/admin');
    else navigate('/dashboard/customer/items');
  };

  const fetchItemDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/ewaste/${id}`);
      if (res.data.success) {
        setItem(res.data.item);
        setPickupRequest(res.data.pickupRequest);
        setTimeline(res.data.timeline || []);
        setBlockchainSummary(res.data.blockchainSummary || res.data.item?.blockchainSummary || null);
      }
    } catch (err) {
      console.error('Error fetching item details:', err);
      setError(err.response?.data?.message || 'Failed to load e-waste item details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItemDetails();
  }, [id]);

  const copyToClipboard = (text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'registered':
        return <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50">Registered</Badge>;
      case 'pickup_requested':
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
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <DashboardLayout currentRole="customer" title="Device Traceability Journey">
        <div className="p-16 text-center text-[#64748B] rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#087F8C] border-t-transparent mb-3" />
          <p className="text-sm font-medium">Loading verified device custody trail...</p>
        </div>
      </DashboardLayout>
    );
  }

  if (error || !item) {
    return (
      <DashboardLayout currentRole="customer" title="Device Traceability Journey">
        <Card className="border-rose-200 bg-rose-50 p-8 text-center space-y-4 max-w-lg mx-auto shadow-xs">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#172033]">Unable to Load Device Journey</h3>
            <p className="text-xs text-rose-700">{error || 'Device record not found.'}</p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Button onClick={handleBack} variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              <span>Back</span>
            </Button>
            <Button onClick={fetchItemDetails} variant="default" size="sm">
              <RotateCw className="h-4 w-4 mr-1.5" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      </DashboardLayout>
    );
  }

  const currentStageId = STATUS_TO_STAGE_MAP[item.currentStatus] || 1;

  // Formatted timeline events for vertical LifecycleTimeline (includes live receipt status)
  const formattedEvents = timeline.map((event, idx) => ({
    stageId: STATUS_TO_STAGE_MAP[event.new_status] || (idx + 1),
    title: event.event_description,
    timestamp: new Date(event.occurred_at).toLocaleString(),
    location: event.location_description || 'Authorized Facility',
    actor: event.actor_name || 'Authorized Participant',
    tx: event.blockchain_transaction_hash || null,
    dataHash: event.data_hash,
    liveVerificationStatus: event.liveVerificationStatus || null,
    liveBlockNumber: event.liveBlockNumber ?? null,
    liveContractMatch: event.liveContractMatch ?? null,
  }));

  // Compute honest banner summary strictly from live receipt verification
  const verifiedOnChain = blockchainSummary?.verifiedOnChain ?? 0;
  const historicalMissing = blockchainSummary?.historicalReceiptMissing ?? 0;
  const failedOnChain = blockchainSummary?.failedOnChain ?? 0;
  const rpcUnavailable = blockchainSummary?.rpcUnavailable ?? 0;
  const totalEvents = blockchainSummary?.totalEvents ?? timeline.length;

  let bannerVariant = 'default';
  let bannerText = 'No on-chain receipts verified';
  if (failedOnChain > 0) {
    bannerVariant = 'rose';
    bannerText = `${failedOnChain} failed receipt(s) on-chain`;
  } else if (rpcUnavailable > 0 && verifiedOnChain === 0) {
    bannerVariant = 'default';
    bannerText = 'Blockchain RPC unavailable';
  } else if (verifiedOnChain > 0 && historicalMissing === 0) {
    bannerVariant = 'teal';
    bannerText = `${verifiedOnChain} of ${totalEvents} event(s) verified on-chain`;
  } else if (verifiedOnChain > 0 && historicalMissing > 0) {
    bannerVariant = 'amber';
    bannerText = `${verifiedOnChain} verified on-chain · ${historicalMissing} historical receipt(s) missing`;
  } else if (historicalMissing > 0) {
    bannerVariant = 'amber';
    bannerText = `${historicalMissing} historical receipt(s) missing on active chain`;
  }

  return (
    <DashboardLayout
      currentRole="customer"
      title={`${item.brand} ${item.model || ''}`}
      subtitle={`Tracking ID: ${item.wasteCode} • Registered: ${new Date(item.createdAt).toLocaleDateString()}`}
      actions={
        <div className="flex items-center gap-2">
          <Button
            onClick={handleBack}
            variant="outline"
            size="sm"
            className="gap-1.5 border-slate-300 text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{user?.role === 'recycler' ? 'Back to Facility' : (user?.role === 'authority' ? 'Back to Oversight' : 'Back to Inventory')}</span>
          </Button>

          {item.currentStatus === 'registered' && !pickupRequest && (
            <Button
              onClick={() => navigate(`/dashboard/customer/items/${item.id}/pickup`)}
              variant="default"
              size="sm"
              className="gap-1.5 font-semibold"
            >
              <Truck className="h-4 w-4" />
              <span>Schedule Pickup</span>
            </Button>
          )}

          <Button
            onClick={() => navigate(`/verification?id=${encodeURIComponent(item.wasteCode)}`)}
            variant="outline"
            size="sm"
            className="gap-1.5 border-[#087F8C]/40 text-[#087F8C] hover:bg-[#E4F1F2] font-semibold"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Blockchain Audit</span>
          </Button>
        </div>
      }
    >
      {/* Enterprise Status Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E4F1F2] text-[#087F8C] border border-[#C6DCE0] shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-[#172033]">
                Journey record
              </span>
              <Badge variant={bannerVariant} className="font-mono text-[10px]">
                {bannerText}
              </Badge>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Blockchain status reflects the platform record; a proof cannot independently establish that a physical handoff took place.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#64748B] font-medium">Lifecycle Status:</span>
          {getStatusBadge(item.currentStatus)}
        </div>
      </div>

      {/* Two-Column Grid: Device & QR Details (Left 1/3) vs Vertical Journey Trail (Right 2/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column (4 cols): QR Code, Specs & Logistics */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Public QR Code Card */}
          <QrCodeCard
            itemId={item.id}
            wasteCode={item.wasteCode}
            brand={item.brand}
            model={item.model}
            deviceType={item.deviceType}
          />

          {/* Hardware Specifications Card */}
          <Card className="bg-white border-slate-200 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#172033] flex items-center justify-between">
                <span className="flex items-center gap-2">
                  {item.deviceType === 'laptop' ? (
                    <Laptop className="h-4 w-4 text-blue-600" />
                  ) : (
                    <Smartphone className="h-4 w-4 text-[#087F8C]" />
                  )}
                  <span>Hardware Specifications</span>
                </span>
                <span className="capitalize text-xs text-[#64748B] font-medium">
                  {item.deviceType.replace('_', ' ')}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3.5 text-xs">
              
              {/* Tracking ID with Copy */}
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-semibold">Tracking Code</span>
                  <div className="font-mono text-xs font-bold text-[#087F8C]">{item.wasteCode}</div>
                </div>
                <Button
                  onClick={() => copyToClipboard(item.wasteCode)}
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs text-slate-700"
                >
                  <Copy className="h-3 w-3 mr-1" />
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="text-[#64748B] font-medium text-xs">Brand</span>
                  <p className="font-semibold text-[#172033] text-xs mt-0.5">{item.brand}</p>
                </div>
                <div>
                  <span className="text-[#64748B] font-medium text-xs">Model</span>
                  <p className="font-semibold text-[#172033] text-xs mt-0.5">{item.model || 'Standard'}</p>
                </div>
                <div>
                  <span className="text-[#64748B] font-medium text-xs">Condition</span>
                  <p className="font-semibold text-[#172033] capitalize text-xs mt-0.5">{item.condition.replace('_', ' ')}</p>
                </div>
                <div>
                  <span className="text-[#64748B] font-medium text-xs">Weight</span>
                  <p className="font-semibold text-[#172033] text-xs mt-0.5">
                    {item.approximateWeightGrams ? `${item.approximateWeightGrams}g` : 'Unspecified'}
                  </p>
                </div>
              </div>

              {/* IMEI 1 & 2 */}
              {item.imei1 && (
                <div className="pt-2.5 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[#64748B] font-medium text-xs">Primary IMEI 1</span>
                    <Badge variant="outline" className="text-[10px] gap-1 border-slate-200 text-[#64748B] py-0.5">
                      <Lock className="h-2.5 w-2.5 text-amber-600" />
                      <span>Masked</span>
                    </Badge>
                  </div>
                  <p className="font-mono text-xs font-semibold text-[#172033] bg-[#F8FAFC] p-2 rounded border border-slate-200">{item.imei1}</p>
                  {item.imei2 && (
                    <div className="mt-1.5">
                      <span className="text-[11px] text-[#64748B]">Secondary IMEI 2: </span>
                      <span className="font-mono text-xs text-slate-700 ml-1">{item.imei2}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Asset Tag & Tamper Seal */}
              {(item.assetIdentifier || item.tamperSealId || item.submittingOrganization) && (
                <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                  {item.assetIdentifier && (
                    <div>
                      <span className="text-[#64748B] font-medium text-xs">Asset Tag</span>
                      <p className="font-mono text-[#172033] text-xs mt-0.5">{item.assetIdentifier}</p>
                    </div>
                  )}
                  {item.tamperSealId && (
                    <div>
                      <span className="text-[#64748B] font-medium text-xs">Tamper Seal ID</span>
                      <p className="font-mono text-[#087F8C] text-xs font-semibold mt-0.5">{item.tamperSealId}</p>
                    </div>
                  )}
                  {item.submittingOrganization && (
                    <div className="col-span-2">
                      <span className="text-[#64748B] font-medium text-xs">Organization</span>
                      <p className="text-[#172033] mt-0.5 font-medium">{item.submittingOrganization}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Serial Number */}
              {item.serialNumber && (
                <div className="pt-2.5 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[#64748B] font-medium text-xs">Serial Number</span>
                    <Badge variant="outline" className="text-[10px] gap-1 border-slate-200 text-[#64748B] py-0.5">
                      <Lock className="h-2.5 w-2.5" />
                      <span>Private</span>
                    </Badge>
                  </div>
                  <p className="font-mono text-xs font-semibold text-[#172033] bg-[#F8FAFC] p-2 rounded border border-slate-200">{item.serialNumber}</p>
                </div>
              )}

              {/* User Description */}
              {item.description && (
                <div className="pt-2.5 border-t border-slate-100">
                  <span className="text-[#64748B] font-medium text-xs">User Notes</span>
                  <p className="text-slate-700 mt-1 leading-relaxed bg-[#F8FAFC] p-2 rounded border border-slate-200">{item.description}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Doorstep Collection Card */}
          <Card className="bg-white border-slate-200 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#172033] flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-amber-600" />
                  <span>Doorstep Collection</span>
                </span>
                {pickupRequest && (
                  <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-800 bg-amber-50">
                    {pickupRequest.status}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 text-xs space-y-3">
              {pickupRequest ? (
                <>
                  <div>
                    <span className="text-[#64748B] font-medium flex items-center gap-1.5 mb-1">
                      <MapPin className="h-3.5 w-3.5 text-amber-600" />
                      <span>Pickup Address</span>
                    </span>
                    <p className="font-medium text-[#172033] bg-[#F8FAFC] p-2.5 rounded-lg border border-slate-200">
                      {pickupRequest.pickupAddress || pickupRequest.pickup_address || 'Address registered at booking'}
                    </p>
                  </div>

                  {(pickupRequest.requestedPickupDate || pickupRequest.requested_pickup_date) && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[#64748B] flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>Requested Date</span>
                      </span>
                      <strong className="text-[#172033] font-medium">
                        {new Date(pickupRequest.requestedPickupDate || pickupRequest.requested_pickup_date).toLocaleDateString()}
                      </strong>
                    </div>
                  )}

                  {pickupRequest.notes && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[#64748B] font-medium">Dispatch Instructions</span>
                      <p className="text-slate-700 mt-1">{pickupRequest.notes}</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-4 space-y-2">
                  <p className="text-[#64748B]">No collection request scheduled for this device.</p>
                  {item.currentStatus === 'registered' ? (
                    <Button
                      onClick={() => navigate(`/dashboard/customer/items/${item.id}/pickup`)}
                      variant="default"
                      size="sm"
                      className="gap-2 w-full mt-2 font-semibold"
                    >
                      <Truck className="h-4 w-4" />
                      <span>Request Doorstep Pickup</span>
                    </Button>
                  ) : (
                    <p className="text-[11px] text-[#64748B]">
                      This item is already undergoing circular processing.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column (8 cols): Single Unified Vertical Lifecycle Timeline + Protected Evidence */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="bg-white border-slate-200 p-6 shadow-xs">
            <LifecycleTimeline
              currentStageId={currentStageId}
              timelineEvents={formattedEvents}
            />
          </Card>

          <EvidencePanel ewasteItemId={item.id} scope="device" />
        </div>

      </div>
    </DashboardLayout>
  );
}
