import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Laptop, 
  Smartphone, 
  Server, 
  Wifi, 
  Cpu, 
  Search, 
  Filter, 
  PlusCircle, 
  ArrowRight, 
  QrCode, 
  RotateCw, 
  AlertCircle, 
  ShieldCheck, 
  ShieldAlert, 
  Lock, 
  Eye, 
  ChevronLeft, 
  ChevronRight,
  PackageCheck,
  CheckCircle2,
  FileText,
  Clock
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function DeviceRegistryPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters state
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [deviceType, setDeviceType] = useState(searchParams.get('device_type') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(parseInt(searchParams.get('page') || '1', 10));

  // Unmask state for authorized investigators
  const [unmaskedIds, setUnmaskedIds] = useState({});
  const [unmaskLoading, setUnmaskLoading] = useState(null);
  const [unmaskModalItem, setUnmaskModalItem] = useState(null);
  const [justificationReason, setJustificationReason] = useState('');
  const [unmaskError, setUnmaskError] = useState(null);

  const isPrivileged = ['authority', 'admin'].includes(user?.role);

  const fetchDevices = async () => {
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
      console.error('Error fetching device registry:', err);
      setError(err.response?.data?.message || 'Failed to load device registry records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, [page, deviceType, status]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchDevices();
  };

  const handleResetFilters = () => {
    setSearch('');
    setDeviceType('');
    setStatus('');
    setPage(1);
  };

  const handleUnmaskSubmit = async (e) => {
    e.preventDefault();
    if (!justificationReason || justificationReason.trim().length < 10) {
      setUnmaskError('A formal investigative justification (at least 10 characters) is required by compliance policy.');
      return;
    }
    setUnmaskLoading(unmaskModalItem.id);
    setUnmaskError(null);
    try {
      const res = await api.post('/authority/unmask-identifier', {
        deviceId: unmaskModalItem.id,
        justificationReason: justificationReason.trim(),
      });
      if (res.data.success) {
        setUnmaskedIds((prev) => ({
          ...prev,
          [unmaskModalItem.id]: res.data.device,
        }));
        setUnmaskModalItem(null);
        setJustificationReason('');
      }
    } catch (err) {
      setUnmaskError(err.response?.data?.message || 'Failed to authorize identifier unmasking.');
    } finally {
      setUnmaskLoading(null);
    }
  };

  const getDeviceIcon = (type) => {
    switch (type) {
      case 'laptop':
        return <Laptop className="h-4 w-4 text-blue-600" />;
      case 'mobile_phone':
        return <Smartphone className="h-4 w-4 text-[#087F8C]" />;
      case 'tablet':
        return <Smartphone className="h-4 w-4 text-purple-600" />;
      case 'server':
        return <Server className="h-4 w-4 text-amber-600" />;
      case 'networking_equipment':
        return <Wifi className="h-4 w-4 text-cyan-600" />;
      default:
        return <Cpu className="h-4 w-4 text-slate-600" />;
    }
  };

  const getStatusBadge = (currentStatus) => {
    switch (currentStatus) {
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
        return <Badge variant="outline" className="border-purple-300 text-purple-700 bg-purple-50">At Facility</Badge>;
      case 'recycled':
        return <Badge variant="emerald">Recycled</Badge>;
      default:
        return <Badge variant="outline">{currentStatus}</Badge>;
    }
  };

  return (
    <DashboardLayout
      title="Hardware Device Registry"
      subtitle="Authoritative device-level traceability ledger with cryptographic custody verification and sensitive identifier privacy masking."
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
            onClick={fetchDevices}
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
      {/* Search and Filters Bar */}
      <Card className="bg-white border-slate-200 shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by E-Waste ID, IMEI, Serial Number, Manufacturer, or Model..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-10 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={deviceType}
                onChange={(e) => {
                  setDeviceType(e.target.value);
                  setPage(1);
                }}
                className="h-10 text-xs rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-700 focus:outline-hidden"
              >
                <option value="">All Categories</option>
                <option value="mobile_phone">Mobile Phone</option>
                <option value="laptop">Laptop</option>
                <option value="tablet">Tablet</option>
                <option value="server">Server</option>
                <option value="networking_equipment">Networking</option>
                <option value="other">Other Electronics</option>
              </select>

              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="h-10 text-xs rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-700 focus:outline-hidden"
              >
                <option value="">All Lifecycle States</option>
                <option value="registered">Registered</option>
                <option value="pickup_requested">Pickup Scheduled</option>
                <option value="collected">Collected</option>
                <option value="in_transit">In Transit</option>
                <option value="received_by_recycler">Received at Recycler</option>
                <option value="inspected">QA Inspected</option>
                <option value="materials_recovered">Materials Recovered</option>
                <option value="recycled">Recycling Completed</option>
              </select>

              <Button type="submit" variant="secondary" size="sm" className="h-10 px-4 text-xs">
                Search
              </Button>

              {(search || deviceType || status) && (
                <Button
                  type="button"
                  onClick={handleResetFilters}
                  variant="ghost"
                  size="sm"
                  className="h-10 text-xs text-slate-500 hover:text-slate-900"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Error state */}
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 flex items-center justify-between text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <Button onClick={fetchDevices} variant="outline" size="sm" className="gap-1.5 border-rose-300 text-rose-700">
            <RotateCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Device Registry Table */}
      <Card className="bg-white border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#087F8C]" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Verified Hardware Inventory
            </span>
            <span className="text-xs text-slate-400">({pagination.total} total items)</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Privacy Filter: Full IMEIs Masked
          </span>
        </div>

        {loading ? (
          <div className="p-16 text-center text-slate-500">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#087F8C] border-t-transparent mb-3" />
            <p className="text-xs">Querying authoritative device records...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-16 text-center text-slate-500">
            <PackageCheck className="h-10 w-10 mx-auto text-slate-300 mb-3" />
            <h3 className="text-sm font-bold text-slate-900">No devices found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4">
              {search || deviceType || status
                ? 'No e-waste records match the selected filter criteria.'
                : 'No e-waste hardware has been registered in the platform yet.'}
            </p>
            {['customer', 'collector', 'admin'].includes(user?.role) && (
              <Button
                onClick={() => navigate('/dashboard/customer/register')}
                variant="gradient"
                size="sm"
                className="gap-2"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Register Hardware Device</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                <tr>
                  <th className="px-4 py-3">E-Waste ID / Type</th>
                  <th className="px-4 py-3">Device & Specs</th>
                  <th className="px-4 py-3">Masked Identifiers</th>
                  <th className="px-4 py-3">Current Custody & Facility</th>
                  <th className="px-4 py-3">Lifecycle Status</th>
                  <th className="px-4 py-3">Blockchain Integrity</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const unmaskedData = unmaskedIds[item.id];
                  const displayImei1 = unmaskedData?.imei_1 || item.imei_1 || item.masked_imei_1;
                  const displaySerial = unmaskedData?.serial_number || item.serial_number || item.masked_serial;
                  const isUnmasked = Boolean(unmaskedData);
                  const proofStatus = item.blockchain_status || 'not_submitted';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80:bg-[#F8FAFC] transition-colors"
                    >
                      {/* E-Waste ID & Type */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 border border-slate-200">
                            {getDeviceIcon(item.device_type)}
                          </div>
                          <div>
                            <Link
                              to={`/journey/${item.id}`}
                              className="font-mono font-bold text-[#087F8C] hover:underline"
                            >
                              {item.waste_code}
                            </Link>
                            <div className="text-[10px] text-slate-500 capitalize">
                              {item.device_type?.replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Device & Specs */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {item.brand} {item.model || ''}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span>{item.condition}</span>
                          {item.approximate_weight_grams && (
                            <>
                              <span>•</span>
                              <span>{(item.approximate_weight_grams / 1000).toFixed(2)} kg</span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Masked Identifiers */}
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          {displayImei1 && (
                            <div className="flex items-center gap-1 font-mono text-[11px]">
                              <span className="text-slate-400 text-[10px]">IMEI:</span>
                              <span className={isUnmasked ? 'text-amber-600 font-bold' : 'text-slate-700'}>
                                {displayImei1}
                              </span>
                            </div>
                          )}
                          {displaySerial && (
                            <div className="flex items-center gap-1 font-mono text-[11px]">
                              <span className="text-slate-400 text-[10px]">S/N:</span>
                              <span className={isUnmasked ? 'text-amber-600 font-bold' : 'text-slate-700'}>
                                {displaySerial}
                              </span>
                            </div>
                          )}
                          {item.asset_identifier && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Tag: {item.asset_identifier}
                            </div>
                          )}

                          {/* Unmask action for investigators */}
                          {isPrivileged && !isUnmasked && (
                            <button
                              onClick={() => setUnmaskModalItem(item)}
                              className="text-[10px] text-amber-600 hover:underline flex items-center gap-1 mt-0.5"
                            >
                              <Lock className="h-2.5 w-2.5" />
                              <span>Authorize Unmask</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Custodian & Facility */}
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800 font-medium">
                          {item.submitting_organization || 'Doorstep Individual Submitter'}
                        </div>
                        {item.tamper_seal_id && (
                          <div className="flex items-center gap-1 mt-0.5 text-[10px] font-mono text-slate-500">
                            <ShieldCheck className="h-3 w-3 text-[#087F8C]" />
                            <span>Seal: {item.tamper_seal_id}</span>
                          </div>
                        )}
                        {item.conflict_flag && (
                          <Badge variant="outline" className="mt-1 border-rose-300 bg-rose-50 text-rose-700 text-[10px]">
                            <ShieldAlert className="h-3 w-3 mr-1" />
                            Duplicate Conflict
                          </Badge>
                        )}
                      </td>

                      {/* Lifecycle Status */}
                      <td className="px-4 py-3.5">
                        {getStatusBadge(item.current_status)}
                        <div className="text-[10px] text-slate-400 mt-1">
                          Updated {new Date(item.updated_at || item.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      {/* Blockchain Proof Status */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`h-2 w-2 rounded-full ${proofStatus === 'confirmed' ? 'bg-[#087F8C]' : proofStatus === 'pending' ? 'bg-amber-500' : proofStatus === 'failed' ? 'bg-rose-500' : 'bg-slate-400'}`}></span>
                          <span className="font-semibold text-slate-700 text-[11px] capitalize">
                            {proofStatus.replaceAll('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {item.blockchain_network || 'Network not recorded'}
                        </div>
                      </td>

                      {/* Action buttons */}
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            onClick={() => navigate(`/journey/${item.id}`)}
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs border-slate-200"
                          >
                            <span>Journey</span>
                            <ArrowRight className="h-3 w-3 ml-1" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination bar */}
        {pagination.totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <div>
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
            </div>
            <div className="flex items-center gap-1">
              <Button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                variant="outline"
                size="sm"
                className="h-7 px-2"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages}
                variant="outline"
                size="sm"
                className="h-7 px-2"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Unmask Justification Modal for Investigators */}
      {unmaskModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <Card className="w-full max-w-md bg-white border-slate-200 shadow-2xl">
            <CardHeader className="pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 text-amber-600">
                <ShieldAlert className="h-5 w-5" />
                <CardTitle className="text-base font-bold">Authorized Identifier Unmasking</CardTitle>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                IMEI and serial numbers are sensitive identifiers protected under privacy policy. Unmasking actions are recorded in an immutable investigator audit log.
              </p>
            </CardHeader>
            <form onSubmit={handleUnmaskSubmit}>
              <CardContent className="p-4 space-y-3">
                <div className="text-xs space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  <div className="font-mono text-slate-800">
                    Target Device: <strong>{unmaskModalItem.waste_code}</strong> ({unmaskModalItem.brand} {unmaskModalItem.model})
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    Current Masked: {unmaskModalItem.masked_imei_1 || unmaskModalItem.masked_serial || 'Protected'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Formal Investigation / Legal Justification Reason <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={justificationReason}
                    onChange={(e) => setJustificationReason(e.target.value)}
                    placeholder="Enter formal justification (e.g. Subpoena subpoena ref #4920, IMEI duplicate conflict forensic audit, or cross-border export verification)..."
                    className="w-full text-xs rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-slate-900 placeholder-slate-400 focus:outline-hidden"
                  />
                  <span className="text-[10px] text-slate-400">Minimum 10 characters required for audit verification.</span>
                </div>

                {unmaskError && (
                  <div className="text-xs text-rose-600 bg-rose-50 p-2 rounded-md border border-rose-200">
                    {unmaskError}
                  </div>
                )}
              </CardContent>
              <div className="p-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50/50">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setUnmaskModalItem(null);
                    setJustificationReason('');
                    setUnmaskError(null);
                  }}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={unmaskLoading}
                  className="text-xs gap-1.5"
                >
                  {unmaskLoading ? <RotateCw className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>Authorize & Reveal</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}
