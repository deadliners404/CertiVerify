import { useEffect, useId, useRef, useState } from 'react';
import { X, Download, AlertTriangle } from 'lucide-react';
import { Button } from './ButtonsAndBranding.jsx';
import { Spinner } from './FeedbackAndStats.jsx';

export const Modal = ({ open, onClose, title, description, children, footer, size = 'md', dismissable = true }) => {
  const dialogRef = useRef(null);
  const headingId = useId();
  const widths = { sm: 'sm:w-[28rem]', md: 'sm:w-[34rem]', lg: 'sm:w-[44rem]', xl: 'sm:w-[56rem]' };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dismissable || ('closedBy' in HTMLDialogElement.prototype)) return undefined;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e) => { pressedOutside = isOutside(e); };
    const onUp = (e) => { if (pressedOutside && isOutside(e)) onClose?.(); };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [dismissable, onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      closedby={dismissable ? 'any' : 'none'}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose?.();
      }}
      onClose={() => onClose?.()}
      className={`animate-scale-in w-[calc(100vw-1.5rem)] ${widths[size]} max-w-none overflow-visible`}
    >
      <div className="card w-full overflow-hidden bg-surface/95 shadow-lift">
        <div className="flex items-start justify-between gap-4 border-b border-ink-200/70 px-5 py-4">
          <div>
            <h1 id={headingId} className="text-[15.5px] font-bold text-ink-950">{title}</h1>
            {description && <p className="mt-0.5 text-[12px] text-ink-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!dismissable}
            className="rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[68dvh] overflow-y-auto px-5 py-4 scrollbar-thin">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-200/70 bg-surface-2/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
};

export const ConfirmModal = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  dismissable = true,
  children
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    description={description}
    size="sm"
    dismissable={dismissable}
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={!dismissable} autoFocus>{cancelLabel}</Button>
        <Button variant={variant} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
      </>
    }
  >
    {children || (
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-[12.5px] text-ink-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <p>This action is logged in the institutional audit trail.</p>
      </div>
    )}
  </Modal>
);

export const Table = ({ head, children, className = '', label = 'Data table' }) => (
  <div className={`card overflow-hidden ${className}`}>
    <div tabIndex={0} role="region" aria-label={label} className="table-region overflow-x-auto scrollbar-thin">
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left">
        <thead className="sticky top-0 z-10">
          <tr className="bg-surface-2/95 backdrop-blur">
            {head.map((h) => (
              <th key={h} scope="col" className="border-b border-ink-200/80 px-4 py-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink-500">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-200/60">{children}</tbody>
      </table>
    </div>
  </div>
);

export const AttachmentModal = ({ file, src, onClose }) => (
  <Modal open={Boolean(file)} onClose={onClose} title={file?.originalName} size="xl">
    {file && (
      file.contentType?.startsWith('image/') ? (
        <img src={src} alt={file.originalName} className="w-full rounded-xl" />
      ) : (
        <iframe title={file.originalName} src={src} className="h-[60dvh] w-full rounded-xl border border-ink-200" />
      )
    )}
  </Modal>
);

export const PdfModal = ({ open, title = 'Certificate preview', fetchPdf, downloadName = 'document.pdf', onClose }) => {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fetchRef = useRef(fetchPdf);
  fetchRef.current = fetchPdf;

  useEffect(() => {
    if (!open || !fetchRef.current) return undefined;
    let revoked = false;
    let objectUrl = '';
    setLoading(true);
    setError('');
    setUrl('');

    fetchRef.current()
      .then((blob) => {
        if (revoked) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => {
        if (!revoked) setError(err.message || 'Could not load PDF preview.');
      })
      .finally(() => {
        if (!revoked) setLoading(false);
      });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, downloadName]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {url && (
            <a href={url} download={downloadName}>
              <Button icon={Download}>Download PDF</Button>
            </a>
          )}
        </>
      }
    >
      {loading && (
        <div className="flex h-[55dvh] items-center justify-center gap-2 text-[13px] text-ink-500">
          <Spinner /> Rendering PDF…
        </div>
      )}
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-[12.5px] text-rose-600 dark:text-rose-300">{error}</p>}
      {url && <iframe title={title} src={url} className="h-[62dvh] w-full rounded-xl border border-ink-200 bg-white" />}
    </Modal>
  );
};
