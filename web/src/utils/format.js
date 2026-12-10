export const formatDate = (value, withTime = false) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
  });
};

export const relativeTime = (value) => {
  if (!value) return '—';
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(value);
};

export const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
};

export const STATUS_STYLES = {
  DRAFT: 'bg-ink-100/80 text-ink-600 border-ink-200',
  PENDING: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  APPROVED: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  REJECTED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  CANCELLED: 'bg-ink-100/80 text-ink-500 border-ink-200',
  VALID: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  REVOKED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  NOT_FOUND: 'bg-ink-100/80 text-ink-600 border-ink-200',
  TAMPERED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  BAD_SIGNATURE: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  EXPIRED: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
};

export const RISK_STYLES = {
  LOW: { chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30', dot: 'bg-emerald-500' },
  MEDIUM: { chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30', dot: 'bg-amber-500' },
  HIGH: { chip: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30', dot: 'bg-rose-500' },
  null: { chip: 'bg-ink-100/80 text-ink-600 border-ink-200', dot: 'bg-ink-400' }
};

export const DEPARTMENTS = [
  'Computer Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical Engineering',
  'Electronics & Telecommunication',
  'Information Technology'
];

export const titleCase = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
