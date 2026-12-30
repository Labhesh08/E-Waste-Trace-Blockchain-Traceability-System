import React, { useState, useEffect, useCallback } from 'react';
import { 
  Factory, 
  Wrench, 
  Layers, 
  Award, 
  CheckCircle2, 
  AlertCircle, 
  Microscope, 
  Plus, 
  FileCheck2,
  RefreshCw,
  Search,
  Truck,
  Box,
  Scale,
  ShieldCheck,
  Flame,
  ArrowRight,
  Eye,
  X,
  Printer,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ClipboardCheck,
  AlertTriangle,
  History,
  FileText,
  ShieldAlert,
  UserCheck
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useSearchParams } from 'react-router-dom';

// Material options supported by the recovery facility
const MATERIAL_OPTIONS = [
  { value: 'copper', label: 'Copper (Cu)' },
  { value: 'aluminum', label: 'Aluminum (Al)' },
  { value: 'gold', label: 'Gold (Au)' },
  { value: 'cobalt', label: 'Cobalt (Co)' },
  { value: 'plastics', label: 'Engineering Polymers / Plastics' },
  { value: 'rare_earths', label: 'Rare Earth Elements (Nd, Dy, Pr)' },
  { value: 'steel', label: 'Ferrous Steel' },
  { value: 'lithium', label: 'Lithium (Li)' },
  { value: 'silver', label: 'Silver (Ag)' },
];

const PREDEFINED_COMPONENTS = [
  'Lithium-Ion / Polymer Battery Pack',
  'Motherboard PCB & Logic Circuit',
  'Aluminum-Magnesium Top Cover & Chassis',
  'Display Assembly / LCD Glass',
  'Copper Heat Pipes & Cooling Fan Assembly',
  'Polycarbonate Bottom Enclosure',
  'Optical Drive & Peripheral Sub-modules',
  'Internal Wiring & Ribbon Cable Harness',
];

