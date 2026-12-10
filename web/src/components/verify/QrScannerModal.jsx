import { useEffect, useRef, useState } from 'react';
import { Camera, Upload } from 'lucide-react';
import { Modal } from '../ui/index.js';

const safeDecode = (segment) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

export const extractVerifyIdentifier = (raw) => {
  const value = String(raw || '').trim();
  const match = value.match(/\/verify\/([^?#]+)/i);
  return match ? safeDecode(match[1].replace(/\/+$/, '')) : value;
};

/** Camera + uploaded image QR scanner powered by the browser BarcodeDetector API. */
export default function QrScannerModal({ open, onClose, onDetected }) {
  const videoRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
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
              onDetectedRef.current?.(extractVerifyIdentifier(codes[0].rawValue));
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
  }, [open, supported]);

  const scanImage = async (file) => {
    if (!file || !supported) return;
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
      onDetected(extractVerifyIdentifier(codes[0].rawValue));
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
            <video ref={videoRef} playsInline muted aria-label="Certificate QR code camera preview" className="h-56 w-full object-cover" />
            {!cameraActive && !scanError && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-white/80">
                <Camera className="h-4 w-4" /> Starting camera…
              </div>
            )}
          </div>
          {scanError && <p role="alert" className="text-[12px] text-rose-600 dark:text-rose-300">{scanError}</p>}
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-ink-200 bg-surface-2 px-3 py-2 text-[12px] font-semibold text-ink-800 hover:border-brand-400/50 focus-within:ring-2 focus-within:ring-brand-500/40">
            <Upload className="h-3.5 w-3.5" /> Or upload QR image
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { scanImage(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
      )}
    </Modal>
  );
}
