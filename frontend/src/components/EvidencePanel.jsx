import React, { useState, useEffect, useCallback } from 'react';
import { Upload, Download, AlertTriangle, FileText, RefreshCw, CheckCircle2 } from 'lucide-react';
import { Button } from './ui/Button';
import { api } from '../lib/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_BYTES = 10 * 1024 * 1024;

export function EvidencePanel({ ewasteItemId, journeyEventId = null, scope = 'device', canUpload = true }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [tamperWarning, setTamperWarning] = useState(null);

  const loadEvidence = useCallback(async () => {
    if (!ewasteItemId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/evidence/item/${ewasteItemId}`);
      setItems(res.data?.evidence || []);
    } catch (err) {
      setError(err.message || 'Unable to load evidence records.');
    } finally {
      setLoading(false);
    }
  }, [ewasteItemId]);

  useEffect(() => {
    loadEvidence();
  }, [loadEvidence]);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setSuccess(null);
    setTamperWarning(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Unsupported file type. Allowed formats: JPEG, PNG, WebP, or PDF.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      setError('File size must be between 1 byte and 10 MB.');
      return;
    }

    setUploading(true);
    try {
      const contentBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      await api.post('/evidence/upload', {
        ewasteItemId,
        journeyEventId,
        scope,
        originalFilename: file.name,
        mimeType: file.type,
        contentBase64,
        visibility: 'restricted',
      });

      setSuccess(`Uploaded "${file.name}" and stored SHA-256 integrity hash.`);
      await loadEvidence();
    } catch (err) {
      setError(err.message || 'Evidence upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (record) => {
    setError(null);
    setTamperWarning(null);
    try {
      const res = await api.get(`/evidence/${record.id}/download`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = record.original_filename || 'evidence';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      if (err.message?.toLowerCase().includes('hash') || err.message?.toLowerCase().includes('mismatch')) {
        setTamperWarning(`Integrity mismatch detected for "${record.original_filename}". File content does not match the recorded SHA-256 digest.`);
      } else {
        setError(err.message || 'Download denied or unavailable.');
      }
    }
  };

  return (
    <section className="border-t border-[#CBD5E1] pt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-bold text-[#164E57]">
            Protected Evidence Attachments
          </h2>
          <p className="text-xs text-[#64748B]">
            Stored privately off-chain with magic-byte validation and SHA-256 integrity verification (JPEG, PNG, WebP, PDF · max 10 MB).
          </p>
        </div>

        {canUpload && (
          <label className="inline-flex">
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              className="hidden"
              disabled={uploading}
              onChange={handleFileChange}
            />
            <span
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-sm text-xs font-medium text-white bg-[#087F8C] hover:bg-[#164E57] transition-colors cursor-pointer ${
                uploading ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              {uploading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>{uploading ? 'Uploading…' : 'Attach evidence'}</span>
            </span>
          </label>
        )}
      </div>

      {tamperWarning && (
        <div role="alert" className="rounded-sm border border-[#B94C45]/40 bg-[#FBECEB] p-3 text-xs text-[#B94C45] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{tamperWarning}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-sm border border-[#B94C45]/40 bg-[#FBECEB] p-3 text-xs text-[#B94C45]">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-sm border border-[#9ED0D5] bg-[#E4F1F2] p-3 text-xs text-[#164E57] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#087F8C] shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#64748B]">Loading evidence records…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-[#64748B] py-2">
          No evidence attachments recorded for this device yet.
        </p>
      ) : (
        <div className="divide-y divide-[#D6D4CB] border-y border-[#D6D4CB]">
          {items.map((rec) => (
            <div key={rec.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5 min-w-0">
                <FileText className="h-4 w-4 text-[#087F8C] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#1E293B] truncate">{rec.original_filename}</p>
                  <p className="font-mono text-[11px] text-[#64748B] truncate max-w-md">
                    SHA-256: {rec.sha256_hash}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {(rec.size_bytes / 1024).toFixed(1)} KB · {rec.mime_type} · {new Date(rec.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDownload(rec)}
                className="h-7 text-xs gap-1.5 rounded-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
