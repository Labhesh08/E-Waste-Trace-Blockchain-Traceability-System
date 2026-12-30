import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  Camera, 
  X, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw, 
  Search, 
  ShieldAlert, 
  VideoOff, 
  QrCode 
} from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';

/**
 * Validates scanned QR text against untrusted external URLs and malicious schemes.
 * Must be either a direct token (trk_... / EW-...), a relative tracking path, or match the application domain.
 * @param {string} text
 * @returns {{ valid: boolean, token?: string, error?: string }}
 */
export function validateScannedQrText(text) {
  if (!text || typeof text !== 'string') {
    return { valid: false, error: 'Empty or invalid QR code.' };
  }

  const trimmed = text.trim();

  // 1. Direct tracking token
  if (/^trk_[0-9a-f]{32}$/i.test(trimmed)) {
    return { valid: true, token: trimmed };
  }

  // 2. Legacy human-readable waste code
  if (/^EW-\d{4}-(LAP|PHN)-\d{4}$/i.test(trimmed)) {
    return { valid: true, token: trimmed.toUpperCase() };
  }

  // 3. Relative path
  const relativeMatch = trimmed.match(/^\/track\/([^/?#]+)/i);
  if (relativeMatch && relativeMatch[1]) {
    return { valid: true, token: decodeURIComponent(relativeMatch[1]).trim() };
  }

  // 4. Absolute URL
  try {
    const parsed = new URL(trimmed);
    const currentHost = window.location.host;

    // Reject non-http/https
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Suspicious scheme detected in QR code. Redirection blocked.' };
    }

    // Must match current frontend host or localhost development host
    if (parsed.host !== currentHost && !parsed.hostname.includes('localhost') && !parsed.hostname.includes('127.0.0.1')) {
      return { 
        valid: false, 
        error: `Untrusted QR domain (${parsed.hostname}). This code does not belong to the E-Waste Tracker.` 
      };
    }

    // Path must be /track/:token or /track?id=...
    const pathMatch = parsed.pathname.match(/^\/track\/([^/?#]+)/i);
    if (pathMatch && pathMatch[1]) {
      return { valid: true, token: decodeURIComponent(pathMatch[1]).trim() };
    }

    const idParam = parsed.searchParams.get('id');
    if (idParam) {
      return { valid: true, token: idParam.trim() };
    }

    return { valid: false, error: 'QR code does not contain a recognized e-waste tracking path.' };
  } catch {
    return { valid: false, error: 'Scanned content is not a recognized e-waste tracking token or URL.' };
  }
}

export function QrScannerModal({ isOpen, onClose, onScanSuccess }) {
  const [scannerState, setScannerState] = useState('idle'); // 'idle' | 'starting' | 'scanning' | 'error' | 'success'
  const [errorMessage, setErrorMessage] = useState(null);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState(null);
  const scannerRef = useRef(null);
  const containerId = 'qr-interactive-reader';

  // Stop camera cleanly when modal closes or unmounts
  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.warn('Scanner stop warning:', err);
      }
      scannerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopScanner();
      setScannerState('idle');
      setErrorMessage(null);
      setManualError(null);
    }
    return () => {
      stopScanner();
    };
  }, [isOpen]);

  const startCameraScanner = async () => {
    setErrorMessage(null);
    setScannerState('starting');

    try {
      // Ensure any existing instance is cleaned up
      await stopScanner();

      // Check camera permission availability
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser or requires HTTPS.');
      }

      const html5QrCode = new Html5Qrcode(containerId);
      scannerRef.current = html5QrCode;

      const config = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      };

      await html5QrCode.start(
        { facingMode: 'environment' }, // Prefer rear camera on mobile devices
        config,
        async (decodedText) => {
          // Validate decoded text against malicious URLs
          const validation = validateScannedQrText(decodedText);
          if (!validation.valid) {
            setErrorMessage(validation.error || 'Invalid or untrusted QR code.');
            return;
          }

          setScannerState('success');
          await stopScanner();
          onScanSuccess(validation.token);
        },
        () => {
          // Frame scan error - safe to ignore frame-by-frame parse misses
        }
      );

      setScannerState('scanning');
    } catch (err) {
      console.error('Camera access error:', err);
      let friendlyError = 'Failed to access camera.';
      if (err.name === 'NotAllowedError' || err.message?.includes('Permission denied')) {
        friendlyError = 'Camera permission was denied. Please allow camera access in your browser settings to scan QR labels.';
      } else if (err.name === 'NotFoundError' || err.message?.includes('device not found')) {
        friendlyError = 'No camera hardware found on this device.';
      } else if (err.message?.includes('HTTPS')) {
        friendlyError = 'Camera access requires a secure connection (HTTPS or localhost).';
      } else if (err.message) {
        friendlyError = err.message;
      }
      setErrorMessage(friendlyError);
      setScannerState('error');
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    setManualError(null);
    if (!manualCode.trim()) {
      setManualError('Please enter a tracking code or token.');
      return;
    }
    const validation = validateScannedQrText(manualCode.trim());
    if (!validation.valid) {
      setManualError(validation.error || 'Invalid tracking code format.');
      return;
    }
    stopScanner();
    onScanSuccess(validation.token);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[#087F8C] text-[#9EDDE3] border border-[#087F8C]/20">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Scan E-Waste QR Label</h3>
              <p className="text-xs text-slate-400">Scan physical device label or enter token manually</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover hover:bg-[#F8FAFC] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Camera Viewfinder Area */}
          <div className="relative rounded-xl border-2 border-dashed border-slate-200 bg-slate-950 min-h-[280px] flex flex-col items-center justify-center overflow-hidden">
            {/* HTML5 QR Container */}
            <div id={containerId} className="w-full h-full min-h-[280px]" />

            {/* Overlays according to state */}
            {scannerState === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95 z-10 space-y-3">
                <div className="w-16 h-16 rounded-full bg-[#087F8C] border border-[#087F8C]/20 flex items-center justify-center text-[#9EDDE3]">
                  <Camera className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Camera Access Required</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    To scan an e-waste QR label, please grant camera permission when prompted. On mobile devices, the rear camera will be preferred.
                  </p>
                </div>
                <Button
                  onClick={startCameraScanner}
                  variant="gradient"
                  size="sm"
                  className="gap-2 font-semibold shadow-md shadow-[#087F8C]"
                >
                  <Camera className="h-4 w-4" />
                  <span>Start QR Scanner</span>
                </Button>
              </div>
            )}

            {scannerState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90 z-10 space-y-3">
                <RefreshCw className="h-8 w-8 text-[#9EDDE3] animate-spin" />
                <p className="text-xs text-slate-300 font-medium">Initializing camera stream...</p>
              </div>
            )}

            {scannerState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95 z-10 space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                  <VideoOff className="h-6 w-6" />
                </div>
                <p className="text-xs text-rose-300 font-medium max-w-xs">{errorMessage}</p>
                <Button
                  onClick={startCameraScanner}
                  variant="outline"
                  size="sm"
                  className="gap-1.5 border-slate-200 text-slate-300 hover"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Try Again</span>
                </Button>
              </div>
            )}

            {scannerState === 'success' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95 z-10 space-y-2">
                <CheckCircle2 className="h-10 w-10 text-[#9EDDE3] animate-bounce" />
                <p className="text-sm font-bold text-white">QR Code Verified!</p>
                <p className="text-xs text-slate-400">Navigating to public journey ledger...</p>
              </div>
            )}
          </div>

          {/* Scanner Controls while scanning */}
          {scannerState === 'scanning' && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-[#087F8C] border border-[#087F8C]/20 text-[#E4F1F2] text-xs">
              <span className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#9EDDE3] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#087F8C]"></span>
                </span>
                <span>Camera active. Align QR code inside viewfinder.</span>
              </span>
              <Button
                onClick={stopScanner}
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-slate-300 hover"
              >
                Stop Camera
              </Button>
            </div>
          )}

          {/* Security & Anti-Phishing Guidance */}
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-200 text-[11px] text-slate-400 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-300">Security Invariant: </span>
              This scanner strictly validates decoded links. Malicious external URLs or phishing redirects are automatically blocked.
            </div>
          </div>

          {/* Manual Entry Divider */}
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200"></div>
            <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              Or Enter Identifier Manually
            </span>
            <div className="flex-grow border-t border-slate-200"></div>
          </div>

          {/* Manual Tracking Code Form */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => {
                  setManualCode(e.target.value);
                  setManualError(null);
                }}
                placeholder="Tracking code or public token"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg bg-slate-950 border border-slate-200 text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-[#087F8C]"
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="border-slate-200 text-slate-200 hover gap-1.5"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Track</span>
              </Button>
            </div>
            {manualError && (
              <p className="text-[11px] text-rose-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>{manualError}</span>
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
