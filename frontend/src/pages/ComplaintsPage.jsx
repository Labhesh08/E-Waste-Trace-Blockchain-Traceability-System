import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  AlertTriangle, 
  ShieldAlert, 
  PlusCircle, 
  FileText, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Search, 
  ChevronRight,
  Upload,
  Lock,
  RefreshCw,
  ExternalLink,
  HelpCircle
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';

const COMPLAINT_CATEGORIES = [
  { val: 'device_not_collected', label: 'Device Not Collected as Scheduled' },
  { val: 'device_not_received_by_recycler', label: 'Device Not Received at Recycling Facility' },
  { val: 'lifecycle_status_not_updated', label: 'Lifecycle Status Stalled or Not Updated' },
  { val: 'suspicious_custody_transfer', label: 'Suspicious Custody Transfer or Location' },
  { val: 'recycling_completion_not_confirmed', label: 'Recycling Completion Certificate Delayed' },
  { val: 'incorrect_recycling_record', label: 'Inaccurate Dismantling or Material Record' },
  { val: 'suspected_misuse_or_diversion', label: 'Suspected Unauthorized Resale or Informal Dumping' },
  { val: 'blockchain_integrity_mismatch', label: 'Cryptographic Proof or Hash Mismatch' },
  { val: 'other', label: 'Other Operational Grievance' },
];

