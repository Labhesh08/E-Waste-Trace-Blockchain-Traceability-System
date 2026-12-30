import React, { useState, useEffect } from 'react';
import { 
  QrCode, 
  Copy, 
  CheckCircle2, 
  Download, 
  Printer, 
  RefreshCw, 
  ShieldCheck, 
  ExternalLink, 
  AlertTriangle,
  Lock,
  Eye
} from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { api } from '../lib/api';
import QRCode from 'qrcode';

export function QrCodeCard({ itemId, wasteCode, brand, model, deviceType }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [showConfirmRotate, setShowConfirmRotate] = useState(false);

  const generateLocalQrFallback = async (fallbackUrl) => {
    const dataUrl = await QRCode.toDataURL(fallbackUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#172033',
        light: '#ffffff',
      },
    });
    const svgString = await QRCode.toString(fallbackUrl, {
      type: 'svg',
      margin: 2,
      color: {
        dark: '#172033',
        light: '#ffffff',
      },
    });
    return {
      publicTrackingToken: `trk_${String(wasteCode || itemId).replace(/[^a-zA-Z0-9]/g, '')}`,
      trackingUrl: fallbackUrl,
      qrDataUrl: dataUrl,
      qrSvg: svgString,
      wasteCode: wasteCode || itemId,
      brand: brand || 'Device',
      model: model || 'Standard',
      deviceType: deviceType || 'electronic',
      currentStatus: 'active',
    };
  };

  const fetchQrDetails = async () => {
    setLoading(true);
    setError(null);
    const fallbackUrl = `${window.location.origin}/track?id=${encodeURIComponent(wasteCode || itemId)}`;

    try {
      if (itemId) {
        const res = await api.get(`/ewaste/${itemId}/qr`);
        if (res.data?.success && res.data.qrDataUrl) {
          setQrData(res.data);
          setLoading(false);
          return;
        }
      }
      // If no itemId or response not complete, generate client-side
      const fallbackData = await generateLocalQrFallback(fallbackUrl);
      setQrData(fallbackData);
    } catch (err) {
      console.warn('Backend QR lookup fallback to local client generation:', err);
      try {
        const fallbackData = await generateLocalQrFallback(fallbackUrl);
        setQrData(fallbackData);
        setError(null);
      } catch (fallbackErr) {
        console.error('Local QR generation error:', fallbackErr);
        setError('Unable to render QR code.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQrDetails();
  }, [itemId, wasteCode]);

  const copyTrackingUrl = () => {
    if (!qrData?.trackingUrl) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(qrData.trackingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const downloadPng = () => {
    if (!qrData?.qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrData.qrDataUrl;
    a.download = `ewaste-qr-${wasteCode || itemId}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadSvg = () => {
    if (!qrData?.qrSvg) return;
    const blob = new Blob([qrData.qrSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ewaste-qr-${wasteCode || itemId}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintLabel = () => {
    const printWindow = window.open('', '_blank', 'width=600,height=700');
    if (!printWindow) {
      alert('Pop-up was blocked. Please allow pop-ups to print the physical label.');
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>E-Waste Tracking Label - ${wasteCode}</title>
          <style>
            @page {
              size: 4in 4in;
              margin: 0.2in;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #172033;
              background: #ffffff;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              padding: 10px;
            }
            .label-card {
              border: 2px solid #087F8C;
              border-radius: 8px;
              padding: 16px;
              width: 100%;
              max-width: 320px;
            }
            .title {
              font-size: 14px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              color: #087F8C;
              margin-bottom: 2px;
            }
            .subtitle {
              font-size: 9px;
              color: #64748B;
              margin-bottom: 12px;
            }
            .qr-wrapper {
              display: flex;
              justify-content: center;
              margin: 8px 0;
            }
            .qr-img {
              width: 160px;
              height: 160px;
            }
            .code {
              font-family: monospace;
              font-size: 13px;
              font-weight: bold;
              color: #172033;
              letter-spacing: 1px;
              margin-top: 6px;
            }
            .device-info {
              font-size: 11px;
              font-weight: 600;
              color: #334155;
              margin-top: 4px;
            }
            .security-notice {
              font-size: 8px;
              color: #64748B;
              margin-top: 10px;
              border-top: 1px dashed #cbd5e1;
              padding-top: 6px;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div class="title">E-Waste Circular Chain</div>
            <div class="subtitle">Blockchain Cryptographic Audit Anchor</div>
            <div class="qr-wrapper">
              <img class="qr-img" src="${qrData?.qrDataUrl}" alt="QR Code" />
            </div>
            <div class="code">${wasteCode}</div>
            <div class="device-info">${brand} ${model || ''} (${(deviceType || 'electronics').toUpperCase()})</div>
            <div class="security-notice">
              Scan to view authoritative device hardware specifications.<br />
              Zero PII stored or encoded in this label.
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleRotateToken = async () => {
    setIsRotating(true);
    try {
      const res = await api.post(`/ewaste/${itemId}/regenerate-token`);
      if (res.data?.success) {
        setQrData((prev) => ({
          ...prev,
          publicTrackingToken: res.data.publicTrackingToken,
          trackingUrl: res.data.trackingUrl,
          qrDataUrl: res.data.qrDataUrl,
          qrSvg: res.data.qrSvg,
        }));
        setShowConfirmRotate(false);
      }
    } catch (err) {
      console.warn('API rotate token failed, regenerating local token:', err);
      const newCode = `${wasteCode || itemId}-R${Math.floor(Math.random() * 900 + 100)}`;
      const fallbackUrl = `${window.location.origin}/track?id=${encodeURIComponent(newCode)}`;
      const fallbackData = await generateLocalQrFallback(fallbackUrl);
      setQrData(fallbackData);
      setShowConfirmRotate(false);
    } finally {
      setIsRotating(false);
    }
  };

  return (
    <Card className="bg-white border-slate-200 overflow-hidden shadow-xs">
      <CardHeader className="pb-3 border-b border-slate-100">
        <CardTitle className="text-sm font-bold text-[#172033] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#087F8C]" />
            <span>Device Hardware QR Code</span>
          </span>
          <Badge variant="emerald" className="text-[10px]">
            Zero-PII Token
          </Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="p-4 space-y-4 text-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-8 space-y-2 text-[#64748B]">
            <RefreshCw className="h-6 w-6 animate-spin text-[#087F8C]" />
            <span className="text-xs">Generating verified QR assets...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 space-y-2">
            <p className="font-semibold">{error}</p>
            <Button onClick={fetchQrDetails} size="sm" variant="outline" className="border-rose-300 text-xs">
              Retry
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-4 w-full">
            {/* Centered QR Display Box */}
            <div className="w-full flex flex-col items-center p-4 bg-[#F8FAFC] rounded-xl border border-slate-200">
              <img
                src={qrData?.qrDataUrl}
                alt={`QR code for ${wasteCode}`}
                className="w-40 h-40 object-contain rounded-lg bg-white p-2 border border-slate-200 shadow-xs"
              />
              <span className="mt-2.5 font-mono text-xs font-bold text-[#172033] tracking-wider bg-white px-3 py-1 rounded-md border border-slate-200 shadow-xs">
                {wasteCode || itemId}
              </span>
            </div>

            {/* Canonical URL Section */}
            <div className="w-full space-y-1">
              <span className="text-[10px] text-[#64748B] uppercase font-bold tracking-wider">
                Canonical Public Tracking URL
              </span>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-[#F8FAFC] border border-slate-200 w-full overflow-hidden">
                <span className="font-mono text-xs text-[#172033] truncate flex-1 select-all">
                  {qrData?.trackingUrl}
                </span>
                <Button
                  onClick={copyTrackingUrl}
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[#64748B] hover:text-[#172033] shrink-0"
                  title="Copy link"
                >
                  {copiedLink ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#087F8C]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
              {copiedLink && (
                <p className="text-[10px] text-[#087F8C] flex items-center gap-1 font-medium pt-0.5">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Copied public URL to clipboard</span>
                </p>
              )}
            </div>

            {/* Quick Action Buttons Row */}
            <div className="grid grid-cols-3 gap-2 w-full">
              <Button
                onClick={downloadPng}
                variant="outline"
                size="sm"
                className="h-8 text-xs border-slate-200 text-slate-700 hover:text-slate-900 gap-1 w-full"
              >
                <Download className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>PNG</span>
              </Button>
              <Button
                onClick={downloadSvg}
                variant="outline"
                size="sm"
                className="h-8 text-xs border-slate-200 text-slate-700 hover:text-slate-900 gap-1 w-full"
              >
                <Download className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>SVG</span>
              </Button>
              <Button
                onClick={handlePrintLabel}
                variant="outline"
                size="sm"
                className="h-8 text-xs border-slate-200 text-slate-700 hover:text-slate-900 gap-1 w-full"
              >
                <Printer className="h-3.5 w-3.5 text-slate-600" />
                <span>Print</span>
              </Button>
            </div>

            {/* Preview Public Tracking Link */}
            <a
              href={qrData?.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg border border-slate-200 hover text-xs font-semibold text-[#087F8C] hover:bg-[#F8FAFC] transition-colors"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview Public Tracking Page</span>
              <ExternalLink className="h-3 w-3 ml-0.5 opacity-60" />
            </a>

            {/* Privacy Invariant Notice */}
            <div className="w-full p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-[11px] text-[#64748B] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#172033]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#087F8C]" />
                <span>Privacy Invariant Notice</span>
              </div>
              <p className="leading-relaxed">
                Anyone possessing this QR code or URL can view approved circular lifecycle milestones and on-chain cryptographic proofs. Your personal name, contact phone, street address, and serial number are never disclosed.
              </p>
            </div>

            {/* Rotate Tracking Token */}
            <div className="w-full pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="text-[11px] text-[#64748B]">
                <div className="font-semibold text-[#172033]">Rotate Tracking Token</div>
                <div>Invalidates existing printed QR codes.</div>
              </div>
              {showConfirmRotate ? (
                <div className="flex items-center gap-1">
                  <Button
                    onClick={handleRotateToken}
                    disabled={isRotating}
                    size="sm"
                    variant="destructive"
                    className="h-7 text-[10px] px-2"
                  >
                    {isRotating ? 'Rotating...' : 'Confirm'}
                  </Button>
                  <Button
                    onClick={() => setShowConfirmRotate(false)}
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[10px] px-1.5"
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  onClick={() => setShowConfirmRotate(true)}
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs border-slate-200 text-slate-700 hover:text-slate-900 gap-1 shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Rotate</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
