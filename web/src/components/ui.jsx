import { useEffect, useId, useRef, useState } from 'react';
import {
  Loader2, X, Inbox, Sparkles, Cloud, Cpu, Search, Download,
  Sun, Moon, Monitor, ShieldCheck, AlertTriangle
} from 'lucide-react';
import { STATUS_STYLES, RISK_STYLES, titleCase } from '../lib/format.js';
import { useTheme } from '../lib/theme.jsx';

const VARIANTS = {
  primary: 'brand-gradient text-white shadow-glow hover:brightness-110 border border-brand-400/30',
  secondary: 'border border-ink-200 bg-surface/80 text-ink-800 backdrop-blur hover:border-brand-400/50 hover:bg-surface',
  ghost: 'text-ink-600 hover:bg-brand-500/10 hover:text-brand-600 dark:hover:text-brand-300',
  danger: 'bg-error text-white shadow-[0_10px_26px_-12px_rgba(239,68,68,0.65)] hover:brightness-110',
  success: 'bg-success text-white shadow-[0_10px_26px_-12px_rgba(22,163,74,0.65)] hover:brightness-110',
  subtle: 'border border-brand-500/25 bg-brand-500/10 text-brand-600 dark:text-brand-300 hover:bg-brand-500/20'
};

const SIZES = {
  sm: 'h-9 px-3 text-[12.5px] gap-1.5 rounded-xl',
  md: 'h-10 px-4 text-[13.5px] gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl'
};

