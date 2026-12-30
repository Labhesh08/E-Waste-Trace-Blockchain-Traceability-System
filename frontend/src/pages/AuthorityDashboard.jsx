import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { DashboardLayout } from '../components/DashboardLayout';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Clock,
  Eye,
  Lock,
  Unlock,
  Radio,
  ExternalLink,
  ChevronRight,
  Database,
  Building,
  UserCheck,
  RefreshCw,
  XCircle,
  FileWarning
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5088/api';

export function AuthorityDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(urlTab || 'complaints'); // 'complaints' | 'cases' | 'alerts' | 'audit'

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
      if (tabFromUrl === 'complaints') {
        fetchComplaints();
      }
    }
  }, [searchParams]);
  const [stats, setStats] = useState({
    newAlerts: 0,
    underReviewAlerts: 0,
    escalatedAlerts: 0,
    criticalUnresolved: 0,
    duplicateImeiConflicts: 0,
    integrityFailures: 0,
    openCases: 0,
    activeInvestigations: 0,
  });

  const [alerts, setAlerts] = useState([]);
  const [cases, setCases] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [observations, setObservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Complaints State
  const [complaints, setComplaints] = useState([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [evidenceRequestNote, setEvidenceRequestNote] = useState('');
  const [resolutionStatus, setResolutionStatus] = useState('resolved_upheld');
  const [resolutionFindings, setResolutionFindings] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [penaltyAmount, setPenaltyAmount] = useState('');
  const [isResolving, setIsResolving] = useState(false);
  const [isRequestingEvidence, setIsRequestingEvidence] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [ruleFilter, setRuleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected Alert for Details Modal
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [triageStatus, setTriageStatus] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isUpdatingAlert, setIsUpdatingAlert] = useState(false);

  // Unmasking State
  const [unmaskTarget, setUnmaskTarget] = useState(null); // { itemId, wasteCode, identifierType }
  const [unmaskJustification, setUnmaskJustification] = useState('');
  const [unmaskResult, setUnmaskResult] = useState(null);
  const [unmaskLoading, setUnmaskLoading] = useState(false);
  const [unmaskError, setUnmaskError] = useState(null);

  // New Case Modal State
  const [isNewCaseOpen, setIsNewCaseOpen] = useState(false);
  const [caseForm, setCaseForm] = useState({
    title: '',
    summary: '',
    severity: 'medium',
    primaryEwasteItemId: '',
    notes: '',
  });

  const fetchStats = async () => {
    try {
      const res = await axios.get(`${API_BASE}/authority/dashboard-stats`, { withCredentials: true });
      if (res.data?.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      console.warn('Failed to fetch authority stats:', err.message);
    }
  };

  const fetchAlerts = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (severityFilter !== 'all') params.append('severity', severityFilter);
      if (ruleFilter !== 'all') params.append('rule', ruleFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const res = await axios.get(`${API_BASE}/authority/alerts?${params.toString()}`, { withCredentials: true });
      setAlerts(res.data?.alerts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load suspicious alerts.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCases = async () => {
    try {
      const res = await axios.get(`${API_BASE}/authority/cases`, { withCredentials: true });
      setCases(res.data?.cases || []);
    } catch (err) {
      console.warn('Failed to load investigation cases:', err.message);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const res = await axios.get(`${API_BASE}/authority/audit-logs`, { withCredentials: true });
      setAuditLogs(res.data?.auditLogs || []);
    } catch (err) {
      console.warn('Failed to load audit logs:', err.message);
    }
  };

  const fetchObservations = async () => {
    try {
      const res = await axios.get(`${API_BASE}/authority/observations`, { withCredentials: true });
      setObservations(res.data?.observations || []);
    } catch (err) {
      console.warn('Failed to load observations:', err.message);
    }
  };

  const fetchComplaints = async () => {
    try {
      setComplaintsLoading(true);
      const res = await axios.get(`${API_BASE}/complaints`, { withCredentials: true });
      if (res.data?.success) {
        setComplaints(res.data.complaints || []);
      }
    } catch (err) {
      console.warn('Failed to load complaints:', err.message);
    } finally {
      setComplaintsLoading(false);
    }
  };

  const handleRequestEvidence = async (complaintId) => {
    if (!evidenceRequestNote.trim()) return;
    setIsRequestingEvidence(true);
    try {
      const res = await axios.post(`${API_BASE}/complaints/${complaintId}/request-evidence`, {
        requestedEvidenceNote: evidenceRequestNote.trim()
      }, { withCredentials: true });
      if (res.data?.success) {
        setEvidenceRequestNote('');
        await fetchComplaints();
        const detailRes = await axios.get(`${API_BASE}/complaints/${complaintId}`, { withCredentials: true });
        if (detailRes.data?.success) setSelectedComplaint(detailRes.data.complaint);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to request evidence');
    } finally {
      setIsRequestingEvidence(false);
    }
  };

  const handleResolveComplaint = async (complaintId) => {
    if (!resolutionFindings.trim()) return;
    setIsResolving(true);
    try {
      const res = await axios.post(`${API_BASE}/complaints/${complaintId}/resolve`, {
        status: resolutionStatus,
        findingsSummary: resolutionFindings.trim(),
        correctiveActions: correctiveActions.trim() || undefined,
        penaltyAmountInr: penaltyAmount ? Number(penaltyAmount) : undefined
      }, { withCredentials: true });
      if (res.data?.success) {
        setResolutionFindings('');
        setCorrectiveActions('');
        setPenaltyAmount('');
        await fetchComplaints();
        setSelectedComplaint(null);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record resolution findings');
    } finally {
      setIsResolving(false);
    }
  };

  useEffect(() => {
    fetchStats();
    fetchAlerts();
    fetchCases();
    fetchAuditLogs();
    fetchObservations();
    fetchComplaints();
  }, [statusFilter, severityFilter, ruleFilter]);

  const handleUpdateAlertStatus = async (e) => {
    e.preventDefault();
    if (!selectedAlert || !triageStatus) return;

    try {
      setIsUpdatingAlert(true);
      const res = await axios.patch(
        `${API_BASE}/authority/alerts/${selectedAlert.id}`,
        {
          status: triageStatus,
          resolutionNotes: resolutionNotes.trim(),
        },
        { withCredentials: true }
      );

      if (res.data?.alert) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === selectedAlert.id ? { ...a, ...res.data.alert } : a))
        );
        setSelectedAlert(null);
        fetchStats();
        fetchAuditLogs();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update alert triage status.');
    } finally {
      setIsUpdatingAlert(false);
    }
  };

  const handleCreateCase = async (e) => {
    e.preventDefault();
    if (!caseForm.title.trim()) return;

    try {
      const res = await axios.post(`${API_BASE}/authority/cases`, caseForm, { withCredentials: true });
      if (res.data?.case) {
        setCases((prev) => [res.data.case, ...prev]);
        setIsNewCaseOpen(false);
        setCaseForm({ title: '', summary: '', severity: 'medium', primaryEwasteItemId: '', notes: '' });
        fetchStats();
        fetchAuditLogs();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create investigation case.');
    }
  };

  const handleExecuteUnmask = async (e) => {
    e.preventDefault();
    if (!unmaskTarget || unmaskJustification.trim().length < 10) return;

    try {
      setUnmaskLoading(true);
      setUnmaskError(null);
      const res = await axios.post(
        `${API_BASE}/authority/unmask-identifier`,
        {
          itemId: unmaskTarget.itemId,
          identifierType: unmaskTarget.identifierType || 'imei',
          justificationReason: unmaskJustification.trim(),
        },
        { withCredentials: true }
      );

      setUnmaskResult(res.data);
      fetchAuditLogs();
    } catch (err) {
      setUnmaskError(err.response?.data?.message || 'Access denied or unmask authorization failed.');
    } finally {
      setUnmaskLoading(false);
    }
  };

  const getSeverityBadge = (sev) => {
    switch (sev) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800 border border-red-200">
            <AlertTriangle className="w-3 h-3 text-red-600" />
            CRITICAL
          </span>
        );
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            HIGH
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            MEDIUM
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
            LOW
          </span>
        );
    }
  };

  const getStatusBadge = (st) => {
    switch (st) {
      case 'new':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-50 text-red-700 border border-red-200">
            New Alert
          </span>
        );
      case 'under_review':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            Under Review
          </span>
        );
      case 'escalated':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
            Escalated
          </span>
        );
      case 'resolved':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
            Resolved
          </span>
        );
      case 'false_positive':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
            False Positive
          </span>
        );
      default:
        return <span className="text-xs text-slate-500">{st}</span>;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-xs font-semibold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-200 rounded">
                Independent Auditor Desk
              </span>
              <span className="text-xs text-slate-500">
                Non-Governmental Third-Party Regulatory Oversight
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
              E-Waste Grievance Investigations &amp; Provenance Audit
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Review customer complaints, inspect authorized custody milestones, and verify cryptographic smart contract event proofs.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsNewCaseOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#087F8C] hover:bg-[#164E57] text-white transition-colors shadow-xs"
            >
              <FileWarning className="w-3.5 h-3.5" />
              Open Investigation Case
            </button>
            <button
              onClick={() => {
                fetchStats();
                fetchAlerts();
                fetchComplaints();
              }}
              className="p-2 text-slate-600 hover:text-slate-900 rounded border border-slate-200"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Operational KPI Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Consumer Complaints
              </span>
              <ShieldAlert className="w-4 h-4 text-[#087F8C]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {complaints.length}
              </span>
              <span className="text-xs text-[#087F8C] font-medium">docketed grievances</span>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Investigation Cases
              </span>
              <FileText className="w-4 h-4 text-slate-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {cases.length}
              </span>
              <span className="text-xs text-slate-500 font-medium">formal dockets</span>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Integrity Alerts
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {alerts.length}
              </span>
              <span className="text-xs text-amber-600 font-medium">custody flags</span>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Blockchain Tamper Checks
              </span>
              <ShieldCheck className="w-4 h-4 text-[#087F8C]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {stats.integrityFailures || 0}
              </span>
              <span className="text-xs text-[#087F8C] font-medium">0 hash mismatches</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 gap-6 text-sm font-medium">
          <button
            onClick={() => { setActiveTab('complaints'); fetchComplaints(); }}
            className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'complaints'
                ? 'border-[#087F8C] text-[#087F8C] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-[#087F8C]" />
            <span>Consumer Complaints ({complaints.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('cases')}
            className={`pb-3 border-b-2 transition-colors ${
              activeTab === 'cases'
                ? 'border-[#087F8C] text-[#087F8C] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Investigation Cases ({cases.length})
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`pb-3 border-b-2 transition-colors ${
              activeTab === 'alerts'
                ? 'border-[#087F8C] text-[#087F8C] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Custody &amp; IMEI Integrity Alerts ({alerts.length})
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`pb-3 border-b-2 transition-colors ${
              activeTab === 'audit'
                ? 'border-[#087F8C] text-[#087F8C] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Investigator Audit Trail ({auditLogs.length})
          </button>
        </div>

        {/* Tab 1: Suspicious Activity Alerts */}
        {activeTab === 'alerts' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search Alert ID, EW Code, or Title..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 w-64"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="under_review">Under Review</option>
                  <option value="escalated">Escalated</option>
                  <option value="resolved">Resolved</option>
                  <option value="false_positive">False Positive</option>
                </select>

                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <select
                  value={ruleFilter}
                  onChange={(e) => setRuleFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <option value="all">All Rules</option>
                  <option value="DUP_IMEI_ACTIVE">Duplicate IMEI Active</option>
                  <option value="POST_DISPOSAL_OBSERVATION">Post-Disposal Telemetry</option>
                  <option value="CUSTODY_GAP_SEQUENCE">Custody Handoff Anomaly</option>
                  <option value="HASH_INTEGRITY_MISMATCH">Blockchain Hash Mismatch</option>
                </select>
              </div>

              <span className="text-xs text-slate-500">
                Showing {alerts.length} actionable alerts
              </span>
            </div>

            {/* Alerts Table */}
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                    <th className="py-2.5 px-3">Alert Code</th>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Detection Rule</th>
                    <th className="py-2.5 px-3">Device Waste Code</th>
                    <th className="py-2.5 px-3">Reason & Trigger</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No suspicious alerts found matching current filter parameters.
                      </td>
                    </tr>
                  ) : (
                    alerts.map((alert) => (
                      <tr
                        key={alert.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                          {alert.alert_code}
                        </td>
                        <td className="py-2.5 px-3">{getSeverityBadge(alert.severity)}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                          {alert.rule_code}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-slate-900 font-medium">
                            {alert.waste_code || 'N/A'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs truncate text-slate-700" title={alert.title}>
                          <span className="font-medium text-slate-900">{alert.title}: </span>
                          {alert.description}
                        </td>
                        <td className="py-2.5 px-3">{getStatusBadge(alert.status)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => {
                              setSelectedAlert(alert);
                              setTriageStatus(alert.status);
                              setResolutionNotes(alert.resolution_notes || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-slate-100 hover:bg-slate-200:bg-zinc-700 text-slate-800 transition-colors"
                          >
                            <Eye className="w-3 h-3" />
                            Investigate
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Investigation Cases */}
        {activeTab === 'cases' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cases.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-lg bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {c.case_number}
                    </span>
                    <div className="flex items-center gap-2">
                      {getSeverityBadge(c.severity)}
                      <span className="text-xs uppercase tracking-wider px-2 py-0.5 rounded font-medium bg-slate-100 text-slate-700">
                        {c.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">
                      {c.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {c.summary || c.notes}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>Lead: {c.lead_investigator_name || 'Compliance Authority'}</span>
                    <button
                      onClick={() => {
                        setUnmaskTarget({
                          itemId: c.primary_ewaste_item_id || 'd2222222-2222-2222-2222-222222222222',
                          wasteCode: c.waste_code || 'Unlinked device',
                          identifierType: 'imei',
                        });
                        setUnmaskJustification('');
                        setUnmaskResult(null);
                      }}
                      className="inline-flex items-center gap-1 text-slate-900 font-medium hover:underline"
                    >
                      <Lock className="w-3 h-3 text-amber-500" />
                      Unmask Device IMEI
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Investigator Audit Trail */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-100 rounded border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#087F8C]" />
              <span>
                Immutable audit trail: Every query, identifier unmasking, case note, and triage resolution action is recorded permanently for compliance review.
              </span>
            </div>

            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Target Resource</th>
                    <th className="py-2.5 px-3">Investigator Justification</th>
                    <th className="py-2.5 px-3">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No investigator audit actions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-3 text-slate-600">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {log.resource_type} ({log.resource_id.slice(0, 8)}...)
                        </td>
                        <td className="py-2.5 px-3 font-sans text-xs text-slate-800 max-w-sm truncate">
                          {log.justification_reason || 'Administrative triage'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{log.ip_address}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 5: Consumer Complaints & Forensic Audit */}
        {activeTab === 'complaints' && (
          <div className="space-y-4">
            <div className="p-3 bg-[#E4F1F2] rounded-lg border border-[#9ED0D5] text-xs text-[#164E57] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#087F8C] shrink-0" />
                <span>
                  <strong>Consumer Dispute Dossiers:</strong> Independent oversight of customer-reported anomalies, counterfeit specifications, unauthorized disassembly, and chain-of-custody violations.
                </span>
              </div>
              <button
                type="button"
                onClick={fetchComplaints}
                className="text-xs font-semibold text-[#087F8C] hover:underline shrink-0"
              >
                Refresh Dossiers
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-semibold">
                    <th className="py-3 px-4">Complaint ID</th>
                    <th className="py-3 px-4">Target Asset</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Customer Statement</th>
                    <th className="py-3 px-4">Recycler Response</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {complaintsLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#64748B]">
                        Loading complaint dossiers...
                      </td>
                    </tr>
                  ) : complaints.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#64748B]">
                        No consumer complaints logged yet.
                      </td>
                    </tr>
                  ) : (
                    complaints.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#172033]">
                          {c.complaint_code || c.complaint_number || c.id?.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#087F8C]">
                          {c.waste_code || 'EW-DEVICE'}
                        </td>
                        <td className="py-3 px-4 capitalize text-[#172033] font-medium">
                          {c.category?.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                            c.status === 'resolved_upheld' ? 'bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5]' :
                            c.status === 'resolved_dismissed' ? 'bg-slate-100 text-slate-700 border border-slate-200' :
                            c.status === 'evidence_requested' ? 'bg-purple-50 text-purple-800 border border-purple-200' :
                            'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}>
                            {c.status?.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#64748B] max-w-xs truncate" title={c.title || c.description || c.statement}>
                          <span className="font-semibold text-slate-800">{c.title ? `${c.title}: ` : ''}</span>
                          <span>{c.description || c.statement}</span>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {c.recycler_response ? (
                            <span className="text-[#087F8C] font-medium">Responded</span>
                          ) : (
                            <span className="text-amber-700 font-medium italic">Pending Response</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedComplaint(c)}
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            Inspect Dossier
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal: Consumer Complaint Investigation & Resolution */}
        {selectedComplaint && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#172033] text-base">
                      {selectedComplaint.complaint_code || selectedComplaint.complaint_number || selectedComplaint.id}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                      {selectedComplaint.status?.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Target Asset: <strong className="font-mono text-[#087F8C]">{selectedComplaint.waste_code}</strong>
                  </p>
                </div>
                <button
                  onClick={() => setSelectedComplaint(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              {/* Customer Statement */}
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1 text-xs">
                <span className="font-semibold text-[#172033] uppercase text-[10px] tracking-wider block">Customer Allegation</span>
                {selectedComplaint.title && (
                  <h4 className="font-semibold text-slate-900">{selectedComplaint.title}</h4>
                )}
                <p className="text-slate-800">{selectedComplaint.description || selectedComplaint.statement}</p>
              </div>

              {/* Recycler Response */}
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1 text-xs">
                <span className="font-semibold text-[#172033] uppercase text-[10px] tracking-wider block">Recycler Facility Response</span>
                {selectedComplaint.recycler_response ? (
                  <p className="text-slate-800">{selectedComplaint.recycler_response}</p>
                ) : (
                  <p className="text-amber-700 italic">No facility explanation received yet.</p>
                )}
              </div>

              {/* Evidence Request Section */}
              <div className="p-3 rounded-lg border border-purple-200 bg-purple-50/50 space-y-2 text-xs">
                <span className="font-semibold text-purple-900 uppercase text-[10px] tracking-wider block">Request Operational Evidence</span>
                <input
                  type="text"
                  placeholder="Specify required documentation (e.g. intake CCTV, scale calibration certificate)..."
                  value={evidenceRequestNote}
                  onChange={(e) => setEvidenceRequestNote(e.target.value)}
                  className="w-full text-xs p-2 rounded border border-purple-300 bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleRequestEvidence(selectedComplaint.id)}
                  disabled={isRequestingEvidence || !evidenceRequestNote.trim()}
                  className="px-3 py-1.5 text-xs font-semibold rounded bg-purple-700 text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  {isRequestingEvidence ? 'Submitting Request...' : 'Issue Formal Evidence Request'}
                </button>
              </div>

              {/* Final Resolution Section */}
              <div className="p-3 rounded-lg border border-[#9ED0D5] bg-[#E4F1F2]/50 space-y-2 text-xs">
                <span className="font-semibold text-[#087F8C] uppercase text-[10px] tracking-wider block">Statutory Audit Resolution</span>
                <div className="flex gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="resStatus"
                      checked={resolutionStatus === 'resolved_upheld'}
                      onChange={() => setResolutionStatus('resolved_upheld')}
                    />
                    <span>Upheld (Violation Confirmed)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="resStatus"
                      checked={resolutionStatus === 'resolved_dismissed'}
                      onChange={() => setResolutionStatus('resolved_dismissed')}
                    />
                    <span>Dismissed (No Violation)</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  placeholder="Official finding summary..."
                  value={resolutionFindings}
                  onChange={(e) => setResolutionFindings(e.target.value)}
                  className="w-full text-xs p-2 rounded border border-[#087F8C]/40 bg-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Corrective actions mandated..."
                    value={correctiveActions}
                    onChange={(e) => setCorrectiveActions(e.target.value)}
                    className="text-xs p-2 rounded border border-slate-300 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Penalty Amount (INR)..."
                    value={penaltyAmount}
                    onChange={(e) => setPenaltyAmount(e.target.value)}
                    className="text-xs p-2 rounded border border-slate-300 bg-white"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedComplaint(null)}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveComplaint(selectedComplaint.id)}
                    disabled={isResolving || !resolutionFindings.trim()}
                    className="px-4 py-1.5 text-xs font-semibold rounded bg-[#087F8C] text-white hover:bg-[#164E57] disabled:opacity-50"
                  >
                    {isResolving ? 'Recording...' : 'Record Formal Resolution'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Forensic Alert Inspection & Triage */}
        {selectedAlert && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900 text-base">
                    {selectedAlert.alert_code}
                  </span>
                  {getSeverityBadge(selectedAlert.severity)}
                </div>
                <button
                  onClick={() => setSelectedAlert(null)}
                  className="text-slate-400 hover:text-slate-600:text-[#172033]"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <h4 className="font-semibold text-slate-900 text-sm">
                    {selectedAlert.title}
                  </h4>
                  <p className="text-slate-600 mt-1">
                    {selectedAlert.description}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1 font-mono text-[11px]">
                  <div>Rule Code: <span className="text-slate-900">{selectedAlert.rule_code}</span></div>
                  <div>Source System: <span className="text-slate-900">{selectedAlert.source_system}</span></div>
                  <div>Device Manifest: <span className="text-slate-900">{selectedAlert.waste_code}</span></div>
                  <div>Evidence Quality: <span className="text-slate-900">{selectedAlert.evidence_quality}</span></div>
                </div>

                {selectedAlert.evidence_data && (
                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Evidence Telemetry Record
                    </label>
                    <pre className="p-3 bg-slate-950 text-[#9EDDE3] rounded text-[11px] overflow-x-auto">
                      {JSON.stringify(selectedAlert.evidence_data, null, 2)}
                    </pre>
                  </div>
                )}

                {/* Triage Form */}
                <form onSubmit={handleUpdateAlertStatus} className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-900 block mb-1">
                        Triage Decision
                      </label>
                      <select
                        value={triageStatus}
                        onChange={(e) => setTriageStatus(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900"
                      >
                        <option value="new">New</option>
                        <option value="under_review">Under Review</option>
                        <option value="escalated">Escalate to Law Enforcement / Compliance</option>
                        <option value="resolved">Mark Resolved</option>
                        <option value="false_positive">Dismiss as False Positive</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-900 block mb-1">
                        Sensitive Device Unmasking
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setUnmaskTarget({
                            itemId: selectedAlert.ewaste_item_id || 'd2222222-2222-2222-2222-222222222222',
                            wasteCode: selectedAlert.waste_code || 'Unlinked device',
                            identifierType: 'imei',
                          });
                          setUnmaskJustification('');
                          setUnmaskResult(null);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded bg-amber-50 hover:bg-amber-100 text-amber-800:bg-amber-950/60 border border-amber-300 font-semibold"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Access Full Unmasked IMEI
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Investigator Resolution Notes (Audit Logged)
                    </label>
                    <textarea
                      rows={3}
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Enter formal justification, verification notes, or physical seal verification..."
                      className="w-full p-2 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAlert(null)}
                      className="px-3 py-1.5 rounded border border-slate-200 text-slate-600 hover:text-slate-900"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingAlert}
                      className="px-4 py-1.5 rounded bg-white hover:bg-[#F8FAFC] text-white:bg-zinc-200 font-semibold transition-colors"
                    >
                      {isUpdatingAlert ? 'Recording Audit...' : 'Save Triage Decision'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Mandatory Justified Identifier Unmasking */}
        {unmaskTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white border border-amber-300 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-500" />
                  <span className="font-bold text-slate-900 text-sm">
                    Privileged Identifier Access Request
                  </span>
                </div>
                <button
                  onClick={() => setUnmaskTarget(null)}
                  className="text-slate-400 hover:text-slate-600:text-[#172033]"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 bg-amber-50 rounded border border-amber-200 text-xs text-amber-800">
                <strong>Regulatory Compliance Warning:</strong> Complete device IMEIs and serial numbers are sensitive identifiers protected under telecommunications privacy standards. Every access to unmasked identifiers is cryptographically signed and permanently logged in the compliance audit trail.
              </div>

              {!unmaskResult ? (
                <form onSubmit={handleExecuteUnmask} className="space-y-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Device Manifest Reference
                    </label>
                    <div className="font-mono text-xs px-2.5 py-1.5 rounded bg-slate-100 text-slate-800">
                      {unmaskTarget.wasteCode} ({unmaskTarget.itemId})
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Investigative Justification Reason (Required, min 10 characters)
                    </label>
                    <textarea
                      rows={3}
                      required
                      minLength={10}
                      value={unmaskJustification}
                      onChange={(e) => setUnmaskJustification(e.target.value)}
                      placeholder="e.g. Formal regulatory inquiry into suspicious post-intake network activity..."
                      className="w-full p-2 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  {unmaskError && (
                    <div className="p-2 text-xs rounded bg-red-50 text-red-700 border border-red-200">
                      {unmaskError}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setUnmaskTarget(null)}
                      className="px-3 py-1.5 rounded border border-slate-200 text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={unmaskLoading || unmaskJustification.trim().length < 10}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      {unmaskLoading ? 'Signing Audit...' : 'Authorize & Reveal'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-slate-950 rounded border border-[#087F8C]/40 space-y-2">
                    <span className="text-[10px] uppercase font-mono text-[#9EDDE3] block tracking-wider">
                      Authoritatively Unmasked {unmaskResult.identifierType?.toUpperCase()}
                    </span>
                    <div className="font-mono text-lg font-bold text-white tracking-widest selection:bg-[#087F8C]">
                      {unmaskResult.unmaskedValue}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[#087F8C] text-xs">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{unmaskResult.auditNote}</span>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => setUnmaskTarget(null)}
                      className="px-4 py-1.5 rounded bg-white hover:bg-[#F8FAFC] text-white:bg-zinc-200 font-semibold"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Open New Investigation Case */}
        {isNewCaseOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <span className="font-bold text-slate-900 text-sm">
                  Open New Investigation Case
                </span>
                <button
                  onClick={() => setIsNewCaseOpen(false)}
                  className="text-slate-400 hover:text-slate-600:text-[#172033]"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateCase} className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-900 block mb-1">
                    Case Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={caseForm.title}
                    onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })}
                    placeholder="e.g. Audit of post-decommission telemetry in transit"
                    className="w-full px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Case Severity
                    </label>
                    <select
                      value={caseForm.severity}
                      onChange={(e) => setCaseForm({ ...caseForm, severity: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900"
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-900 block mb-1">
                      Target Device UUID (Optional)
                    </label>
                    <input
                      type="text"
                      value={caseForm.primaryEwasteItemId}
                      onChange={(e) => setCaseForm({ ...caseForm, primaryEwasteItemId: e.target.value })}
                      placeholder="Item UUID or leave blank"
                      className="w-full px-2.5 py-1.5 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-900 block mb-1">
                    Case Summary / Investigation Mandate
                  </label>
                  <textarea
                    rows={3}
                    value={caseForm.summary}
                    onChange={(e) => setCaseForm({ ...caseForm, summary: e.target.value })}
                    placeholder="Detailed investigation objective, suspect facilities, and scope..."
                    className="w-full p-2 text-xs rounded bg-slate-50 border border-slate-200 text-slate-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewCaseOpen(false)}
                    className="px-3 py-1.5 rounded border border-slate-200 text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded bg-white hover:bg-[#F8FAFC] text-white:bg-zinc-200 font-semibold"
                  >
                    Open Case
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}

export default AuthorityDashboard;
