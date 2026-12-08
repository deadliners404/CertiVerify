import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShieldCheck, ShieldAlert, ShieldX, Search, Copy, Check, Calendar,
  Fingerprint, Lock, FileText, Clock, User, Building2, ScanLine, QrCode, Camera,
  Upload, FileCheck2, FileX2, Loader2, Link2, MinusCircle
} from 'lucide-react';
import api from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PublicLayout from '../components/PublicLayout.jsx';
import { Button, Card, Input, Modal, Skeleton, StatusPill } from '../components/ui.jsx';
import VerifyExplanation from '../components/VerifyExplanation.jsx';

const STATE = {
  VALID: { icon: ShieldCheck, label: 'Authentic certificate', tint: 'from-emerald-500/15 to-teal-500/5', text: 'text-emerald-700 dark:text-emerald-300', ring: 'border-emerald-500/30' },
  REVOKED: { icon: ShieldX, label: 'Revoked certificate', tint: 'from-rose-500/15 to-pink-500/5', text: 'text-rose-700 dark:text-rose-300', ring: 'border-rose-500/30' },
  TAMPERED: { icon: ShieldAlert, label: 'Integrity mismatch', tint: 'from-rose-500/15 to-pink-500/5', text: 'text-rose-700 dark:text-rose-300', ring: 'border-rose-500/30' },
  BAD_SIGNATURE: { icon: ShieldAlert, label: 'Signature invalid', tint: 'from-rose-500/15 to-pink-500/5', text: 'text-rose-700 dark:text-rose-300', ring: 'border-rose-500/30' },
  EXPIRED: { icon: Clock, label: 'Past validity date', tint: 'from-amber-500/15 to-orange-500/5', text: 'text-amber-700 dark:text-amber-300', ring: 'border-amber-500/30' },
  NOT_FOUND: { icon: ShieldAlert, label: 'No match found', tint: 'from-ink-200/40 to-transparent', text: 'text-ink-800', ring: 'border-ink-200' }
};

const CopyButton = ({ value, label = 'Copy' }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      className="rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-brand-500/10 hover:text-ink-900"
      aria-label={label}
      title={label}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};