export function RecyclerDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  // State
  const [stats, setStats] = useState({
    awaitingInspection: 0,
    inDismantling: 0,
    inRecovery: 0,
    readyForCompletion: 0,
    completedRecycling: 0,
    disputedOrRejected: 0,
    totalProcessedWeightGrams: 0,
    incomingInTransit: 0,
    awaitingIntake: 0,
    totalShipments: 0,
    recoveredMaterials: {},
  });
  const [statsLoading, setStatsLoading] = useState(true);

  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'inspection';

  // Active Tab: 'intake' | 'inspection' | 'dismantling' | 'recovery' | 'completion' | 'all' | 'disputes'
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [searchParams]);

  // Items State
  const [items, setItems] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsError, setItemsError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 });

  // Incoming Shipments State
  const [shipments, setShipments] = useState([]);
  const [shipmentsLoading, setShipmentsLoading] = useState(false);

  // Doorstep Pickups State
  const [pickups, setPickups] = useState([]);
  const [pickupsLoading, setPickupsLoading] = useState(false);
  const [selectedPickupToAssign, setSelectedPickupToAssign] = useState(null);
  const [assignAgentName, setAssignAgentName] = useState('');
  const [assignVehicleNumber, setAssignVehicleNumber] = useState('');
  const [assignScheduledDate, setAssignScheduledDate] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [collectingPickupId, setCollectingPickupId] = useState(null);

  // Feedback notifications
  const [successBanner, setSuccessBanner] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Complaints / Dispute Inquiries State
  const [complaints, setComplaints] = useState([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [recyclerResponseText, setRecyclerResponseText] = useState('');
  const [submittingResponse, setSubmittingResponse] = useState(false);

  // Modals
  const [selectedItem, setSelectedItem] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [itemDetailData, setItemDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Intake Modal
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isIntakeOpen, setIsIntakeOpen] = useState(false);
  const [gatePassNumber, setGatePassNumber] = useState('');
  const [verifiedWeightGrams, setVerifiedWeightGrams] = useState('');
  const [intakeNotes, setIntakeNotes] = useState('');
  const [intakeDiscrepancy, setIntakeDiscrepancy] = useState(false);

  // Inspection Modal
  const [isInspectionOpen, setIsInspectionOpen] = useState(false);
  const [inspectionResult, setInspectionResult] = useState('accepted');
  const [deviceCondition, setDeviceCondition] = useState('');
  const [deviceCategory, setDeviceCategory] = useState('laptop');
  const [measuredWeightGrams, setMeasuredWeightGrams] = useState('');
  const [reusableComponents, setReusableComponents] = useState([]);
  const [newComponentInput, setNewComponentInput] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');

  // Dismantling Modal
  const [isDismantlingOpen, setIsDismantlingOpen] = useState(false);
  const [selectedComponents, setSelectedComponents] = useState([
    'Lithium-Ion / Polymer Battery Pack',
    'Motherboard PCB & Logic Circuit',
    'Aluminum-Magnesium Top Cover & Chassis',
  ]);
  const [customComponent, setCustomComponent] = useState('');
  const [hazardConfirmation, setHazardConfirmation] = useState(false);
  const [dismantlingNotes, setDismantlingNotes] = useState('');

  // Material Recovery Modal
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [materialYields, setMaterialYields] = useState([
    { materialType: 'copper', quantityGrams: '' },
    { materialType: 'aluminum', quantityGrams: '' },
    { materialType: 'plastics', quantityGrams: '' },
  ]);

  // Completion Modal
  const [isCompletionOpen, setIsCompletionOpen] = useState(false);
  const [completionWeightGrams, setCompletionWeightGrams] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');

  // Certificate Viewer Modal
  const [isCertViewerOpen, setIsCertViewerOpen] = useState(false);
  const [certificateData, setCertificateData] = useState(null);

  // Action Loading Flag
  const [submitting, setSubmitting] = useState(false);

  // 1. Fetch Facility Stats
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await api.get('/recycler/dashboard-stats');
      if (res.data.success) {
        setStats(res.data.stats || {});
      }
    } catch (err) {
      console.error('Failed to load recycler facility stats:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // 2. Fetch Items Scoped to Active Tab
  const fetchItems = useCallback(async () => {
    setItemsLoading(true);
    setItemsError(null);
    try {
      const params = {
        page,
        limit: 10,
      };

      if (activeTab === 'inspection') {
        params.status = 'received_by_recycler';
      } else if (activeTab === 'dismantling') {
        params.status = 'inspected';
      } else if (activeTab === 'recovery') {
        params.status = 'dismantled';
      } else if (activeTab === 'completion') {
        // Ready for completion or completed
        params.status = 'materials_recovered';
      } else if (activeTab === 'all') {
        params.status = 'all';
      }

      if (searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      const res = await api.get('/recycler/items', { params });
      if (res.data.success) {
        setItems(res.data.items || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      }
    } catch (err) {
      console.error('Failed to load recycler inventory items:', err);
      setItemsError(err.message || 'Failed to load inventory.');
    } finally {
      setItemsLoading(false);
    }
  }, [activeTab, page, searchQuery]);

  // 3. Fetch Incoming Shipments
  const fetchIncomingShipments = useCallback(async () => {
    if (activeTab !== 'intake') return;
    setShipmentsLoading(true);
    try {
      const res = await api.get('/transport/shipments', {
        params: { status: 'delivered', limit: 20 },
      });
      if (res.data.success) {
        setShipments(res.data.shipments || []);
      }
    } catch (err) {
      console.error('Failed to load incoming shipments:', err);
    } finally {
      setShipmentsLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, searchQuery]);

  const fetchComplaints = useCallback(async () => {
    try {
      setComplaintsLoading(true);
      const res = await api.get('/complaints');
      if (res.data?.success) {
        setComplaints(res.data.complaints || []);
      }
    } catch (err) {
      console.warn('Failed to load facility dispute inquiries:', err.message);
    } finally {
      setComplaintsLoading(false);
    }
  }, []);

  const handleSubmitResponse = async (complaintId) => {
    if (!recyclerResponseText.trim()) return;
    setSubmittingResponse(true);
    try {
      const res = await api.post(`/complaints/${complaintId}/recycler-response`, {
        recyclerResponse: recyclerResponseText.trim()
      });
      if (res.data?.success) {
        setRecyclerResponseText('');
        setSelectedComplaint(null);
        triggerSuccess('Official explanation recorded and transmitted to statutory auditor.');
        await fetchComplaints();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to submit facility response');
    } finally {
      setSubmittingResponse(false);
    }
  };

  // Fetch Doorstep Pickups
  const fetchPickups = useCallback(async () => {
    setPickupsLoading(true);
    try {
      const res = await api.get('/recycler/pickups');
      if (res.data?.success) {
        setPickups(res.data.pickups || []);
      }
    } catch (err) {
      console.error('Failed to load doorstep pickups:', err);
    } finally {
      setPickupsLoading(false);
    }
  }, []);

  const handleAssignAgentSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPickupToAssign || !assignAgentName.trim()) return;
    setIsAssigning(true);
    setActionError(null);
    try {
      const res = await api.post(`/recycler/pickups/${selectedPickupToAssign.id}/assign`, {
        collectorName: assignAgentName.trim(),
        vehicleNumber: assignVehicleNumber.trim() || undefined,
        scheduledDate: assignScheduledDate || undefined,
      });
      if (res.data?.success) {
        triggerSuccess(`Collection agent assigned to ${selectedPickupToAssign.waste_code}.`);
        setSelectedPickupToAssign(null);
        setAssignAgentName('');
        setAssignVehicleNumber('');
        setAssignScheduledDate('');
        fetchPickups();
        fetchStats();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to assign agent');
    } finally {
      setIsAssigning(false);
    }
  };

  const handleCollectPickup = async (pickup) => {
    if (!window.confirm(`Confirm physical doorstep collection for ${pickup.waste_code}? This will transition the device to collected and transfer custody into your facility intake dock.`)) {
      return;
    }
    setCollectingPickupId(pickup.id);
    setActionError(null);
    try {
      const res = await api.post(`/recycler/pickups/${pickup.id}/collect`, {
        notes: `Collected by authorized agent from ${pickup.pickup_address || 'customer location'}.`,
      });
      if (res.data?.success) {
        triggerSuccess(`Successfully collected ${pickup.waste_code}! Gate intake shipment generated.`);
        fetchPickups();
        fetchIncomingShipments();
        fetchStats();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to record pickup collection');
    } finally {
      setCollectingPickupId(null);
    }
  };

  useEffect(() => {
    fetchPickups();
  }, [fetchPickups]);

  useEffect(() => {
    if (activeTab === 'intake') {
      fetchIncomingShipments();
    } else if (activeTab === 'pickups') {
      fetchPickups();
    } else if (activeTab === 'disputes') {
      fetchComplaints();
    } else {
      fetchItems();
    }
  }, [activeTab, fetchItems, fetchIncomingShipments, fetchComplaints, fetchPickups]);

  // Display flash notification
  const triggerSuccess = (msg) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 5000);
  };

  // 4. Open Item Detail Dossier
  const handleOpenDetail = async (item) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await api.get(`/recycler/items/${item.id}`);
      if (res.data.success) {
        setItemDetailData(res.data);
      }
    } catch (err) {
      console.error('Failed to load item detail dossier:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  // 5. Submit Gate Intake Confirmation
  const handleConfirmIntake = async (e) => {
    e.preventDefault();
    if (!selectedShipment) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        gatePassNumber: gatePassNumber.trim() || `GATE-${Math.floor(1000 + Math.random() * 9000)}`,
        verifiedWeightGrams: verifiedWeightGrams ? parseInt(verifiedWeightGrams, 10) : undefined,
        intakeNotes: intakeDiscrepancy 
          ? `[DISCREPANCY FLAGGED]: ${intakeNotes}`
          : intakeNotes,
      };

      const res = await api.post(`/transport/shipments/${selectedShipment.id}/confirm-receipt`, payload);
      if (res.data.success) {
        triggerSuccess(`Shipment ${selectedShipment.shipment_reference} verified & checked in at facility gate.`);
        setIsIntakeOpen(false);
        fetchStats();
        fetchIncomingShipments();
      }
    } catch (err) {
      setActionError(err.message || 'Failed to acknowledge receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  // 6. Submit QA Inspection
  const handleOpenInspection = (item) => {
    setSelectedItem(item);
    setInspectionResult('accepted');
    setDeviceCondition(item.condition || '');
    setDeviceCategory(item.deviceType || 'laptop');
    setMeasuredWeightGrams(item.weightGrams ? String(item.weightGrams) : '');
    setReusableComponents([]);
    setInspectionNotes('');
    setEvidenceReference('');
    setActionError(null);
    setIsInspectionOpen(true);
  };

  const handleAddReusableComponent = (comp) => {
    if (!comp || reusableComponents.includes(comp)) return;
    setReusableComponents([...reusableComponents, comp]);
    setNewComponentInput('');
  };

  const handleRemoveReusableComponent = (comp) => {
    setReusableComponents(reusableComponents.filter((c) => c !== comp));
  };

  const handleSubmitInspection = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    if (!deviceCondition.trim()) {
      setActionError('Device condition assessment is required.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        inspectionResult,
        deviceCondition: deviceCondition.trim(),
        deviceCategory,
        measuredWeightGrams: measuredWeightGrams ? parseInt(measuredWeightGrams, 10) : undefined,
        reusableComponents,
        notes: inspectionNotes.trim() || undefined,
        evidenceReference: evidenceReference.trim() || undefined,
      };

      const res = await api.post(`/recycler/items/${selectedItem.id}/inspect`, payload);
      if (res.data.success) {
        triggerSuccess(`QA inspection recorded for ${selectedItem.wasteCode}. Decision: ${inspectionResult.toUpperCase()}.`);
        setIsInspectionOpen(false);
        fetchStats();
        fetchItems();
      }
    } catch (err) {
      setActionError(err.message || 'Failed to submit inspection.');
    } finally {
      setSubmitting(false);
    }
  };

  // 7. Submit Dismantling
  const handleOpenDismantling = (item) => {
    setSelectedItem(item);
    setSelectedComponents([
      'Lithium-Ion / Polymer Battery Pack',
      'Motherboard PCB & Logic Circuit',
      'Aluminum-Magnesium Top Cover & Chassis',
    ]);
    setHazardConfirmation(false);
    setDismantlingNotes('');
    setActionError(null);
    setIsDismantlingOpen(true);
  };

  const toggleComponent = (comp) => {
    if (selectedComponents.includes(comp)) {
      setSelectedComponents(selectedComponents.filter((c) => c !== comp));
    } else {
      setSelectedComponents([...selectedComponents, comp]);
    }
  };

  const handleAddCustomComponent = () => {
    if (!customComponent.trim()) return;
    if (!selectedComponents.includes(customComponent.trim())) {
      setSelectedComponents([...selectedComponents, customComponent.trim()]);
    }
    setCustomComponent('');
  };

  const handleSubmitDismantling = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    if (selectedComponents.length === 0) {
      setActionError('Please specify at least one separated hardware component.');
      return;
    }

    if (!hazardConfirmation) {
      setActionError('Safety confirmation is mandatory: Lithium batteries and hazardous components must be isolated.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        componentsSeparated: selectedComponents,
        hazardousMaterialsSafeguarded: true,
        notes: dismantlingNotes.trim() || undefined,
      };

      const res = await api.post(`/recycler/items/${selectedItem.id}/dismantle`, payload);
      if (res.data.success) {
        triggerSuccess(`Dismantling recorded for ${selectedItem.wasteCode}. Components separated: ${selectedComponents.length}.`);
        setIsDismantlingOpen(false);
        fetchStats();
        fetchItems();
      }
    } catch (err) {
      setActionError(err.message || 'Failed to record dismantling.');
    } finally {
      setSubmitting(false);
    }
  };

  // 8. Submit Material Recovery Yields
  const handleOpenRecovery = (item) => {
    setSelectedItem(item);
    setMaterialYields([
      { materialType: 'copper', quantityGrams: '' },
      { materialType: 'aluminum', quantityGrams: '' },
      { materialType: 'plastics', quantityGrams: '' },
    ]);
    setActionError(null);
    setIsRecoveryOpen(true);
  };

  const handleUpdateMaterialRow = (index, field, value) => {
    const updated = [...materialYields];
    updated[index][field] = value;
    setMaterialYields(updated);
  };

  const handleAddMaterialRow = () => {
    setMaterialYields([...materialYields, { materialType: 'gold', quantityGrams: '' }]);
  };

  const handleRemoveMaterialRow = (index) => {
    if (materialYields.length <= 1) return;
    setMaterialYields(materialYields.filter((_, i) => i !== index));
  };

  const totalYieldGrams = materialYields.reduce(
    (sum, m) => sum + (parseInt(m.quantityGrams, 10) || 0),
    0
  );

  const handleSubmitRecovery = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    // Filter valid rows
    const validRows = materialYields
      .filter((m) => m.materialType && m.quantityGrams && parseInt(m.quantityGrams, 10) > 0)
      .map((m) => ({
        materialType: m.materialType,
        quantityGrams: parseInt(m.quantityGrams, 10),
      }));

    if (validRows.length === 0) {
      setActionError('Please record at least one material yield with a positive weight in grams.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        materials: validRows,
      };

      const res = await api.post(`/recycler/items/${selectedItem.id}/recover-materials`, payload);
      if (res.data.success) {
        triggerSuccess(`Material recovery recorded for ${selectedItem.wasteCode}. Recovered ${totalYieldGrams}g across ${validRows.length} fractions.`);
        setIsRecoveryOpen(false);
        fetchStats();
        fetchItems();
      }
    } catch (err) {
      setActionError(err.message || 'Failed to record material recovery.');
    } finally {
      setSubmitting(false);
    }
  };

  // 9. Submit Recycling Completion & Certificate Minting
  const handleOpenCompletion = (item) => {
    setSelectedItem(item);
    setCompletionWeightGrams(item.weightGrams ? String(item.weightGrams) : '1000');
    setCompletionNotes('');
    setActionError(null);
    setIsCompletionOpen(true);
  };

  const handleSubmitCompletion = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        totalProcessedWeightGrams: completionWeightGrams ? parseInt(completionWeightGrams, 10) : undefined,
        certificateNotes: completionNotes.trim() || undefined,
      };

      const res = await api.post(`/recycler/items/${selectedItem.id}/complete-recycling`, payload);
      if (res.data.success) {
        triggerSuccess(`Official recycling certificate minted for ${selectedItem.wasteCode}: ${res.data.certificate.certificate_number}`);
        setIsCompletionOpen(false);
        fetchStats();
        fetchItems();
      }
    } catch (err) {
      setActionError(err.message || 'Failed to complete recycling.');
    } finally {
      setSubmitting(false);
    }
  };

  // 10. View Certificate
  const handleViewCertificate = async (item) => {
    try {
      const res = await api.get(`/recycler/certificates/${item.certificateNumber || item.id}`);
      if (res.data.success) {
        setCertificateData(res.data.certificate);
        setIsCertViewerOpen(true);
      }
    } catch (err) {
      console.error('Failed to load certificate:', err);
      triggerSuccess('Certificate not found.');
    }
  };

  return (
    <DashboardLayout
      currentRole="recycler"
      title="Recycler Processing Plant"
      subtitle="Authorized R2 / CPCB processing line: Ingest hardware shipments, supervise mechanical dismantling, quantify material yields, and mint official circular certificates."
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="amber" className="text-xs font-mono px-3 py-1.5 flex items-center gap-1.5">
            <Factory className="h-3.5 w-3.5" />
            <span>Facility: {user?.recyclerName || 'EcoTech Recyclers Pvt Ltd'}</span>
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchStats();
              if (activeTab === 'intake') fetchIncomingShipments();
              else fetchItems();
            }}
            className="h-8 gap-1.5 text-xs border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${statsLoading || itemsLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      }
    >
      {/* Success Notification Banner */}
      {successBanner && (
        <div className="rounded-xl border border-[#087F8C]/40 bg-[#164E57] p-4 text-[#E4F1F2] text-xs sm:text-sm flex items-center justify-between shadow-lg shadow-[#164E57]">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#9EDDE3] shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-[#9EDDE3] hover:text-[#9ED0D5]">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Stats Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Truck className="h-3 w-3 text-[#087F8C]" />
            <span>Doorstep Pickups</span>
          </span>
          <div className="text-xl font-bold text-[#087F8C] mt-1">
            {stats.awaitingPickups ?? pickups.length}
          </div>
          <span className="text-[11px] text-slate-500">Customer requests</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Truck className="h-3 w-3 text-cyan-600" />
            <span>Awaiting Gate Intake</span>
          </span>
          <div className="text-xl font-bold text-cyan-600 mt-1">
            {stats.awaitingIntake}
          </div>
          <span className="text-[11px] text-slate-500">At facility dock</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Microscope className="h-3 w-3 text-amber-600" />
            <span>QA Inspection Bay</span>
          </span>
          <div className="text-xl font-bold text-amber-600 mt-1">
            {stats.awaitingInspection}
          </div>
          <span className="text-[11px] text-slate-500">Received units</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Wrench className="h-3 w-3 text-teal-600" />
            <span>Dismantling Line</span>
          </span>
          <div className="text-xl font-bold text-teal-600 mt-1">
            {stats.inDismantling}
          </div>
          <span className="text-[11px] text-slate-500">Inspected units</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Layers className="h-3 w-3 text-indigo-600" />
            <span>Material Recovery</span>
          </span>
          <div className="text-xl font-bold text-indigo-600 mt-1">
            {stats.inRecovery}
          </div>
          <span className="text-[11px] text-slate-500">Dismantled units</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-fuchsia-600" />
            <span>Ready for Certificate</span>
          </span>
          <div className="text-xl font-bold text-fuchsia-600 mt-1">
            {stats.readyForCompletion || 0}
          </div>
          <span className="text-[11px] text-slate-500">Yields logged</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Award className="h-3 w-3 text-[#087F8C]" />
            <span>Completed & Certified</span>
          </span>
          <div className="text-xl font-bold text-[#087F8C] mt-1">
            {stats.completedRecycling}
          </div>
          <span className="text-[11px] text-slate-500">Certificates minted</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <Scale className="h-3 w-3 text-blue-600" />
            <span>Total Recycled Weight</span>
          </span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {(stats.totalProcessedWeightGrams / 1000).toFixed(1)} kg
          </div>
          <span className="text-[11px] text-slate-500">Net circular mass</span>
        </div>
      </div>

      {/* Recovered Materials Breakdown Bar */}
      {stats.recoveredMaterials && Object.keys(stats.recoveredMaterials).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-amber-600" />
              <span>Plant Aggregated Material Yields</span>
            </span>
            <span className="text-[11px] text-slate-500 font-mono">CPCB Schedule II Validated</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-9 gap-2">
            {Object.entries(stats.recoveredMaterials).map(([material, grams]) => (
              <div key={material} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex flex-col justify-between">
                <span className="text-[11px] capitalize text-slate-600 font-medium truncate">
                  {material.replace(/_/g, ' ')}
                </span>
                <span className="text-sm font-mono font-bold text-amber-600 mt-1">
                  {grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Processing Pipeline Tabs */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveTab('pickups')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'pickups'
                  ? 'bg-[#087F8C] text-[#087F8C] border border-[#087F8C]/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Truck className="h-3.5 w-3.5 text-[#087F8C]" />
              <span>Doorstep Pickups</span>
              {(stats.awaitingPickups || pickups.length) > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-[#087F8C] text-[#087F8C] rounded text-[10px]">
                  {stats.awaitingPickups || pickups.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('intake')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'intake'
                  ? 'bg-cyan-500/15 text-cyan-700 border border-cyan-500/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Gate Intake</span>
              {stats.awaitingIntake > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-cyan-500/20 text-cyan-700 rounded text-[10px]">
                  {stats.awaitingIntake}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('inspection')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'inspection'
                  ? 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Microscope className="h-3.5 w-3.5" />
              <span>QA Inspection Bay</span>
              {stats.awaitingInspection > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-amber-500/20 text-amber-700 rounded text-[10px]">
                  {stats.awaitingInspection}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('dismantling')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'dismantling'
                  ? 'bg-teal-500/15 text-teal-700 border border-teal-500/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>Dismantling Line</span>
              {stats.inDismantling > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-teal-500/20 text-teal-700 rounded text-[10px]">
                  {stats.inDismantling}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('recovery')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'recovery'
                  ? 'bg-indigo-500/15 text-indigo-700 border border-indigo-500/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Material Recovery</span>
              {stats.inRecovery > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-indigo-500/20 text-indigo-700 rounded text-[10px]">
                  {stats.inRecovery}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('completion')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'completion'
                  ? 'bg-[#087F8C] text-[#087F8C] border border-[#087F8C]/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              <span>Completion & Certificate</span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'all'
                  ? 'bg-slate-200 text-slate-900 border border-slate-300'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>All Facility Items</span>
            </button>

            <button
              onClick={() => setActiveTab('disputes')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'disputes'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              <span>Dispute Inquiries ({complaints.length})</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search tracking ID or model..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* VIEW: CONSUMER DISPUTE INQUIRIES & RECYCLER RESPONSE */}
        {activeTab === 'disputes' && (
          <div className="space-y-4">
            <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-xs text-rose-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Customer Dispute Desk:</strong> Formal inquiries submitted by device owners or statutory auditors regarding specification discrepancies, missing components, or processing delays.
                </span>
              </div>
              <Button onClick={fetchComplaints} variant="outline" size="sm" className="h-7 text-xs border-rose-300 text-rose-700 hover:bg-rose-100">
                Refresh Inquiries
              </Button>
            </div>

            {complaintsLoading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-xs">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-600" />
                <p className="text-xs font-medium">Loading dispute inquiries...</p>
              </div>
            ) : complaints.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-xs">
                <CheckCircle2 className="h-10 w-10 text-[#087F8C] mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-[#172033]">Zero Outstanding Inquiries</h3>
                <p className="text-xs text-[#64748B] mt-1 max-w-md mx-auto">
                  All assigned devices are clear of customer disputes and statutory audit inquiries.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {complaints.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#172033]">{c.complaint_number}</span>
                          <span className="font-mono text-xs font-semibold text-[#087F8C]">{c.waste_code}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                            {c.status?.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <span className="text-xs text-[#64748B] mt-0.5 block capitalize">
                          Category: <strong>{c.category?.replace(/_/g, ' ')}</strong>
                        </span>
                      </div>
                      <div>
                        <Button
                          onClick={() => setSelectedComplaint(c)}
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-slate-300 text-slate-800 hover:bg-slate-50 font-semibold"
                        >
                          {c.recycler_response ? 'Update Facility Response' : 'Draft Official Response'}
                        </Button>
                      </div>
                    </div>

                    <div className="text-xs space-y-2">
                      <div className="p-3 bg-[#F8FAFC] rounded-lg border border-slate-200">
                        <span className="text-[10px] font-semibold text-[#64748B] uppercase block">Customer Allegation</span>
                        {c.title && <h5 className="font-semibold text-slate-800">{c.title}</h5>}
                        <p className="text-[#172033] mt-0.5">{c.description || c.statement}</p>
                      </div>

                      {c.evidence_request_note && (
                        <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                          <span className="text-[10px] font-semibold text-purple-900 uppercase block">Auditor Evidence Demand</span>
                          <p className="text-purple-800 mt-0.5">{c.evidence_request_note}</p>
                        </div>
                      )}

                      {c.recycler_response && (
                        <div className="p-3 bg-[#E4F1F2] rounded-lg border border-[#9ED0D5]">
                          <span className="text-[10px] font-semibold text-[#164E57] uppercase block">Facility Response on Record</span>
                          <p className="text-[#164E57] mt-0.5">{c.recycler_response}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 0: DOORSTEP PICKUPS QUEUE */}
        {activeTab === 'pickups' && (
          <div className="space-y-4">
            <div className="p-4 bg-[#E4F1F2] rounded-xl border border-[#9ED0D5] text-xs text-[#164E57] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 text-[#087F8C] shrink-0" />
                <span>
                  <strong>Customer Doorstep Collection Queue:</strong> Review pickup requests submitted by consumers, dispatch your field collection driver, and confirm physical handover into facility custody.
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchPickups}
                className="text-xs bg-white text-[#164E57] border-[#087F8C]/40 hover:bg-[#D1E7E9] shrink-0"
              >
                <RefreshCw className="h-3 w-3 mr-1" />
                Refresh Queue
              </Button>
            </div>

            {pickupsLoading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-sm">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-[#087F8C]" />
                <p className="text-xs font-medium">Loading customer pickup queue...</p>
              </div>
            ) : pickups.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
                <Truck className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-slate-900">No Pending Doorstep Pickups</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  When customers register hardware and request doorstep collection, their pickup orders will populate here for driver dispatch and physical receipt.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pickups.map((p) => {
                  const isAssigned = ['assigned', 'scheduled'].includes(p.status);
                  const isCollected = p.status === 'collected';

                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover transition-colors shadow-2xs"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5] shrink-0">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#087F8C]">
                              {p.waste_code}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                              isCollected
                                ? 'bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5]'
                                : isAssigned
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {p.status?.replace(/_/g, ' ')}
                            </span>
                            <span className="text-xs text-slate-500 font-medium capitalize">
                              {p.device_type} • {p.brand} {p.model}
                            </span>
                          </div>

                          <div className="text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                              <strong>Pickup Address:</strong> {p.pickup_address || 'Customer Residence'}
                            </span>
                            {p.requested_pickup_date && (
                              <span>
                                <strong>Requested Date:</strong> {new Date(p.requested_pickup_date).toLocaleDateString()}
                              </span>
                            )}
                            {p.customer_phone && (
                              <span>
                                <strong>Contact:</strong> {p.customer_phone}
                              </span>
                            )}
                          </div>

                          {isAssigned && p.collector_name && (
                            <div className="text-xs text-blue-700 bg-blue-50/60 border border-blue-100 rounded-md px-2.5 py-1 inline-block mt-1">
                              <strong>Assigned Driver:</strong> {p.collector_name} {p.vehicle_number ? `(${p.vehicle_number})` : ''}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isCollected && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedPickupToAssign(p);
                              setAssignAgentName(p.collector_name || 'Ravi Sharma (Fleet #12)');
                              setAssignVehicleNumber(p.vehicle_number || 'DL-01-AB-4029');
                              setAssignScheduledDate(p.scheduled_pickup_date ? p.scheduled_pickup_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
                            }}
                            className="text-xs border-slate-300 text-slate-800 hover:bg-slate-50"
                          >
                            <UserCheck className="h-3.5 w-3.5 mr-1 text-slate-600" />
                            <span>{isAssigned ? 'Reassign Driver' : 'Assign Agent'}</span>
                          </Button>
                        )}

                        {!isCollected && (
                          <Button
                            type="button"
                            size="sm"
                            variant="gradient"
                            disabled={collectingPickupId === p.id}
                            onClick={() => handleCollectPickup(p)}
                            className="text-xs font-semibold shadow-2xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            <span>{collectingPickupId === p.id ? 'Collecting...' : 'Confirm Doorstep Collection'}</span>
                          </Button>
                        )}

                        {isCollected && (
                          <span className="text-xs font-semibold text-[#087F8C] bg-[#E4F1F2] border border-[#9ED0D5] px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Custody Received
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 1: GATE INTAKE & INCOMING SHIPMENTS */}
        {activeTab === 'intake' && (
          <div className="space-y-4">
            {shipmentsLoading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-sm">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-cyan-600" />
                <p className="text-xs font-medium">Querying incoming logistics shipments...</p>
              </div>
            ) : shipments.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
                <Truck className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-slate-900">No Incoming Shipments Awaiting Intake</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  When collection hubs dispatch e-waste to this facility and transporters arrive at the gate, they will populate here for formal gate pass verification.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {shipments.map((shipment) => (
                  <div
                    key={shipment.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover transition-colors shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-200 shrink-0">
                        <Truck className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-700">
                            {shipment.shipment_reference}
                          </span>
                          <Badge variant="cyan">
                            Status: {shipment.status.toUpperCase()}
                          </Badge>
                          {shipment.vehicle_number && (
                            <span className="text-[11px] text-slate-500 font-mono">
                              Fleet: {shipment.vehicle_number}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Item: {shipment.waste_code || shipment.ewaste_item_id}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>Origin: {shipment.origin_center_name || 'Collection Hub'}</span>
                          <span>Transporter: {shipment.transporter_name || 'Fleet Operator'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="gradient"
                        onClick={() => {
                          setSelectedShipment(shipment);
                          setGatePassNumber(`GP-${Math.floor(1000 + Math.random() * 9000)}`);
                          setVerifiedWeightGrams('');
                          setIntakeNotes('');
                          setIntakeDiscrepancy(false);
                          setIsIntakeOpen(true);
                        }}
                        className="h-9 text-xs gap-1.5"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        <span>Acknowledge Gate Receipt</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2 to 6: ITEMS IN VARIOUS STAGES */}
        {activeTab !== 'intake' && activeTab !== 'disputes' && (
          <div className="space-y-4">
            {itemsLoading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-sm">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-amber-600" />
                <p className="text-xs font-medium">Loading facility inventory records...</p>
              </div>
            ) : itemsError ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-6 text-center text-red-700 text-xs shadow-sm">
                <AlertTriangle className="h-6 w-6 text-red-600 mx-auto mb-2" />
                <p className="font-semibold">{itemsError}</p>
                <Button size="sm" variant="outline" onClick={fetchItems} className="mt-3 text-xs border-red-300 text-red-700">
                  Retry Loading
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
                <Box className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-slate-900">No Items in this Processing Stage</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {activeTab === 'inspection' && 'No items awaiting QA inspection. Check Gate Intake for incoming shipments.'}
                  {activeTab === 'dismantling' && 'No inspected items currently ready for disassembly.'}
                  {activeTab === 'recovery' && 'No dismantled items waiting for hydrometallurgical / physical material recovery.'}
                  {activeTab === 'completion' && 'No items awaiting final certification.'}
                  {activeTab === 'all' && 'No items match your active search filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3 hover transition-colors"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200 shrink-0">
                          {item.currentStatus === 'received_by_recycler' && <Microscope className="h-5 w-5" />}
                          {item.currentStatus === 'inspected' && <Wrench className="h-5 w-5" />}
                          {item.currentStatus === 'dismantled' && <Layers className="h-5 w-5" />}
                          {item.currentStatus === 'materials_recovered' && <Award className="h-5 w-5" />}
                          {item.currentStatus === 'recycled' && <FileCheck2 className="h-5 w-5" />}
                          {!['received_by_recycler', 'inspected', 'dismantled', 'materials_recovered', 'recycled'].includes(item.currentStatus) && (
                            <Box className="h-5 w-5" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-amber-600">
                              {item.wasteCode}
                            </span>
                            <Badge
                              variant={
                                item.currentStatus === 'recycled'
                                  ? 'emerald'
                                  : item.currentStatus === 'received_by_recycler'
                                  ? 'cyan'
                                  : 'amber'
                              }
                            >
                              Status: {item.currentStatus.replace(/_/g, ' ').toUpperCase()}
                            </Badge>
                            <span className="text-xs text-slate-500 capitalize">
                              {item.deviceType} • {item.brand}
                            </span>
                          </div>
                          <h4 className="text-base font-bold text-slate-900">
                            {item.model || `${item.brand} Device`}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            {item.weightGrams && <span>Weight: {item.weightGrams}g</span>}
                            <span>Condition: {item.condition || 'Customer logged'}</span>
                            {item.shipmentReference && (
                              <span className="font-mono text-cyan-600">Shipment: {item.shipmentReference}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons based on status */}
                      <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenDetail(item)}
                          className="h-9 text-xs border-slate-200 bg-slate-50 hover:bg-slate-100:bg-[#F8FAFC] text-slate-700"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          <span>Dossier</span>
                        </Button>

                        {/* STAGE 6: INSPECTION */}
                        {item.currentStatus === 'received_by_recycler' && (
                          <Button
                            size="sm"
                            variant="gradient"
                            onClick={() => handleOpenInspection(item)}
                            className="h-9 text-xs gap-1.5"
                          >
                            <Microscope className="h-3.5 w-3.5" />
                            <span>QA Inspection</span>
                          </Button>
                        )}

                        {/* STAGE 7: DISMANTLING */}
                        {item.currentStatus === 'inspected' && (
                          <Button
                            size="sm"
                            variant="gradient"
                            onClick={() => handleOpenDismantling(item)}
                            className="h-9 text-xs gap-1.5 bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            <span>Record Dismantling</span>
                          </Button>
                        )}

                        {/* STAGE 8: MATERIAL RECOVERY */}
                        {item.currentStatus === 'dismantled' && (
                          <Button
                            size="sm"
                            variant="gradient"
                            onClick={() => handleOpenRecovery(item)}
                            className="h-9 text-xs gap-1.5 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700"
                          >
                            <Layers className="h-3.5 w-3.5" />
                            <span>Log Material Yields</span>
                          </Button>
                        )}

                        {/* STAGE 9: RECYCLING COMPLETION */}
                        {item.currentStatus === 'materials_recovered' && (
                          <Button
                            size="sm"
                            variant="gradient"
                            onClick={() => handleOpenCompletion(item)}
                            className="h-9 text-xs gap-1.5 bg-gradient-to-r from-[#087F8C] to-teal-600 hover:from-emerald-600 hover:to-teal-700"
                          >
                            <Award className="h-3.5 w-3.5" />
                            <span>Mint Certificate</span>
                          </Button>
                        )}

                        {/* ALREADY RECYCLED */}
                        {item.currentStatus === 'recycled' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleViewCertificate(item)}
                            className="h-9 text-xs border-cyan-500/40 bg-cyan-50 text-cyan-700 hover:bg-cyan-100:bg-cyan-900/60"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 mr-1" />
                            <span>View Certificate</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs text-slate-500">
                    <span>
                      Showing Page {pagination.page} of {pagination.totalPages} ({pagination.total} total items)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                        className="h-8 px-2 border-slate-200 text-slate-700"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page >= pagination.totalPages}
                        onClick={() => setPage(page + 1)}
                        className="h-8 px-2 border-slate-200"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ====================================================================== */}
      {/* MODAL 0: ASSIGN FIELD COLLECTION AGENT                                 */}
      {/* ====================================================================== */}
      {selectedPickupToAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-[#087F8C]" />
                <h3 className="text-base font-bold text-slate-900">Assign Field Collection Agent</h3>
              </div>
              <button onClick={() => setSelectedPickupToAssign(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignAgentSubmit} className="space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Device Code:</span>
                  <span className="font-mono text-[#087F8C] font-bold">{selectedPickupToAssign.waste_code}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Customer Address:</span>
                  <span className="text-slate-900 font-medium truncate max-w-[200px]">{selectedPickupToAssign.pickup_address}</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Agent / Driver Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={assignAgentName}
                  onChange={(e) => setAssignAgentName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-[#087F8C] font-medium"
                  placeholder="e.g. Ramesh Kumar (Doorstep Dispatch #4)"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Transit Vehicle Number
                </label>
                <input
                  type="text"
                  value={assignVehicleNumber}
                  onChange={(e) => setAssignVehicleNumber(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-[#087F8C] font-mono"
                  placeholder="e.g. DL-04-TR-1029"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Scheduled Collection Date
                </label>
                <input
                  type="date"
                  value={assignScheduledDate}
                  onChange={(e) => setAssignScheduledDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-[#087F8C]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setSelectedPickupToAssign(null)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={isAssigning} className="text-xs font-semibold">
                  {isAssigning ? 'Dispatching...' : 'Dispatch Agent'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 1: GATE INTAKE & SHIPMENT ACKNOWLEDGEMENT                        */}
      {/* ====================================================================== */}
      {isIntakeOpen && selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-cyan-600" />
                <h3 className="text-base font-bold text-slate-900">Facility Gate Intake & Receipt</h3>
              </div>
              <button onClick={() => setIsIntakeOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg bg-red-50 border border-red-300 p-3 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmIntake} className="space-y-4 text-xs">
              <div className="rounded-lg bg-slate-50 p-3 border border-slate-200 space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Shipment Reference:</span>
                  <span className="font-mono text-cyan-600 font-bold">{selectedShipment.shipment_reference}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Item Waste Code:</span>
                  <span className="font-mono text-slate-900 font-medium">{selectedShipment.waste_code}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Assigned Transporter:</span>
                  <span className="text-slate-900 font-medium">{selectedShipment.transporter_name}</span>
                </div>
                {selectedShipment.vehicle_number && (
                  <div className="flex justify-between text-slate-600">
                    <span>Vehicle Reg:</span>
                    <span className="font-mono text-slate-900 font-medium">{selectedShipment.vehicle_number}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Gate Pass Number <span className="text-cyan-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={gatePassNumber}
                  onChange={(e) => setGatePassNumber(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500 font-mono"
                  placeholder="e.g. GATE-2025-0912"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Gross Weighbridge / Intake Weight (grams)
                </label>
                <input
                  type="number"
                  value={verifiedWeightGrams}
                  onChange={(e) => setVerifiedWeightGrams(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                  placeholder="e.g. 1420"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={intakeDiscrepancy}
                    onChange={(e) => setIntakeDiscrepancy(e.target.checked)}
                    className="rounded border-slate-300 bg-white text-cyan-600 focus:ring-0"
                  />
                  <span>Flag shipment discrepancy / transit damage on arrival</span>
                </label>
                {intakeDiscrepancy && (
                  <p className="text-[11px] text-amber-600">
                    Discrepancy will be logged in the immutable audit trail and flagged for administrative compliance review.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Intake Condition Notes
                </label>
                <textarea
                  rows={2}
                  value={intakeNotes}
                  onChange={(e) => setIntakeNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                  placeholder="Seal intact, package undamaged, verified serial label..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsIntakeOpen(false)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={submitting} className="text-xs gap-1.5">
                  {submitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Confirm Custody Handover</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 2: QA DEVICE INSPECTION FORM                                     */}
      {/* ====================================================================== */}
      {isInspectionOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Microscope className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">QA Intake Device Inspection</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{selectedItem.wasteCode} • {selectedItem.brand} {selectedItem.model}</p>
                </div>
              </div>
              <button onClick={() => setIsInspectionOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitInspection} className="space-y-4 text-xs">
              {/* Inspection Decision */}
              <div>
                <label className="block text-slate-700 font-medium mb-1.5">
                  Inspection QA Decision <span className="text-amber-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectionResult('accepted')}
                    className={`py-2 px-3 rounded-lg border text-center font-semibold transition-colors ${
                      inspectionResult === 'accepted'
                        ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C]'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Accepted for Processing
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectionResult('requires_review')}
                    className={`py-2 px-3 rounded-lg border text-center font-semibold transition-colors ${
                      inspectionResult === 'requires_review'
                        ? 'border-amber-500 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Requires Further Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectionResult('rejected')}
                    className={`py-2 px-3 rounded-lg border text-center font-semibold transition-colors ${
                      inspectionResult === 'rejected'
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Rejected / Non-Compliant
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Device Category <span className="text-amber-500">*</span>
                  </label>
                  <select
                    value={deviceCategory}
                    onChange={(e) => setDeviceCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
                  >
                    <option value="laptop">Laptop / Notebook</option>
                    <option value="mobile_phone">Mobile Phone / Smartphone</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Calibrated Measured Weight (grams)
                  </label>
                  <input
                    type="number"
                    value={measuredWeightGrams}
                    onChange={(e) => setMeasuredWeightGrams(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
                    placeholder="e.g. 1350"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Observed Physical Condition Assessment <span className="text-amber-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={deviceCondition}
                  onChange={(e) => setDeviceCondition(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
                  placeholder="e.g. Chassis intact without chemical leakage. Battery exhibits swelling; isolate prior to crushing."
                />
              </div>

              {/* Reusable Components */}
              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Reusable / Refurbishable Components Identified
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newComponentInput}
                    onChange={(e) => setNewComponentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddReusableComponent(newComponentInput.trim());
                      }
                    }}
                    placeholder="e.g. 16GB DDR4 RAM, 512GB SSD..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleAddReusableComponent(newComponentInput.trim())}
                    className="h-8 text-xs border-slate-300 text-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add
                  </Button>
                </div>

                {/* Predefined common salvageable parts */}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {['16GB DDR4 RAM', '512GB NVMe SSD', 'FHD Display Panel', 'Keyboard Assembly', 'Camera Module'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleAddReusableComponent(preset)}
                      className={`text-[11px] px-2 py-0.5 rounded border transition-colors ${
                        reusableComponents.includes(preset)
                          ? 'bg-amber-50 text-amber-700 border-amber-300'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover'
                      }`}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {reusableComponents.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200">
                    {reusableComponents.map((comp) => (
                      <span
                        key={comp}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[11px]"
                      >
                        <span>{comp}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveReusableComponent(comp)}
                          className="hover:text-slate-900"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Evidence / Inspection Photo Reference ID
                  </label>
                  <input
                    type="text"
                    value={evidenceReference}
                    onChange={(e) => setEvidenceReference(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500 font-mono"
                    placeholder="e.g. INSP-QA-2025-081"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    QA Inspector Notes
                  </label>
                  <input
                    type="text"
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
                    placeholder="e.g. Cleared for mechanical dismantling Bay B"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsInspectionOpen(false)} className="text-xs border-slate-300 text-slate-700">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={submitting} className="text-xs gap-1.5">
                  {submitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Record QA Assessment</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 3: MECHANICAL DISMANTLING & COMPONENT SEPARATION                  */}
      {/* ====================================================================== */}
      {isDismantlingOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-teal-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Mechanical Dismantling & Component Separation</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{selectedItem.wasteCode} • {selectedItem.model}</p>
                </div>
              </div>
              <button onClick={() => setIsDismantlingOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitDismantling} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1.5">
                  Select Disassembled & Separated Fractions <span className="text-teal-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PREDEFINED_COMPONENTS.map((comp) => (
                    <label
                      key={comp}
                      className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                        selectedComponents.includes(comp)
                          ? 'border-teal-500/60 bg-teal-50 text-teal-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedComponents.includes(comp)}
                        onChange={() => toggleComponent(comp)}
                        className="rounded border-slate-300 bg-white text-teal-600 focus:ring-0"
                      />
                      <span className="text-[11px]">{comp}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Add Custom Component */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customComponent}
                  onChange={(e) => setCustomComponent(e.target.value)}
                  placeholder="Other separated component..."
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-900 focus:outline-none focus:border-teal-500"
                />
                <Button type="button" variant="outline" onClick={handleAddCustomComponent} className="h-8 text-xs border-slate-300 text-slate-700">
                  + Add Fraction
                </Button>
              </div>

              {/* Mandatory Hazardous Material Safety Isolation Checkbox */}
              <div className="rounded-xl border border-red-300 bg-red-50/60 p-3.5 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    required
                    checked={hazardConfirmation}
                    onChange={(e) => setHazardConfirmation(e.target.checked)}
                    className="mt-0.5 rounded border-red-500 bg-white text-red-600 focus:ring-0"
                  />
                  <div className="space-y-0.5">
                    <span className="font-semibold text-red-700 flex items-center gap-1.5">
                      <Flame className="h-4 w-4 text-red-600" />
                      Mandatory CPCB Hazardous Materials Protocol Signoff
                    </span>
                    <p className="text-[11px] text-slate-600">
                      I certify under CPCB E-Waste (Management) Rules that all hazardous components—including Lithium-Ion/Polymer battery cells, mercury backlights, and lead-soldered logic circuits—have been isolated into designated fireproof/vermiculite storage bays prior to shredding or chemical extraction.
                    </p>
                  </div>
                </label>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Dismantling Line Notes / Safety Reference
                </label>
                <textarea
                  rows={2}
                  value={dismantlingNotes}
                  onChange={(e) => setDismantlingNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-teal-500"
                  placeholder="e.g. Battery isolated under nitrogen glovebox. Mechanical separation performed on Line 2."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsDismantlingOpen(false)} className="text-xs border-slate-300 text-slate-700">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={submitting} className="text-xs gap-1.5 bg-gradient-to-r from-teal-500 to-emerald-600">
                  {submitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Signoff Dismantling</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 4: MATERIAL RECOVERY YIELDS FORM                                 */}
      {/* ====================================================================== */}
      {isRecoveryOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-indigo-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Quantify Recovered Material Fractions</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{selectedItem.wasteCode} • {selectedItem.model}</p>
                </div>
              </div>
              <button onClick={() => setIsRecoveryOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitRecovery} className="space-y-4 text-xs">
              <p className="text-slate-600">
                Log the refined physical and hydrometallurgical yields extracted from this dismantled device.
              </p>

              <div className="space-y-2">
                {materialYields.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <div className="flex-1">
                      <select
                        value={row.materialType}
                        onChange={(e) => handleUpdateMaterialRow(idx, 'materialType', e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-indigo-500"
                      >
                        {MATERIAL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-32 relative">
                      <input
                        type="number"
                        min="1"
                        max="50000"
                        placeholder="Weight (g)"
                        value={row.quantityGrams}
                        onChange={(e) => handleUpdateMaterialRow(idx, 'quantityGrams', e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-900 pr-7 font-mono focus:outline-none focus:border-indigo-500"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-[11px]">g</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveMaterialRow(idx)}
                      disabled={materialYields.length <= 1}
                      className="p-1.5 text-slate-400 hover:text-red-500 disabled:opacity-30"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <Button type="button" variant="outline" size="sm" onClick={handleAddMaterialRow} className="text-xs border-slate-300 text-slate-700">
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Fraction
                </Button>
                <div className="text-right">
                  <span className="text-slate-500 block text-[11px]">Total Yield Quantified:</span>
                  <span className="font-mono font-bold text-indigo-600 text-sm">{totalYieldGrams} grams</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsRecoveryOpen(false)} className="text-xs border-slate-300 text-slate-700">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={submitting} className="text-xs gap-1.5 bg-gradient-to-r from-indigo-500 to-purple-600">
                  {submitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Record Material Yields</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 5: RECYCLING COMPLETION & OFFICIAL CERTIFICATE MINTING            */}
      {/* ====================================================================== */}
      {isCompletionOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#087F8C]" />
                <h3 className="text-base font-bold text-slate-900">Issue Official Circular Recycling Certificate</h3>
              </div>
              <button onClick={() => setIsCompletionOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitCompletion} className="space-y-4 text-xs">
              <div className="rounded-lg bg-[#E4F1F2] border border-[#9ED0D5] p-3 space-y-1.5 text-[#164E57]">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#087F8C]" />
                  Final Stage 9: Closed-Loop Lifecycle Completion
                </p>
                <p className="text-[11px] text-[#087F8C]">
                  Minting this certificate transitions the e-waste item to its terminal <code>recycled</code> status, generates an official CPCB certificate number (<code>CERT-YYYY-REC-XXXXX</code>), and seals the audit trail with a SHA-256 cryptographic digest.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Total Certified Processed Weight (grams) <span className="text-[#087F8C]">*</span>
                </label>
                <input
                  type="number"
                  required
                  value={completionWeightGrams}
                  onChange={(e) => setCompletionWeightGrams(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-[#087F8C]"
                  placeholder="e.g. 1220"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  Auditor / Certification Remarks
                </label>
                <textarea
                  rows={2}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-[#087F8C]"
                  placeholder="Fractions routed to authorized secondary smelting facilities. Zero landfill diversion verified."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setIsCompletionOpen(false)} className="text-xs border-slate-300 text-slate-700">
                  Cancel
                </Button>
                <Button type="submit" variant="gradient" disabled={submitting} className="text-xs gap-1.5 bg-gradient-to-r from-[#087F8C] to-teal-600">
                  {submitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Mint & Issue Certificate</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 6: OFFICIAL CERTIFICATE VIEWER & PRINT                           */}
      {/* ====================================================================== */}
      {/* ====================================================================== */}
      {/* MODAL 6: OFFICIAL CERTIFICATE VIEWER                                   */}
      {/* ====================================================================== */}
      {isCertViewerOpen && certificateData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl border-2 border-[#087F8C]/40 bg-white p-6 sm:p-8 shadow-2xl space-y-6 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
                  <Award className="h-7 w-7" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-wide">
                    Certificate of Circular Recycling
                  </h3>
                  <p className="text-xs text-[#087F8C] font-mono">
                    {certificateData.certificate_number}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.print()}
                  className="text-xs gap-1 border-slate-300 hover:bg-slate-100:bg-[#F8FAFC] text-slate-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Print</span>
                </Button>
                <button onClick={() => setIsCertViewerOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Certificate Body */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4 text-xs">
              <div className="text-center pb-3 border-b border-slate-200 space-y-1">
                <p className="text-slate-500 uppercase tracking-widest text-[10px] font-semibold">Official Environmental Compliance Record</p>
                <h4 className="text-sm font-semibold text-slate-800">
                  Issued under Central Pollution Control Board (CPCB) E-Waste Management Rules
                </h4>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Waste Tracking ID</span>
                  <span className="font-mono font-bold text-amber-600 text-sm">{certificateData.waste_code}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Completion Date</span>
                  <span className="text-slate-900 font-semibold">
                    {certificateData.completion_date ? new Date(certificateData.completion_date).toLocaleDateString() : 'Recorded'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Device Category</span>
                  <span className="text-slate-900 font-semibold capitalize">{certificateData.device_type} • {certificateData.brand} {certificateData.model}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Total Certified Mass</span>
                  <span className="font-mono text-[#087F8C] font-bold text-sm">
                    {certificateData.total_processed_weight_grams} grams
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Authorized Recycler Facility</span>
                  <span className="text-slate-900 font-medium">{certificateData.recycler_name}</span>
                  <span className="text-slate-500 block text-[11px] font-mono">
                    License / CPCB Reference: {certificateData.registration_or_license_reference || 'CPCB/E-WASTE/AUTH/2021'}
                  </span>
                </div>
              </div>

              {/* Recovered Materials Table */}
              {certificateData.recoveredMaterials && certificateData.recoveredMaterials.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 block">
                    Recovered Secondary Raw Materials
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {certificateData.recoveredMaterials.map((mat, i) => (
                      <div key={i} className="bg-white border border-slate-200 p-2 rounded flex justify-between items-center shadow-xs">
                        <span className="capitalize text-slate-600 text-[11px]">{mat.material_type}</span>
                        <span className="font-mono font-bold text-[#087F8C]">{mat.quantity_grams}g</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cryptographic Ledger Anchor */}
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Cryptographic Verification Hash</span>
                  <Badge variant="cyan" className="text-[10px] font-mono">
                    Blockchain: Anchored (Ledger Verified)
                  </Badge>
                </div>
                <div className="rounded bg-white p-2 border border-slate-200 font-mono text-[11px] text-cyan-700 break-all select-all">
                  {certificateData.verification_hash}
                </div>
              </div>
            </div>

            <div className="text-center text-[11px] text-slate-500">
              This document serves as proof of 100% legal e-waste recycling and landfill diversion.
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <Button onClick={() => setIsCertViewerOpen(false)} variant="outline" size="sm">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 7: COMPREHENSIVE ITEM DOSSIER & AUDIT TIMELINE                   */}
      {/* ====================================================================== */}
      {isDetailOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Box className="h-5 w-5 text-amber-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">E-Waste Item Dossier</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{selectedItem.wasteCode}</p>
                </div>
              </div>
              <button onClick={() => setIsDetailOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-8 text-center text-slate-500">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-amber-600" />
                <p className="text-xs font-medium">Fetching complete custody history & test logs...</p>
              </div>
            ) : itemDetailData ? (
              <div className="space-y-4 text-xs">
                {/* Basic Item Info */}
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Device</span>
                    <p className="font-semibold text-slate-900">{itemDetailData.item.brand} {itemDetailData.item.model}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Category</span>
                    <p className="font-semibold text-slate-900 capitalize">{itemDetailData.item.deviceType}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Current Status</span>
                    <Badge variant="amber">{itemDetailData.item.currentStatus}</Badge>
                  </div>
                </div>

                {/* QA Inspections History */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Microscope className="h-3.5 w-3.5 text-amber-600" />
                    <span>QA Inspections ({itemDetailData.inspections?.length || 0})</span>
                  </h4>
                  {itemDetailData.inspections && itemDetailData.inspections.length > 0 ? (
                    <div className="space-y-2">
                      {itemDetailData.inspections.map((insp) => (
                        <div key={insp.id} className="rounded-lg bg-slate-50 p-3 border border-slate-200 space-y-1">
                          <div className="flex justify-between items-center">
                            <Badge variant={insp.inspection_result === 'accepted' ? 'emerald' : 'amber'}>
                              {insp.inspection_result.toUpperCase()}
                            </Badge>
                            <span className="text-slate-500 font-mono text-[11px]">
                              {new Date(insp.inspected_at || insp.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-800">{insp.device_condition}</p>
                          {insp.reusable_components && Array.isArray(insp.reusable_components) && insp.reusable_components.length > 0 && (
                            <p className="text-[11px] text-amber-600 font-mono font-medium">
                              Reusable Salvage: {insp.reusable_components.join(', ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500 italic">No formal inspection records logged yet.</p>
                  )}
                </div>

                {/* Dismantling Record */}
                {itemDetailData.dismantling && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Wrench className="h-3.5 w-3.5 text-teal-600" />
                      <span>Mechanical Dismantling</span>
                    </h4>
                    <div className="rounded-lg bg-slate-50 p-3 border border-slate-200 space-y-1.5">
                      <div className="flex justify-between text-slate-500">
                        <span>Technician: {itemDetailData.dismantling.dismantled_by_name || 'Authorized Tech'}</span>
                        <span className="font-mono text-[11px]">
                          {new Date(itemDetailData.dismantling.dismantled_at || itemDetailData.dismantling.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700">
                        <strong className="text-teal-600 font-semibold">Separated Fractions:</strong>{' '}
                        {Array.isArray(itemDetailData.dismantling.components_separated)
                          ? itemDetailData.dismantling.components_separated.join(', ')
                          : String(itemDetailData.dismantling.components_separated)}
                      </p>
                      {itemDetailData.dismantling.notes && (
                        <p className="text-slate-600 italic">{itemDetailData.dismantling.notes}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Material Recoveries */}
                {itemDetailData.recoveredMaterials && itemDetailData.recoveredMaterials.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Recovered Materials</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {itemDetailData.recoveredMaterials.map((rec) => (
                        <div key={rec.id} className="bg-slate-50 p-2 rounded border border-slate-200 flex justify-between shadow-xs">
                          <span className="capitalize text-slate-600">{rec.material_type}</span>
                          <span className="font-mono font-bold text-indigo-600">{rec.quantity_grams}g</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Audit Journey Trail */}
                {itemDetailData.timeline && itemDetailData.timeline.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-cyan-600" />
                      <span>Audit Trail Events</span>
                    </h4>
                    <div className="space-y-1.5">
                      {itemDetailData.timeline.map((event) => (
                        <div key={event.id} className="rounded bg-slate-50 p-2 border border-slate-200 flex justify-between items-start gap-2">
                          <div>
                            <span className="font-semibold text-slate-800">{event.event_type}</span>
                            <p className="text-[11px] text-slate-600">{event.event_description}</p>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">
                            {new Date(event.occurred_at).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* MODAL 8: RECYCLER DISPUTE INQUIRY RESPONSE */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#172033]">
                  Official Recycler Response: {selectedComplaint.complaint_number}
                </h3>
                <p className="text-xs text-[#64748B]">Target Asset: {selectedComplaint.waste_code}</p>
              </div>
              <button onClick={() => setSelectedComplaint(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-2.5 rounded bg-[#F8FAFC] border border-slate-200">
                <span className="font-semibold text-[#64748B]">Customer Statement:</span>
                <p className="text-[#172033] mt-0.5">{selectedComplaint.statement}</p>
              </div>

              {selectedComplaint.evidence_request_note && (
                <div className="p-2.5 rounded bg-purple-50 border border-purple-200">
                  <span className="font-semibold text-purple-900">Auditor Evidence Demand:</span>
                  <p className="text-purple-800 mt-0.5">{selectedComplaint.evidence_request_note}</p>
                </div>
              )}

              <div>
                <label className="font-semibold text-[#172033] block mb-1">
                  Facility Operational Explanation &amp; Verification Evidence:
                </label>
                <textarea
                  rows={4}
                  placeholder="Detail intake verification results, scale calibration certificates, component triage notes, or cause of processing delay..."
                  value={recyclerResponseText}
                  onChange={(e) => setRecyclerResponseText(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-white text-[#172033] focus:border-[#087F8C]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button onClick={() => setSelectedComplaint(null)} variant="outline" size="sm">
                Cancel
              </Button>
              <Button
                onClick={() => handleSubmitResponse(selectedComplaint.id)}
                disabled={submittingResponse || !recyclerResponseText.trim()}
                variant="default"
                size="sm"
                className="font-semibold"
              >
                {submittingResponse ? 'Submitting Response...' : 'Submit Official Response'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default RecyclerDashboard;
