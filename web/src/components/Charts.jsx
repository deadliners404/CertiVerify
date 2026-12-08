import { useId, useState } from 'react';

const formatMonth = (ym) => {
  if (!ym) return '';
  const [year, month] = String(ym).split('-');
  const d = new Date(Number(year), Number(month) - 1, 1);
  return Number.isNaN(d.getTime())
    ? ym
    : d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

/**
 * Interactive accessible SVG ring/donut chart with dynamic center readout
 * and tabular legend. Works identically across light and dark themes.
 */
export function DonutChart({ title, segments = [], centerLabel = 'Total', emptyText = 'No data yet.' }) {
  const titleId = useId();
  const [activeKey, setActiveKey] = useState(null);

  const visible = segments.filter((s) => s.value > 0);
  const total = visible.reduce((sum, s) => sum + s.value, 0);
  const active = visible.find((s) => s.key === activeKey) || null;

  if (total === 0) {
    return <p className="py-6 text-center text-[12.5px] text-ink-500">{emptyText}</p>;
  }

  const size = 164;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const arcs = visible.map((seg) => {
    const fraction = seg.value / total;
    const dash = Math.max(0, fraction * circumference);
    const currentOffset = offset;
    offset += dash;
    return { ...seg, dash, dashOffset: -currentOffset, pct: Math.round(fraction * 1000) / 10 };
  });

  return (
    <figure className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-labelledby={titleId}
          className="-rotate-90 overflow-visible"
        >
          <title id={titleId}>{`${title}: ${arcs.map((a) => `${a.label} ${a.value}`).join(', ')}`}</title>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-ink-200/45"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => {
            const isHighlighted = !active || active.key === arc.key;
            return (
              <circle
                key={arc.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={active?.key === arc.key ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${arc.dash} ${circumference}`}
                strokeDashoffset={arc.dashOffset}
                strokeLinecap="butt"
                opacity={isHighlighted ? 1 : 0.35}
                className="cursor-pointer transition-all duration-300"
                onMouseEnter={() => setActiveKey(arc.key)}
                onMouseLeave={() => setActiveKey(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="font-display text-2xl font-bold leading-none text-ink-950">
            {active ? active.value : total}
          </span>
          <span className="mt-1 max-w-[96px] truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500">
            {active ? `${active.pct}% · ${active.label}` : centerLabel}
          </span>
        </div>
      </div>

      <figcaption className="w-full min-w-0 flex-1 space-y-1.5">
        {arcs.map((arc) => (
          <button
            key={arc.key}
            type="button"
            onMouseEnter={() => setActiveKey(arc.key)}
            onMouseLeave={() => setActiveKey(null)}
            onFocus={() => setActiveKey(arc.key)}
            onBlur={() => setActiveKey(null)}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[12px] transition-colors ${
              active?.key === arc.key
                ? 'border-brand-400/50 bg-brand-500/10'
                : 'border-ink-200/60 bg-surface-2/60 hover:border-brand-400/35'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: arc.color }} />
              <span className="truncate font-medium text-ink-800">{arc.label}</span>
            </span>
            <span className="shrink-0 font-mono text-[11.5px] font-semibold text-ink-950">
              {arc.value} <span className="text-ink-400">({arc.pct}%)</span>
            </span>
          </button>
        ))}
      </figcaption>
    </figure>
  );
}

/**
 * Dual-series monthly column & trend graph comparing Applications vs Issued Certificates.
 */
export function TrendBarChart({ data = [], title = 'Monthly activity trend', emptyText = 'No monthly records yet.' }) {
  const titleId = useId();
  const [hovered, setHovered] = useState(null);

  if (!data.length) {
    return <p className="py-10 text-center text-[12.5px] text-ink-500">{emptyText}</p>;
  }

  const slices = data.slice(-8);
  const rawMax = Math.max(1, ...slices.flatMap((d) => [d.applications || 0, d.issued || 0]));
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const maxY = step * 4;

  const width = 520;
  const height = 215;
  const pad = { top: 18, right: 16, bottom: 30, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const groupW = plotW / slices.length;
  const barW = Math.min(20, Math.max(10, groupW * 0.28));

  const yPos = (val) => pad.top + plotH - (val / maxY) * plotH;
  const linePoints = slices
    .map((d, i) => `${pad.left + groupW * i + groupW / 2 + 2 + barW / 2},${yPos(d.issued || 0)}`)
    .join(' ');

  const activePoint = hovered !== null ? slices[hovered] : slices[slices.length - 1];

  return (
    <figure className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Applications
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Issued
          </span>
        </div>
        {activePoint && (
          <div className="rounded-lg border border-ink-200/70 bg-surface-2/80 px-2.5 py-1 font-mono text-[11px] text-ink-800">
            {formatMonth(activePoint.month)}: <strong>{activePoint.applications}</strong> app · <strong>{activePoint.issued}</strong> issued
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby={titleId}
        className="w-full overflow-visible"
      >
        <title id={titleId}>
          {`${title}: ${slices.map((d) => `${formatMonth(d.month)} ${d.applications} applications, ${d.issued} issued`).join('; ')}`}
        </title>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = Math.round(maxY * t);
          const y = yPos(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className="stroke-ink-200/70"
                strokeDasharray={t === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text
                x={pad.left - 7}
                y={y + 3.5}
                textAnchor="end"
                className="fill-ink-400 font-mono text-[10px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {slices.length > 1 && (
          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.45"
            points={linePoints}
          />
        )}

        {slices.map((d, i) => {
          const cx = pad.left + groupW * i + groupW / 2;
          const appH = Math.max(d.applications ? 3 : 0, (d.applications / maxY) * plotH);
          const issH = Math.max(d.issued ? 3 : 0, (d.issued / maxY) * plotH);
          const isHot = hovered === i;

          return (
            <g
              key={d.month}
              tabIndex={0}
              aria-label={`${formatMonth(d.month)}: ${d.applications} applications, ${d.issued} issued`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={pad.left + groupW * i + 2}
                y={pad.top}
                width={groupW - 4}
                height={plotH}
                rx="6"
                className={isHot ? 'fill-brand-500/10' : 'fill-transparent'}
              />
              <rect
                x={cx - barW - 2}
                y={pad.top + plotH - appH}
                width={barW}
                height={appH}
                rx="4"
                className="fill-brand-500 transition-opacity"
                opacity={hovered !== null && !isHot ? 0.45 : 0.95}
              />
              <rect
                x={cx + 2}
                y={pad.top + plotH - issH}
                width={barW}
                height={issH}
                rx="4"
                className="fill-emerald-500 transition-opacity"
                opacity={hovered !== null && !isHot ? 0.45 : 0.95}
              />
              <text
                x={cx}
                y={height - 9}
                textAnchor="middle"
                className={`text-[10.5px] font-medium ${isHot ? 'fill-ink-950 font-semibold' : 'fill-ink-500'}`}
              >
                {formatMonth(d.month)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/**
 * Stacked horizontal breakdown bar per department (Approved / Pending / Rejected / Other).
 */
export function DepartmentChart({ rows = [], emptyText = 'No department records yet.' }) {
  if (!rows.length) {
    return <p className="py-6 text-center text-[12.5px] text-ink-500">{emptyText}</p>;
  }

  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Approved</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Pending</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Rejected</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-300" /> Draft / Other</span>
      </div>

      {rows.map((row) => {
        const other = Math.max(0, row.total - row.approved - row.pending - row.rejected);
        const pctWidth = (row.total / maxTotal) * 100;
        const approvalPct = row.total ? Math.round((row.approved / row.total) * 100) : 0;

        return (
          <div key={row.department}>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="truncate font-medium text-ink-800">{row.department}</span>
              <span className="shrink-0 font-mono text-[11.5px] text-ink-600">
                <strong className="text-ink-950">{row.total}</strong> total · {approvalPct}% approved
              </span>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-surface-3">
              <div className="flex h-full min-w-[6px] overflow-hidden rounded-full" style={{ width: `${pctWidth}%` }}>
                {row.approved > 0 && (
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${(row.approved / row.total) * 100}%` }}
                    title={`${row.approved} approved`}
                  />
                )}
                {row.pending > 0 && (
                  <div
                    className="h-full bg-amber-500"
                    style={{ width: `${(row.pending / row.total) * 100}%` }}
                    title={`${row.pending} pending`}
                  />
                )}
                {row.rejected > 0 && (
                  <div
                    className="h-full bg-rose-500"
                    style={{ width: `${(row.rejected / row.total) * 100}%` }}
                    title={`${row.rejected} rejected`}
                  />
                )}
                {other > 0 && (
                  <div
                    className="h-full bg-ink-300"
                    style={{ width: `${(other / row.total) * 100}%` }}
                    title={`${other} draft/cancelled`}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Compact decorative sparkline for KPI cards.
 */
export function Sparkline({ points = [2, 4, 3, 6, 5, 8], color = '#10b981' }) {
  const max = Math.max(1, ...points);
  const w = 72;
  const h = 28;
  const step = points.length > 1 ? w / (points.length - 1) : w;
  const coords = points.map((v, i) => `${i * step},${h - 3 - ((v / max) * (h - 6))}`).join(' ');
  const area = `0,${h} ${coords} ${w},${h}`;
  const gradId = useId();

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0 overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords} />
    </svg>
  );
}

/**
 * Smooth SVG area-line chart for Application Trends over time.
 */
export function AreaLineChart({ data = [], title = 'Application trends', emptyText = 'No applications in this period.' }) {
  const titleId = useId();
  const gradId = useId();
  const [hovered, setHovered] = useState(null);

  if (!data.length) {
    return <p className="py-12 text-center text-[12.5px] text-ink-500">{emptyText}</p>;
  }

  const width = 540;
  const height = 210;
  const pad = { top: 20, right: 16, bottom: 28, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const rawMax = Math.max(1, ...data.map((d) => d.count));
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const maxY = step * 4;
  const xStep = data.length > 1 ? plotW / (data.length - 1) : 0;

  const coords = data.map((d, i) => ({
    ...d,
    x: data.length === 1 ? pad.left + plotW / 2 : pad.left + i * xStep,
    y: pad.top + plotH - (d.count / maxY) * plotH
  }));

  const linePoints = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints = `${coords[0].x},${pad.top + plotH} ${linePoints} ${coords[coords.length - 1].x},${pad.top + plotH}`;
  const active = hovered !== null ? coords[hovered] : coords[coords.length - 1];

  return (
    <figure className="space-y-2.5">
      {active && (
        <div className="flex justify-end">
          <span className="rounded-lg border border-brand-500/25 bg-brand-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-700 dark:text-brand-300">
            {active.label}: {active.count} {active.count === 1 ? 'application' : 'applications'}
          </span>
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={titleId} className="w-full overflow-visible">
        <title id={titleId}>{`${title}: ${data.map((d) => `${d.label} ${d.count}`).join(', ')}`}</title>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = Math.round(maxY * t);
          const y = pad.top + plotH - (val / maxY) * plotH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="stroke-ink-200/70" strokeDasharray={t === 0 ? undefined : '3 3'} strokeWidth="1" />
              <text x={pad.left - 7} y={y + 3.5} textAnchor="end" className="fill-ink-400 font-mono text-[10px]">{val}</text>
            </g>
          );
        })}

        {coords.length > 1 && <polygon points={areaPoints} fill={`url(#${gradId})`} />}
        {coords.length > 1 && (
          <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={linePoints} />
        )}

        {coords.map((p, i) => {
          const showLabel = coords.length <= 7 || i === 0 || i === coords.length - 1 || i % Math.ceil(coords.length / 5) === 0;
          const isHot = hovered === i;
          return (
            <g
              key={p.label}
              tabIndex={0}
              aria-label={`${p.label}: ${p.count} applications`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              className="cursor-pointer focus:outline-none"
            >
              <circle cx={p.x} cy={p.y} r={isHot ? 5.5 : 3.5} fill="#10b981" className="stroke-surface transition-all" strokeWidth="2" />
              {showLabel && (
                <text x={p.x} y={height - 8} textAnchor="middle" className={`text-[10px] ${isHot ? 'fill-ink-950 font-semibold' : 'fill-ink-500'}`}>
                  {p.label.slice(5) || p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
