import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Printer, ShieldCheck, X, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';

function renderChainStatusLabel(status) {
  switch (status) {
    case 'verified_on_chain':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5]">
          <CheckCircle2 className="h-3 w-3 text-[#087F8C]" />
          Verified On-Chain
        </span>
      );
    case 'historical_receipt_missing':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40">
          <AlertTriangle className="h-3 w-3 text-[#D99A25]" />
          Historical Receipt Missing
        </span>
      );
    case 'failed_on_chain':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FDF2F2] text-[#B94C45] border border-[#B94C45]/40">
          <AlertTriangle className="h-3 w-3 text-[#B94C45]" />
          Failed On-Chain
        </span>
      );
    case 'rpc_unavailable':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300">
          <Clock className="h-3 w-3" />
          RPC Unavailable
        </span>
      );
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEF9EC] text-[#9A6E14] border border-[#D99A25]/40">
          <Clock className="h-3 w-3" />
          Pending Anchor
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300">
          Not Verified On-Chain
        </span>
      );
  }
}

/**
 * Reusable, zero-PII, print-to-PDF recycling completion certificate.
 * Uses semantic @media print CSS so clicking "Print / Save as PDF" generates a clean vector PDF.
 */
export function CertificateView({
  certificate,
  device,
  materialYields = [],
  blockchain = {},
  trackingUrl = null,
  onClose = null,
  asModal = false,
}) {
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const verifyUrl = trackingUrl || (
    device?.publicTrackingToken
      ? `${window.location.origin}/track/${device.publicTrackingToken}`
      : null
  );

  useEffect(() => {
    let active = true;
    if (!verifyUrl) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(verifyUrl, {
      width: 140,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#164E57', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  if (!certificate) return null;

  const certNumber = certificate.certificateNumber || certificate.certificate_number || '—';
  const wasteCode = certificate.wasteCode || certificate.waste_code || device?.trackingReference || '—';
  const facility = certificate.recyclerFacility || certificate.recycler_name || 'Registered Recycling Facility';
  const licenseRef = certificate.licenseReference || certificate.registration_or_license_reference || null;
  const weightGrams = certificate.totalProcessedWeightGrams ?? certificate.total_processed_weight_grams ?? device?.approximateWeightGrams ?? null;
  const verificationHash = certificate.verificationHash || certificate.verification_hash || null;
  const issuedDate = certificate.issuedAt || certificate.created_at || certificate.completionDate || certificate.completion_date;
  const deviceLabel = [
    certificate.brand || device?.brand,
    certificate.model || device?.model,
  ]
    .filter(Boolean)
    .join(' ') || 'Electronic Device';
  const category = (certificate.deviceCategory || certificate.device_type || device?.deviceCategory || 'electronics').replace(/_/g, ' ');

  const materials = (materialYields && materialYields.length > 0
    ? materialYields
    : certificate.recoveredMaterials || []
  ).map((m) => ({
    type: (m.materialType || m.material_type || '').replace(/_/g, ' '),
    grams: m.quantityGrams ?? m.quantity_grams ?? 0,
  }));

  const liveStatus = blockchain.liveVerificationStatus || certificate.liveVerificationStatus || 'not_submitted';
  const txHash = blockchain.blockchainTransactionHash || certificate.blockchainTransactionHash || null;
  const blockNumber = blockchain.liveBlockNumber ?? certificate.liveBlockNumber ?? null;

  const handlePrint = () => {
    window.print();
  };

  const sheet = (
    <div
      id="printable-certificate"
      className="w-full rounded-xl border border-[#9ED0D5] bg-white p-6 sm:p-8 text-[#334155] space-y-6 print:border-[#164E57] print:rounded-none"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-[#164E57]">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#164E57] text-[#F1F0EB] shrink-0">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#087F8C] font-semibold">
              E-Waste Trace &bull; Platform Operational Record
            </p>
            <h3 className="font-heading text-xl font-bold text-[#164E57] leading-tight mt-0.5">
              Recycling Completion Certificate
            </h3>
            <p className="font-mono text-xs text-[#334155] mt-1">{certNumber}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 no-print shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="bg-[#087F8C] hover:bg-[#164E57] text-white text-xs gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / Save as PDF</span>
          </Button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700"
              aria-label="Close certificate"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Record metadata grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-slate-200 text-xs">
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Device Tracking ID
          </span>
          <span className="font-mono font-bold text-[#164E57] text-sm mt-0.5 block">
            {wasteCode}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Issue Date
          </span>
          <span className="font-semibold text-slate-900 mt-0.5 block">
            {issuedDate ? new Date(issuedDate).toLocaleDateString() : 'Recorded'}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Device &amp; Category
          </span>
          <span className="font-semibold text-slate-900 mt-0.5 block capitalize">
            {deviceLabel} ({category})
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Processed Weight
          </span>
          <span className="font-mono font-bold text-[#087F8C] text-sm mt-0.5 block">
            {weightGrams != null ? `${weightGrams} g` : 'Not recorded'}
          </span>
        </div>
      </div>

      {/* Facility & QR Verification Row */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 items-start">
        <div className="space-y-4 text-xs">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Recording Recycling Facility
            </span>
            <p className="font-semibold text-slate-900 text-sm mt-0.5">{facility}</p>
            {licenseRef && (
              <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                Facility reference: {licenseRef}
              </p>
            )}
          </div>

          {/* Recovered Materials */}
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Recorded Material Recovery Fractions
            </span>
            {materials.length === 0 ? (
              <p className="text-slate-500 italic">No material fraction entries attached.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {materials.map((m, idx) => (
                  <div
                    key={`${m.type}-${idx}`}
                    className="flex items-center justify-between px-3 py-2 rounded border border-slate-200 bg-[#F8FAFC]"
                  >
                    <span className="capitalize text-slate-700">{m.type}</span>
                    <span className="font-mono font-bold text-[#164E57]">{m.grams} g</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Honest Environmental Impact Statement */}
          <div className="rounded border border-slate-200 bg-[#F1F0EB]/60 px-3 py-2.5 text-[11px] text-slate-600">
            <strong className="text-slate-800">CO&#8322; Offset Estimate:</strong>{' '}
            Not currently calculated. This platform does not apply unverified emission factors or fabricate environmental impact figures.
          </div>
        </div>

        {/* Public QR Verification Block */}
        {qrDataUrl && (
          <div className="flex flex-col items-center p-3 rounded-lg border border-slate-200 bg-[#F8FAFC] shrink-0">
            <img src={qrDataUrl} alt="Public verification QR code" className="h-28 w-28" />
            <span className="font-mono text-[10px] text-[#164E57] mt-2 font-semibold">
              Scan to verify
            </span>
            <span className="text-[9px] text-slate-500 mt-0.5 text-center max-w-[120px] break-all">
              Zero-PII passport
            </span>
          </div>
        )}
      </div>

      {/* Cryptographic & Blockchain Verification Summary */}
      <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#087F8C]" />
            Record Digest &amp; Blockchain Proof
          </span>
          {renderChainStatusLabel(liveStatus)}
        </div>

        {verificationHash && (
          <div className="font-mono text-[11px] text-slate-700 break-all bg-[#F8FAFC] border border-slate-200 rounded px-3 py-2">
            <span className="text-slate-400 mr-1.5">SHA-256:</span>
            {verificationHash}
          </div>
        )}

        {txHash && (
          <div className="font-mono text-[11px] text-slate-600 break-all">
            <span className="text-slate-400 mr-1.5">Tx Hash:</span>
            {txHash}
            {blockNumber != null && <span className="ml-2 text-[#087F8C]">(Block #{blockNumber})</span>}
          </div>
        )}
      </div>

      {/* Honest Limitation Notice */}
      <div className="pt-3 border-t border-slate-200 text-[11px] leading-relaxed text-slate-500">
        <strong className="text-slate-700">Verification notice &amp; limitations:</strong>{' '}
        This certificate reflects operational records submitted on E-Waste Trace. It is{' '}
        <strong>not</strong> a government, CPCB, or regulatory certification. A blockchain receipt confirms that an event digest was anchored on the configured EVM network at a point in time; it cannot independently verify physical collection, transport, or recycling activities.
      </div>
    </div>
  );

  if (asModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto print:bg-white print:p-0">
        <div className="w-full max-w-3xl my-8 print:my-0 print:max-w-full">
          {sheet}
        </div>
      </div>
    );
  }

  return sheet;
}

export default CertificateView;
