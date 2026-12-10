import { useEffect, useRef, useState } from 'react';
import { Loader2, Inbox, Sparkles, Cloud, Cpu, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { STATUS_STYLES, RISK_STYLES, titleCase } from '../../utils/format.js';
import { CopyButton } from './ButtonsAndBranding.jsx';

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

export const RiskGauge = ({ score = 0, level = 'LOW', size = 96, dark = false }) => {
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
        <span className={`font-display font-bold ${size <= 56 ? 'text-[11px] leading-none' : 'text-xl'} ${dark ? 'text-white' : 'text-ink-950'}`}>
          {Math.round(score)}
        </span>
        {size > 56 && (
          <span className={`text-[9px] font-semibold uppercase tracking-wider ${dark ? 'text-emerald-200/75' : 'text-ink-500'}`}>risk</span>
        )}
      </div>
    </div>
  );
};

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

const ALERT_TONES = {
  error: {
    box: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    icon: AlertTriangle
  },
  warning: {
    box: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    icon: AlertTriangle
  },
  success: {
    box: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    icon: CheckCircle2
  },
  info: {
    box: 'border-brand-500/30 bg-brand-500/10 text-brand-700 dark:text-brand-300',
    icon: Info
  }
};

export const AlertBanner = ({ tone = 'error', children, className = '', role }) => {
  if (!children) return null;
  const cfg = ALERT_TONES[tone] || ALERT_TONES.error;
  const Icon = cfg.icon;
  const resolvedRole = role ?? (tone === 'error' || tone === 'warning' ? 'alert' : 'status');
  return (
    <div role={resolvedRole} className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${cfg.box} ${className}`}>
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};

export const DetailList = ({ items = [], divided = false, dark = false, className = '' }) => (
  <dl className={`space-y-2 text-[12.5px] ${className}`}>
    {items.map((item, idx) => {
      if (item.divider) {
        return <div key={item.key || `divider-${idx}`} className={`my-2 border-t ${dark ? 'border-white/10' : 'border-ink-200/70'}`} />;
      }
      const displayValue = item.value === 0 ? '0' : (item.value || '—');
      const canCopy = Boolean(item.copy && (item.value === 0 || item.value));
      return (
        <div
          key={item.key ?? `${item.label}-${idx}`}
          className={`flex items-start justify-between gap-3 ${divided ? `border-b pb-1.5 ${dark ? 'border-white/10' : 'border-ink-200/60'}` : ''}`}
        >
          <dt className={`flex shrink-0 items-center gap-2 ${dark ? 'text-emerald-200/75' : 'text-ink-500'}`}>
            {item.icon && <item.icon className={`h-3.5 w-3.5 ${dark ? 'text-emerald-300/70' : 'text-ink-400'}`} />}
            <span>{item.label}</span>
          </dt>
          <dd className="flex min-w-0 items-center justify-end gap-1">
            <span
              className={`${item.truncate ? 'truncate' : 'break-words'} text-right font-medium ${item.mono ? 'font-mono' : ''} ${
                dark ? 'text-white' : 'text-ink-800'
              }`}
            >
              {displayValue}
            </span>
            {canCopy && <CopyButton value={String(item.value)} label={`Copy ${item.label}`} />}
          </dd>
        </div>
      );
    })}
  </dl>
);
