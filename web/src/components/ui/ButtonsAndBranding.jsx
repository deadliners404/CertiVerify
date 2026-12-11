import { useEffect, useRef, useState } from 'react';
import { Loader2, Sun, Moon, Monitor, ShieldCheck, ArrowLeft, Copy, Check } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';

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

export const Button = ({ variant = 'primary', size = 'md', loading, icon: Icon, children, className = '', disabled, type = 'button', ...props }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center font-semibold transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    disabled={loading || disabled}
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

export const BackButton = ({ onClick, label = 'Back', className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-500 transition-colors hover:text-ink-800 ${className}`}
  >
    <ArrowLeft className="h-3.5 w-3.5" /> {label}
  </button>
);

export const CopyButton = ({ value, label = 'Copy', className = '' }) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-brand-500/10 hover:text-ink-900 ${className}`}
      aria-label={label}
      title={label}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};