const extractIdentifier = (raw) => {
  const value = String(raw || '').trim();
  const match = value.match(/\/verify\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : value;
};

const QrScannerModal = ({ open, onClose, onDetected }) => {
  const videoRef = useRef(null);
  const [scanError, setScanError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => {
    if (!open || !supported) return undefined;
    let stream = null;
    let timer = null;
    let cancelled = false;

    const startCamera = async () => {
      try {
        setScanError('');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        timer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length && codes[0].rawValue) {
              onDetected(extractIdentifier(codes[0].rawValue));
            }
          } catch {
            /* ignore single-frame errors */
          }
        }, 350);
      } catch {
        setScanError('Camera access was blocked or unavailable. Upload a QR image below instead.');
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      setCameraActive(false);
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, supported, onDetected]);

  const scanImage = async (file) => {
    if (!file) return;
    if (!supported) {
      setScanError('This browser does not support built-in QR detection. Use Chrome or Edge, or type the document number.');
      return;
    }
    setScanError('');
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      bitmap.close?.();
      if (!codes.length || !codes[0].rawValue) {
        setScanError('No QR code found in that image.');
        return;
      }
      onDetected(extractIdentifier(codes[0].rawValue));
    } catch {
      setScanError('Could not read a QR code from that image.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Scan certificate QR code" description="Point your camera at the QR code on the certificate or upload an image.">
      {!supported ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[12.5px] text-amber-700 dark:text-amber-300">
          Built-in QR scanning requires a Chromium-based browser (Chrome, Edge, Android Chrome). Enter the document number manually or upload the PDF instead.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-ink-200 bg-ink-950">
            <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
            {!cameraActive && !scanError && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-white/80">
                <Camera className="h-4 w-4" /> Starting camera…
              </div>
            )}
          </div>
          {scanError && <p className="text-[12px] text-rose-600 dark:text-rose-300">{scanError}</p>}
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-ink-200 bg-surface-2 px-3 py-2 text-[12px] font-semibold text-ink-800 hover:border-brand-400/50">
            <Upload className="h-3.5 w-3.5" /> Or upload QR image
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { scanImage(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
      )}
    </Modal>
  );
};

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export default function Verify() {
  const params = useParams();
  const rawParam = params['*'] ?? params.identifier ?? '';
  const identifier = safeDecode(rawParam).replace(/^\/+|\/+$/g, '');
  const navigate = useNavigate();
  const [query, setQuery] = useState(identifier || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [fileState, setFileState] = useState({ busy: false, result: null, error: '', name: '' });

  useEffect(() => {
    if (!identifier) {
      setResult(null);
      return;
    }
    setQuery(identifier);
    setLoading(true);
    setError('');
    api
      .get(`/public/verify/${encodeURIComponent(identifier)}`)
      .then(setResult)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [identifier]);

  const submit = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/verify/${encodeURIComponent(query.trim())}`);
  };

  const state = result ? STATE[result.status] || STATE.NOT_FOUND : null;
  const Icon = state?.icon;

  const checkFile = async (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setFileState({
        busy: false,
        result: null,
        error: 'PDF must be 4 MB or smaller for online verification. Verify by document number instead.',
        name: file.name
      });
      return;
    }
    setFileState({ busy: true, result: null, error: '', name: file.name });
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await api.upload('/public/verify-file', body);
      setFileState({ busy: false, result: res, error: '', name: file.name });
    } catch (err) {
      setFileState({ busy: false, result: null, error: err.message, name: file.name });
    }
  };

  return (
    <PublicLayout>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="animate-fade-up text-center">
          <span className="chip">
            <ScanLine className="h-3 w-3" /> Public verification portal
          </span>
          <h1 className="mt-4 font-display text-[30px] font-bold tracking-tight text-ink-950 sm:text-[34px]">
            Verify an institutional certificate
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-[13.5px] leading-relaxed text-ink-500">
            Look up a document by its reference number or QR code, or upload the exact PDF file to check its SHA-256 fingerprint against the register.
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
          <Card className="p-5">
            <p className="text-[12px] font-bold uppercase tracking-wider text-ink-500">By number or QR token</p>
            <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="CHAR/2026/0001 or token"
                  className="h-11 pl-10 font-mono text-[12.5px]"
                  aria-label="Document number or token"
                />
              </div>
              <Button type="submit" size="lg" className="h-11" icon={ShieldCheck}>Verify</Button>
              <Button type="button" size="lg" variant="secondary" className="h-11" icon={QrCode} onClick={() => setScanOpen(true)}>
                Scan QR
              </Button>
            </form>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-500">
              <span>
                Sample:{' '}
                <Link to="/verify/CHAR%2F2026%2F0001" className="font-mono font-semibold text-brand-600 hover:underline dark:text-brand-300">
                  CHAR/2026/0001
                </Link>
              </span>
              <Link to="/transparency" className="inline-flex items-center gap-1 font-semibold text-ink-600 hover:text-brand-600 dark:hover:text-brand-300">
                <Link2 className="h-3.5 w-3.5 text-brand-500" /> Public key & ledger
              </Link>
            </div>
          </Card>

          <Card className="p-5">
            <p className="text-[12px] font-bold uppercase tracking-wider text-ink-500">Exact PDF file check</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-500">
              Hashes the uploaded PDF and checks it against issued file digests.
            </p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-ink-200 bg-surface-2 px-3 py-2 text-[12px] font-semibold text-ink-800 transition-colors hover:border-brand-400/50">
              <Upload className="h-3.5 w-3.5 text-brand-500" />
              <span className="max-w-[180px] truncate">{fileState.name || 'Choose PDF file'}</span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => { checkFile(e.target.files?.[0]); e.target.value = ''; }}
              />
            </label>

            {fileState.busy && (
              <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-ink-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Hashing file…
              </p>
            )}
            {fileState.error && <p className="mt-2.5 text-[11.5px] text-rose-600 dark:text-rose-300">{fileState.error}</p>}
            {fileState.result?.matched && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11.5px] text-emerald-700 dark:text-emerald-300">
                <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">Exact issued file matched</p>
                  <p className="opacity-85">
                    {fileState.result.document?.documentNumber} · PAdES {fileState.result.signatureIntact ? 'embedded' : 'not embedded'}
                  </p>
                </div>
              </div>
            )}
            {fileState.result && !fileState.result.matched && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11.5px] text-rose-700 dark:text-rose-300">
                <FileX2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">File digest not in register</p>
                  <p className="opacity-85">{fileState.result.message}</p>
                </div>
              </div>
            )}
          </Card>
        </div>

        <QrScannerModal
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          onDetected={(id) => {
            setScanOpen(false);
            if (id) navigate(`/verify/${encodeURIComponent(id)}`);
          }}
        />

        <div className="mt-7">
          {loading && <Skeleton className="h-64" />}

          {!loading && error && (
            <Card className="border-amber-500/30 bg-amber-500/10 p-5 text-[13px] text-amber-800 dark:text-amber-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">Verification unavailable</span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10.5px] font-bold">UNKNOWN</span>
              </div>
              <p className="mt-1 opacity-90">{error}</p>
            </Card>
          )}

          {!loading && result && (
            <div className="animate-in space-y-4">
              <Card className={`overflow-hidden ${state.ring}`}>
                <div className={`flex items-start gap-3.5 border-b border-ink-200/70 bg-gradient-to-r ${state.tint} px-5 py-4`}>
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ink-200/60 bg-surface/85 ${state.text}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`font-display text-[17px] font-bold ${state.text}`}>{state.label}</h2>
                      <StatusPill status={result.status} />
                      {result.status !== 'VALID' && result.status !== 'NOT_FOUND' && (
                        <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                          INVALID
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">{result.message}</p>
                  </div>
                </div>

                {result.status === 'REVOKED' && (
                  <div className="border-b border-ink-200/70 bg-rose-500/5 px-5 py-4">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">Revocation record</p>
                    <p className="mt-1 text-[13px] font-medium text-ink-900">{result.revocationReason}</p>
                    <p className="mt-1 text-[11.5px] text-ink-500">
                      Revoked on {formatDate(result.revokedAt, true)} by {result.revokedByName || 'the institution'}
                    </p>
                  </div>
                )}

                {result.documentNumber && (
                  <div className="divide-y divide-ink-200/60">
                    <Row icon={FileText} label="Document type" value={result.documentTypeName} />
                    <Row icon={Fingerprint} label="Document number" value={result.documentNumber} mono copy />
                    <Row icon={User} label="Student name" value={result.student?.fullName} />
                    <Row icon={Building2} label="Department" value={result.student?.department} />
                    <Row icon={FileText} label="Enrollment number" value={result.student?.enrollmentNo} mono />
                    <Row icon={Calendar} label="Date of issue" value={formatDate(result.issueDate)} />
                    {result.expiresAt && <Row icon={Clock} label="Valid until" value={formatDate(result.expiresAt)} />}
                  </div>
                )}
              </Card>

              {result.documentNumber && <VerifyExplanation identifier={identifier} />}

              {result.documentNumber && (
                <Card className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-500">Cryptographic checks</p>
                    <span className="font-mono text-[11px] text-ink-500">
                      {result.signatureAlgorithm || 'RSA-SHA256'}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <CheckRow label="Integrity digest (SHA-256)" value={result.integrityVerified} />
                    <CheckRow label="Digital signature (RSA)" value={result.signatureVerified} />
                    <CheckRow label="PDF signature (PAdES)" value={result.pdfSigned === true ? true : result.pdfSigned === false ? false : null} />
                    <CheckRow label="Append-only chain" value={result.chainVerified} />
                  </div>
                  {result.documentHash && (
                    <div className="mt-3 space-y-2 rounded-xl border border-ink-200/70 bg-surface-2/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Snapshot SHA-256 digest</p>
                        <CopyButton value={result.documentHash} label="Copy SHA-256 digest" />
                      </div>
                      <p className="break-all font-mono text-[11px] leading-relaxed text-ink-700">{result.documentHash}</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[10.5px] font-mono text-ink-500">
                        {result.signingKeyFingerprint && <span>Key: {result.signingKeyFingerprint.slice(0, 20)}…</span>}
                        {result.chainIndex && <span>Ledger entry: #{result.chainIndex}</span>}
                        {result.pdfSha256 && <span>PDF SHA-256: {result.pdfSha256.slice(0, 16)}…</span>}
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </div>
          )}

          {!loading && !result && !error && (
            <Card className="border-dashed p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-ink-200 bg-surface-2 text-brand-500">
                <Lock className="h-5 w-5" />
              </div>
              <p className="mt-3 text-[13.5px] font-semibold text-ink-900">Ready to verify</p>
              <p className="mx-auto mt-1 max-w-sm text-[12.5px] leading-relaxed text-ink-500">
                Enter a document number, scan a certificate QR code, or upload a PDF file above to run cryptographic checks.
              </p>
            </Card>
          )}
        </div>
      </main>
    </PublicLayout>
  );
}

const Row = ({ icon: Icon, label, value, mono, copy }) => (
  <div className="flex items-center justify-between gap-3 px-5 py-3">
    <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink-500">
      <Icon className="h-3.5 w-3.5 text-ink-400" /> {label}
    </span>
    <span className="flex items-center gap-1">
      <span className={`text-right text-[12.5px] font-semibold text-ink-900 ${mono ? 'font-mono text-[12px]' : ''}`}>{value || '—'}</span>
      {copy && value && <CopyButton value={value} label={`Copy ${label}`} />}
    </span>
  </div>
);

const CheckRow = ({ label, value }) => {
  const ok = value === true;
  const failed = value === false;
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
        ok
          ? 'border-emerald-500/30 bg-emerald-500/10'
          : failed
            ? 'border-rose-500/30 bg-rose-500/10'
            : 'border-ink-200 bg-surface-2/70'
      }`}
    >
      <span className="text-[12px] font-medium text-ink-700">{label}</span>
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
          ok
            ? 'text-emerald-700 dark:text-emerald-300'
            : failed
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-ink-500'
        }`}
      >
        {ok ? <Check className="h-3.5 w-3.5" /> : failed ? <ShieldAlert className="h-3.5 w-3.5" /> : <MinusCircle className="h-3.5 w-3.5" />}
        {ok ? 'Verified' : failed ? 'Failed' : 'Not available'}
      </span>
    </div>
  );
};