export const Button = ({ variant = 'primary', size = 'md', loading, icon: Icon, children, className = '', ...props }) => (
  <button
    className={`inline-flex items-center justify-center font-semibold transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    disabled={loading || props.disabled}
    {...props}
  >
    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
    {children}
  </button>
);

export const BrandMark = ({ light = false, subtitle = 'Cryptographic Trust' }) => (
  <div className="flex items-center gap-2.5">
    <div
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
        light
          ? 'bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30 backdrop-blur'
          : 'brand-gradient text-white shadow-glow-sm ring-1 ring-brand-400/30'
      }`}
    >
      <ShieldCheck className="h-[18px] w-[18px]" />
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-surface" />
    </div>
    <div className="leading-tight">
      <p className={`font-display text-[15.5px] font-bold tracking-tight ${light ? 'text-white' : 'text-ink-950'}`}>
        CertiVerify
      </p>
      {subtitle && (
        <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${light ? 'text-emerald-200/70' : 'text-ink-500'}`}>
          {subtitle}
        </p>
      )}
    </div>
  </div>
);

export const ThemeToggle = ({ compact = true, className = '' }) => {
  const { mode, resolved, setMode, toggle } = useTheme();

  if (compact) {
    const label = resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-ink-200 bg-surface/75 text-ink-600 backdrop-blur transition-colors hover:border-brand-400/50 hover:text-brand-600 dark:hover:text-brand-300 ${className}`}
      >
        {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    );
  }

  const options = [
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon }
  ];

  return (
    <div role="group" aria-label="Theme preference" className={`inline-flex rounded-xl border border-ink-200 bg-surface-2/80 p-1 ${className}`}>
      {options.map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setMode(opt.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
              active ? 'brand-gradient text-white shadow-sm' : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            <opt.icon className="h-3.5 w-3.5" />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

export const Field = ({ label, htmlFor, errorId, hint, error, required, children, className = '' }) => (
  <div className={className}>
    {label && (
      <label htmlFor={htmlFor} className="label">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
    )}
    {children}
    {hint && !error && <p className="mt-1.5 text-[11.5px] text-ink-500">{hint}</p>}
    {error && <p id={errorId} className="mt-1.5 text-[11.5px] font-medium text-rose-500">{error}</p>}
  </div>
);

export const Input = ({ error, className = '', ...props }) => (
  <input className={`field ${error ? 'field-error' : ''} ${className}`} {...props} />
);

export const SearchInput = ({ className = 'mb-4 max-w-md', ...props }) => (
  <div className={`relative ${className}`}>
    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
    <Input className="pl-10" {...props} />
  </div>
);

export const Textarea = ({ error, className = '', rows = 3, ...props }) => (
  <textarea rows={rows} className={`field resize-y ${error ? 'field-error' : ''} ${className}`} {...props} />
);

export const Select = ({ error, className = '', children, ...props }) => (
  <select className={`field cursor-pointer ${error ? 'field-error' : ''} ${className}`} {...props}>
    {children}
  </select>
);

export const Card = ({ className = '', children, cyber = false, ...props }) => (
  <div className={`${cyber ? 'card-cyber' : 'card'} ${className}`} {...props}>{children}</div>
);

export const StatusPill = ({ status, className = '' }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${STATUS_STYLES[status] || STATUS_STYLES.DRAFT} ${className}`}>
    {titleCase(status)}
  </span>
);

export const RiskBadge = ({ level, score, showScore = true }) => {
  const style = RISK_STYLES[level] || RISK_STYLES.null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot} ${level === 'HIGH' ? 'animate-pulse' : ''}`} />
      {level ? titleCase(level) : 'Not analysed'}
      {showScore && typeof score === 'number' && <span className="font-mono opacity-80">· {score}</span>}
    </span>
  );
};

export const AIBadge = ({ source = 'local', className = '' }) => {
  const cloud = source === 'cloud';
  const Icon = cloud ? Cloud : Cpu;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300 ${className}`}>
      <Icon className="h-2.5 w-2.5" /> {cloud ? 'Cloud AI' : 'Local AI'}
    </span>
  );
};

export const Spinner = ({ className = '' }) => <Loader2 className={`h-4 w-4 animate-spin text-brand-500 ${className}`} />;

export const UserAvatar = ({ user, photoUrl, size = 'sm', decorative = false, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const sizes = {
    sm: 'h-9 w-9 rounded-xl text-[11.5px]',
    md: 'h-11 w-11 rounded-xl text-xs',
    lg: 'h-20 w-20 rounded-2xl text-lg',
    xl: 'h-24 w-24 rounded-2xl text-xl'
  };

  const displayName = user?.fullName || user?.username || 'U';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || 'U';

  return (
    <div
      aria-hidden={decorative || undefined}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-bold ${sizes[size]} ${className}`}
    >
      {photoUrl && !imgFailed ? (
        <img
          src={photoUrl}
          alt={decorative ? '' : `${displayName} profile photo`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
};

export const Skeleton = ({ className = '' }) => (
  <div className={`shimmer rounded-2xl border border-ink-200/50 bg-surface/40 ${className}`} />
);

export const EmptyState = ({ icon: Icon = Inbox, title, description, action }) => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-glass border border-dashed border-ink-300/80 bg-surface/40 px-6 py-14 text-center backdrop-blur">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-ink-200/80 bg-surface/80 text-brand-500 shadow-soft">
      <Icon className="h-5 w-5" />
    </div>
    <div>
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-[12.5px] leading-relaxed text-ink-500">{description}</p>}
    </div>
    {action}
  </div>
);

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

  // Light-dismiss fallback for browsers lacking <dialog closedby="any"> (e.g. Safari)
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

export const PageHeader = ({ title, subtitle, actions, eyebrow, children }) => (
  <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="animate-in">
      {eyebrow && (
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-500 dark:text-brand-400">
          {eyebrow}
        </p>
      )}
      <h1 className="text-[24px] font-bold tracking-tight text-ink-950 sm:text-[26px]">{title}</h1>
      {subtitle && <p className="mt-1 text-[13px] text-ink-500">{subtitle}</p>}
      {children}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const AnimatedNumber = ({ value = 0, duration = 800, suffix = '', prefix = '' }) => {
  const [display, setDisplay] = useState(0);
  const frame = useRef(null);

  useEffect(() => {
    const target = Number(value) || 0;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(target);
      return undefined;
    }
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [value, duration]);

  return <span>{prefix}{display.toLocaleString('en-IN')}{suffix}</span>;
};

export const StatCard = ({ label, value, hint, icon: Icon, tone = 'brand', animate = true }) => {
  const tones = {
    brand: 'from-brand-500/25 to-brand-400/5 text-brand-600 dark:text-brand-300',
    emerald: 'from-emerald-500/25 to-emerald-400/5 text-emerald-600 dark:text-emerald-300',
    amber: 'from-amber-500/25 to-amber-400/5 text-amber-600 dark:text-amber-300',
    rose: 'from-rose-500/25 to-rose-400/5 text-rose-600 dark:text-rose-300',
    aqua: 'from-teal-500/25 to-teal-400/5 text-teal-600 dark:text-teal-300'
  };
  return (
    <div className="card card-hover group relative overflow-hidden p-4">
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${tones[tone]} opacity-55 blur-2xl transition-opacity duration-500 group-hover:opacity-90`} />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink-950">
            {animate && typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
          </p>
          {hint && <p className="mt-0.5 text-[11.5px] text-ink-500">{hint}</p>}
        </div>
        {Icon && (
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${tones[tone]} ring-1 ring-ink-200/50`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </div>
  );
};

export const RiskGauge = ({ score = 0, level = 'LOW', size = 96 }) => {
  const radius = size / 2 - 6;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const color = level === 'HIGH' ? '#f43f5e' : level === 'MEDIUM' ? '#f59e0b' : '#10b981';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="6" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.22,1,0.36,1)', filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-bold text-ink-950">{Math.round(score)}</span>
        <span className="text-[9px] font-semibold uppercase tracking-wider text-ink-500">risk</span>
      </div>
    </div>
  );
};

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

export const Reveal = ({ children, delay = 0, className = '' }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${shown ? 'reveal-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
};

export const SectionTitle = ({ icon: Icon = Sparkles, title, hint, action }) => (
  <div className="mb-3 flex items-center justify-between gap-2">
    <div className="flex items-center gap-2">
      <Icon className="h-4 w-4 text-brand-500" />
      <h2 className="text-[13.5px] font-bold text-ink-900">{title}</h2>
      {hint && <span className="text-[11.5px] text-ink-500">· {hint}</span>}
    </div>
    {action}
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