export function ComplaintsPage() {
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal State
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [category, setCategory] = useState('lifecycle_status_not_updated');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [evidenceName, setEvidenceName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [selectedComplaint, setSelectedComplaint] = useState(null);

  const fetchComplaints = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/complaints');
      if (res.data?.success) {
        setComplaints(res.data.complaints || []);
      }
    } catch (err) {
      console.error('Error fetching complaints:', err);
      setError('Unable to load complaints list.');
    } finally {
      setLoading(false);
    }
  };

  const fetchItems = async () => {
    try {
      const res = await api.get('/ewaste');
      if (res.data?.success) {
        setItems(res.data.items || []);
        if (res.data.items?.length > 0) {
          setSelectedItemId(res.data.items[0].id);
        }
      }
    } catch (err) {
      console.warn('Error fetching items for complaint:', err);
    }
  };

  useEffect(() => {
    fetchComplaints();
    fetchItems();
  }, []);

  const handleCreateComplaint = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setSubmitError('Title and description are required.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        ewasteItemId: selectedItemId || null,
        category,
        title: title.trim(),
        description: description.trim(),
        priority,
        evidence: evidenceName ? [{ fileName: evidenceName, evidenceType: 'document' }] : [],
      };

      const res = await api.post('/complaints', payload);
      if (res.data?.success) {
        setIsNewOpen(false);
        setTitle('');
        setDescription('');
        setEvidenceName('');
        await fetchComplaints();
      } else {
        throw new Error(res.data?.message || 'Submission failed');
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || err.message || 'Failed to submit complaint.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUBMITTED':
        return <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50 font-mono text-[10px]">SUBMITTED</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50 font-mono text-[10px]">UNDER REVIEW</Badge>;
      case 'EVIDENCE_REQUESTED':
      case 'AWAITING_RECYCLER_RESPONSE':
        return <Badge variant="outline" className="border-purple-300 text-purple-700 bg-purple-50 font-mono text-[10px]">AWAITING RESPONSE</Badge>;
      case 'INVESTIGATION_IN_PROGRESS':
        return <Badge variant="outline" className="border-cyan-300 text-cyan-700 bg-cyan-50 font-mono text-[10px]">INVESTIGATING</Badge>;
      case 'RESOLVED':
        return <Badge variant="emerald" className="font-mono text-[10px]">RESOLVED</Badge>;
      case 'ESCALATED':
        return <Badge variant="outline" className="border-rose-300 text-rose-700 bg-rose-50 font-mono text-[10px]">ESCALATED</Badge>;
      case 'CLOSED':
        return <Badge variant="outline" className="border-slate-300 text-slate-700 font-mono text-[10px]">CLOSED</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <DashboardLayout
      currentRole="customer"
      title="Disputes &amp; Independent Audit Desk"
      subtitle="Submit and track formal complaints regarding device collection, custody verification, or recycling anomalies for independent auditor review."
      actions={
        <Button
          onClick={() => setIsNewOpen(true)}
          variant="default"
          size="sm"
          className="gap-1.5 font-semibold"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Raise a Complaint</span>
        </Button>
      }
    >
      <div className="space-y-6">
        
        {/* Informational Guidance Banner */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#64748B]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#E4F1F2] text-[#087F8C] flex items-center justify-center shrink-0 border border-[#C6DCE0]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-[#172033] uppercase tracking-wider text-[11px]">
                Independent Auditor Oversight
              </div>
              <p className="mt-0.5">
                Every filed grievance is assigned a permanent tracking reference (e.g. <code>CMP-2026-XXXX</code>) and routed to independent compliance investigators.
              </p>
            </div>
          </div>
          <div className="text-[11px] font-mono text-[#087F8C] shrink-0 font-semibold">
            Immutable Audit Logging Active
          </div>
        </div>

        {/* Complaints List Table */}
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-[#172033]">
                Your Registered Complaints
              </CardTitle>
              <p className="text-xs text-[#64748B] mt-0.5">
                {complaints.length} {complaints.length === 1 ? 'case' : 'cases'} on record
              </p>
            </div>
            <Button onClick={fetchComplaints} variant="ghost" size="sm" className="h-8 px-2 text-slate-500">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="p-8 text-center text-[#64748B]">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto text-[#087F8C] mb-2" />
                <span className="text-xs">Loading complaint dossiers...</span>
              </div>
            ) : complaints.length === 0 ? (
              <div className="p-8 text-center text-[#64748B] space-y-3">
                <CheckCircle2 className="h-8 w-8 text-[#087F8C] mx-auto opacity-80" />
                <div className="text-sm font-semibold text-[#172033]">No Active Complaints</div>
                <p className="text-xs max-w-sm mx-auto">
                  All your registered devices are operating within normal certified custody parameters without reported anomalies.
                </p>
                <Button onClick={() => setIsNewOpen(true)} variant="outline" size="sm" className="border-slate-300">
                  Submit a Grievance
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B] font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Reference Code</th>
                      <th className="px-4 py-2.5">Associated Device</th>
                      <th className="px-4 py-2.5">Issue Category</th>
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Filed On</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {complaints.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#087F8C]">
                          {c.complaint_code}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {c.waste_code || 'General Platform'}
                        </td>
                        <td className="px-4 py-3 text-[#172033] capitalize">
                          {c.category?.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#172033] max-w-xs truncate">
                          {c.title}
                        </td>
                        <td className="px-4 py-3">
                          {getStatusBadge(c.status)}
                        </td>
                        <td className="px-4 py-3 text-[#64748B]">
                          {new Date(c.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            onClick={() => setSelectedComplaint(c)}
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs border-slate-200 text-slate-700 hover:text-slate-900"
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

      </div>

      {/* Detail Inspection Modal */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-lg max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="font-mono text-xs font-bold text-[#087F8C]">
                  {selectedComplaint.complaint_code}
                </span>
                <h3 className="text-base font-bold text-[#172033] mt-0.5">
                  {selectedComplaint.title}
                </h3>
              </div>
              <div>{getStatusBadge(selectedComplaint.status)}</div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[#64748B] font-semibold">Grievance Category:</span>
                <p className="text-[#172033] capitalize mt-0.5">{selectedComplaint.category?.replace(/_/g, ' ')}</p>
              </div>

              <div>
                <span className="text-[#64748B] font-semibold">Description:</span>
                <p className="text-[#172033] leading-relaxed mt-0.5 bg-[#F8FAFC] p-2.5 rounded-lg border border-slate-200">
                  {selectedComplaint.description}
                </p>
              </div>

              {selectedComplaint.investigation_findings && (
                <div className="p-3 rounded-lg bg-[#E4F1F2] border border-[#9ED0D5] space-y-1">
                  <span className="text-[11px] font-bold text-[#087F8C] uppercase">
                    Official Auditor Findings:
                  </span>
                  <p className="text-slate-800 leading-relaxed">
                    {selectedComplaint.investigation_findings}
                  </p>
                </div>
              )}

              {selectedComplaint.recycler_response && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-[11px] font-bold text-slate-700 uppercase">
                    Recycling Facility Response:
                  </span>
                  <p className="text-slate-800 leading-relaxed">
                    {selectedComplaint.recycler_response}
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <Button onClick={() => setSelectedComplaint(null)} variant="default" size="sm">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* New Complaint Modal */}
      {isNewOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-lg max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#172033]">
                  Submit Formal Traceability Complaint
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Directly dispatched to independent compliance auditors for investigation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                &times;
              </button>
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {submitError}
              </div>
            )}

            <form onSubmit={handleCreateComplaint} className="space-y-4 text-xs">
              <div className="space-y-1">
                <Label htmlFor="itemSelect" className="text-xs font-semibold text-[#172033]">
                  Select Affected Registered Device
                </Label>
                <select
                  id="itemSelect"
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.wasteCode} - {it.brand} {it.model} ({it.currentStatus})
                    </option>
                  ))}
                  <option value="">General Platform Inquiry (No Specific Device)</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="category" className="text-xs font-semibold text-[#172033]">
                  Complaint Nature / Category *
                </Label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                >
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c.val} value={c.val}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="title" className="text-xs font-semibold text-[#172033]">
                  Summary Title *
                </Label>
                <Input
                  id="title"
                  placeholder="e.g. Device collection overdue by 7 days without notification"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-[#F8FAFC]"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="description" className="text-xs font-semibold text-[#172033]">
                  Factual Description &amp; Handover Details *
                </Label>
                <textarea
                  id="description"
                  rows={4}
                  placeholder="State the dates, agent names or vehicle numbers (if noted), and reason for discrepancy..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] p-2.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#172033]">Severity / Urgency</Label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                  >
                    <option value="low">Low - General query</option>
                    <option value="medium">Medium - Standard discrepancy</option>
                    <option value="high">High - Suspected diversion / missing asset</option>
                    <option value="critical">Critical - Immediate regulatory intervention</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#172033]">Supporting Document</Label>
                  <Button
                    type="button"
                    onClick={() => setEvidenceName('custody_handover_slip.pdf')}
                    variant="outline"
                    className="w-full h-9 text-xs border-slate-300 text-slate-700 hover:bg-[#F8FAFC] truncate"
                  >
                    {evidenceName ? `Attached: ${evidenceName}` : 'Attach Handover Slip'}
                  </Button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setIsNewOpen(false)}
                  variant="ghost"
                  size="sm"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  variant="default"
                  size="sm"
                  className="font-semibold gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Transmitting Dossier...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4" />
                      <span>Submit for Independent Audit</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
