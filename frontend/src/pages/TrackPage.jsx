import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { 
  Search, 
  QrCode, 
  Laptop, 
  Smartphone, 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  AlertTriangle,
  Copy,
  Camera,
  RefreshCw,
  Award,
  Cpu,
  Layers,
  FileCheck2,
  Database
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { QrScannerModal } from '../components/QrScannerModal';
import { api } from '../lib/api';

export function TrackPage() {
  const { publicToken: routeToken } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeToken = routeToken || searchParams.get('id') || searchParams.get('token') || '';
  const [searchInput, setSearchInput] = useState(activeToken);

  const [loading, setLoading] = useState(Boolean(activeToken));
  const [itemData, setItemData] = useState(null);
  const [apiError, setApiError] = useState(null);

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [copiedHash, setCopiedHash] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchDevicePassport() {
      if (!activeToken) {
        setLoading(false);
        setItemData(null);
        setApiError(null);
        setSearchInput('');
        return;
      }

      setLoading(true);
      setApiError(null);
      setSearchInput(activeToken);

      try {
        const res = await api.get(`/public/tracking/${encodeURIComponent(activeToken)}`);

        if (res.data.success && isMounted) {
          setItemData(res.data);
          setLoading(false);
        }
      } catch (err) {
        if (!isMounted) return;
        setLoading(false);
        setItemData(null);
        const msg = err.response?.data?.message || `No e-waste item found for identifier: ${activeToken}`;
        setApiError(msg);
      }
    }

    fetchDevicePassport();

    return () => {
      isMounted = false;
    };
  }, [activeToken]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    const clean = searchInput.trim();
    if (clean.startsWith('trk_')) {
      navigate(`/track/${encodeURIComponent(clean)}`);
    } else {
      setSearchParams({ id: clean });
    }
  };

  const handleScanSuccess = (decodedToken) => {
    setIsScannerOpen(false);
    if (decodedToken.startsWith('trk_')) {
      navigate(`/track/${encodeURIComponent(decodedToken)}`);
    } else {
      setSearchParams({ id: decodedToken });
    }
  };

  const copyToClipboard = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedHash(key);
      setTimeout(() => setCopiedHash(null), 2000);
    }
  };

  return (
    <div className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full space-y-6">
      
      {/* Header & Global Search Bar */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <Badge variant="teal" className="gap-1.5">
          <QrCode className="h-3.5 w-3.5" />
          <span>Public Device Passport</span>
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#164E57] tracking-tight">
          Device Passport &amp; Integrity Lookup
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          Enter a public tracking token or scan a device QR code. Personal data and private evidence are excluded from public views.
        </p>

        {/* Search & QR Scanner Input */}
        <form onSubmit={handleSearchSubmit} className="pt-2 flex flex-col sm:flex-row gap-2 max-w-xl mx-auto">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tracking code or public token"
              className="w-full pl-10 pr-4 py-2 rounded-lg bg-white border border-slate-300 text-[#172033] placeholder:text-slate-400 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#087F8C] font-mono transition-all shadow-xs"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold"
            >
              <Camera className="h-4 w-4 text-[#087F8C]" />
              <span>Scan QR</span>
            </Button>
            <Button type="submit" variant="default" size="sm" className="font-semibold">
              Search
            </Button>
          </div>
        </form>
      </div>

      {/* Loading State */}
      {loading ? (
        <Card className="bg-white border-slate-200 p-12 text-center space-y-3 shadow-xs">
          <RefreshCw className="h-8 w-8 text-[#087F8C] animate-spin mx-auto" />
          <h3 className="text-sm font-bold text-[#172033]">Loading Device Hardware Passport...</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Retrieving verified device specifications from the authoritative hardware ledger...
          </p>
        </Card>
      ) : apiError ? (
        /* Error State */
        <Card className="bg-white border-rose-200 p-8 text-center space-y-4 shadow-xs max-w-lg mx-auto">
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl w-12 h-12 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#172033]">Could not load device record</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">{apiError}</p>
          </div>
          <div className="pt-2 flex justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsScannerOpen(true)}
              className="gap-1.5"
            >
              <Camera className="h-3.5 w-3.5 text-[#087F8C]" />
              <span>Scan Another QR</span>
            </Button>
            <Link to="/">
              <Button variant="default" size="sm">
                Return Home
              </Button>
            </Link>
          </div>
        </Card>
      ) : itemData && itemData.item ? (
        /* Main Device Hardware Specifications Card */
        <div className="space-y-6">
          {/* Main Device Passport Card */}
          <Card className="bg-white border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-200 px-6 py-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-[#D1E7E9] text-[#087F8C] border border-[#9ED0D5]/60">
                    {itemData.item.deviceCategory === 'laptop' ? (
                      <Laptop className="h-6 w-6" />
                    ) : (
                      <Smartphone className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#172033]">
                      {itemData.item.brand} {itemData.item.model || ''}
                    </h2>
                    <p className="text-xs text-[#64748B] capitalize">
                      {itemData.item.deviceCategory ? itemData.item.deviceCategory.replace('_', ' ') : 'Electronics'} &bull; Digital Hardware Passport
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="emerald" className="capitalize text-xs font-semibold px-3 py-1">
                    {itemData.item.currentStatus ? itemData.item.currentStatus.replace(/_/g, ' ') : 'Registered'}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* E-Waste Identifier Box */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-bold tracking-wider">Authoritative E-Waste Identifier</span>
                  <div className="font-mono text-sm font-bold text-[#087F8C]">{itemData.item.trackingReference}</div>
                </div>
                <Button
                  onClick={() => copyToClipboard(itemData.item.trackingReference, 'ref')}
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 text-slate-700 hover:text-slate-900 border-slate-300 self-start sm:self-auto gap-1.5 font-medium"
                >
                  {copiedHash === 'ref' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#087F8C]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedHash === 'ref' ? 'Copied' : 'Copy ID'}</span>
                </Button>
              </div>

              {/* Hardware Specifications Grid */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Hardware Specifications &amp; Attributes
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Device Category</span>
                    <p className="font-bold text-[#172033] capitalize mt-1 text-sm">
                      {itemData.item.deviceCategory?.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Brand &amp; Manufacturer</span>
                    <p className="font-bold text-[#172033] mt-1 text-sm">
                      {itemData.item.brand}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Model / Series</span>
                    <p className="font-bold text-[#172033] mt-1 text-sm">
                      {itemData.item.model || 'Standard Edition'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Physical Condition</span>
                    <p className="font-bold text-[#172033] capitalize mt-1 text-sm">
                      {itemData.item.condition?.replace(/_/g, ' ')}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Calibrated Weight</span>
                    <p className="font-bold text-[#172033] mt-1 text-sm">
                      {itemData.item.approximateWeightGrams ? `${itemData.item.approximateWeightGrams} grams` : 'Standard'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-[11px] text-[#64748B] font-medium">Registration Date</span>
                    <p className="font-bold text-[#172033] mt-1 text-sm">
                      {itemData.item.registeredAt ? new Date(itemData.item.registeredAt).toLocaleDateString() : 'Recorded'}
                    </p>
                  </div>

                  {itemData.item.maskedImei && (
                    <div className="sm:col-span-2 md:col-span-3 p-3.5 rounded-xl bg-white border border-slate-200">
                      <span className="text-[11px] text-[#64748B] font-medium">Masked Hardware Serial / IMEI</span>
                      <p className="font-mono font-bold text-[#172033] mt-1 text-sm">
                        {itemData.item.maskedImei}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Material Recovery Fractions (if available) */}
              {itemData.materialYields && itemData.materialYields.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Cpu className="h-4 w-4 text-[#087F8C]" />
                    <span>Recovered Circular Fractions</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {itemData.materialYields.map((yieldItem, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-[#F8FAFC] border border-slate-200">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#087F8C]" />
                          <span className="capitalize font-semibold text-[#172033] text-xs">{yieldItem.materialType}</span>
                        </div>
                        <span className="font-mono text-[#087F8C] font-bold text-xs">{yieldItem.quantityGrams}g</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Official Recycling Certificate (if available) */}
              {itemData.certificate && (
                <div className="p-4 rounded-xl bg-[#E4F1F2] border border-[#9ED0D5] space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[#087F8C] font-bold text-sm">
                      <Award className="h-5 w-5" />
                      <span>Certified Recycling Certificate Issued</span>
                    </div>
                    <Badge variant="emerald" className="font-mono text-[10px]">
                      {itemData.certificate.certificateNumber}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    Certified Facility: <span className="font-semibold text-slate-800">{itemData.certificate.recyclerFacility}</span>
                  </p>
                </div>
              )}

              {/* Privacy and Verification Note */}
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs text-[#64748B] flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-[#087F8C] shrink-0 mt-0.5" />
                <span>
                  Authoritative digital product passport. Private owner identity is protected under consumer data protection standards.
                </span>
              </div>

              {/* Bottom Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsScannerOpen(true)}
                  className="w-full sm:w-auto gap-2 border-slate-300 font-medium"
                >
                  <QrCode className="h-4 w-4 text-[#087F8C]" />
                  <span>Scan Another Device QR</span>
                </Button>

                <Link to="/" className="w-full sm:w-auto">
                  <Button variant="default" size="sm" className="w-full sm:w-auto font-semibold">
                    Back to Portal
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="mx-auto max-w-lg border-slate-200 bg-white p-8 text-center shadow-xs">
          <Search className="mx-auto h-7 w-7 text-[#547058]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#253428]">Enter a tracking code or public token</h2>
          <p className="mt-2 text-xs leading-5 text-[#687268]">
            The public page only shows records associated with a valid, active tracking identifier.
          </p>
        </Card>
      )}

      {/* QR Scanner Modal */}
      {isScannerOpen && (
        <QrScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onScanSuccess={handleScanSuccess}
        />
      )}
    </div>
  );
}
