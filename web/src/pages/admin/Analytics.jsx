import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, FileCheck2, Users, Clock, ShieldCheck, Ban, TrendingUp, AlertTriangle, RefreshCw } from 'lucide-react';
import api from '../../lib/api.js';
import { titleCase } from '../../lib/format.js';
import { Button, Card, PageHeader, Skeleton, StatCard } from '../../components/ui.jsx';

const Bar = ({ label, value, max, tone = 'bg-brand-500' }) => (
  <div>
    <div className="flex items-center justify-between gap-2 text-[12px]">
      <span className="truncate font-medium text-ink-700">{label}</span>
      <span className="shrink-0 font-semibold text-ink-950">{value}</span>
    </div>
    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
      <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%` }} />
    </div>
  </div>
);

const ChartCard = ({ title, subtitle, children }) => (
  <Card className="p-5">
    <h2 className="text-[13.5px] font-bold text-ink-900">{title}</h2>
    {subtitle && <p className="mt-0.5 text-[11.5px] text-ink-500">{subtitle}</p>}
    <div className="mt-4 space-y-3">{children}</div>
  </Card>
);

export default function Analytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    setData(null);
    api.get('/admin/analytics').then(setData).catch((err) => setError(err.message || 'Could not load analytics.'));
  };

  useEffect(() => {
    load();
  }, []);

  if (error) {
    return (
      <div>
        <PageHeader title="Analytics" subtitle="How the document office is performing." />
        <Card className="flex flex-wrap items-center justify-between gap-3 border-rose-500/30 bg-rose-500/10 p-5 text-[13px] text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /> {error}</span>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={load}>Retry</Button>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <PageHeader title="Analytics" subtitle="How the document office is performing." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      </div>
    );
  }

  const { totals, byStatus, byType, byDepartment, byRisk, monthly, system } = data;
  const maxType = Math.max(1, ...Object.values(byType));
  const maxDept = Math.max(1, ...Object.values(byDepartment));
  const maxMonth = Math.max(1, ...Object.values(monthly));

  return (
    <div className="animate-in">
      <PageHeader title="Analytics" subtitle="Live figures from the application and issuance records." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Applications" value={totals.applications} hint={`${totals.approvalRate}% approved`} icon={BarChart3} />
        <StatCard label="Documents issued" value={totals.issued} hint={`${totals.revoked} revoked`} icon={FileCheck2} tone="emerald" />
        <StatCard label="Avg decision time" value={`${totals.avgDecisionHours}h`} hint="submit → decision" icon={Clock} tone="amber" />
        <StatCard label="Students" value={totals.students} hint={`${totals.staff} staff accounts`} icon={Users} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Applications by document type" subtitle="Which documents students actually ask for">
          {Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <Bar key={label} label={label} value={value} max={maxType} />
          ))}
          {Object.keys(byType).length === 0 && <p className="text-[12.5px] text-ink-500">No applications yet.</p>}
        </ChartCard>

        <ChartCard title="Applications by department">
          {Object.entries(byDepartment).sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <Bar key={label} label={label} value={value} max={maxDept} tone="bg-teal-500" />
          ))}
          {Object.keys(byDepartment).length === 0 && <p className="text-[12.5px] text-ink-500">No data yet.</p>}
        </ChartCard>

        <ChartCard title="Risk distribution" subtitle="Automatic review outcome on submitted applications">
          {['LOW', 'MEDIUM', 'HIGH', 'NOT_ANALYSED'].filter((k) => byRisk[k]).map((key) => (
            <Bar
              key={key}
              label={titleCase(key)}
              value={byRisk[key]}
              max={Math.max(1, ...Object.values(byRisk))}
              tone={key === 'HIGH' ? 'bg-rose-500' : key === 'MEDIUM' ? 'bg-amber-500' : key === 'LOW' ? 'bg-emerald-500' : 'bg-ink-300'}
            />
          ))}
          {Object.keys(byRisk).length === 0 && <p className="text-[12.5px] text-ink-500">No data yet.</p>}
        </ChartCard>

        <ChartCard title="Documents issued per month">
          {Object.entries(monthly).sort().map(([label, value]) => (
            <Bar key={label} label={label} value={value} max={maxMonth} tone="bg-emerald-500" />
          ))}
          {Object.keys(monthly).length === 0 && <p className="text-[12.5px] text-ink-500">Nothing issued yet.</p>}
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="text-[13.5px] font-bold text-ink-900">Status split</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(byStatus).map(([key, value]) => (
              <span key={key} className="rounded-lg border border-ink-200 px-2.5 py-1 text-[11.5px] font-semibold text-ink-700">
                {titleCase(key)} · {value}
              </span>
            ))}
          </div>
        </Card>

        <Card cyber className="p-5 lg:col-span-2">
          <h2 className="text-[13.5px] font-bold text-white">Signing configuration</h2>
          <div className="mt-3 grid gap-2 text-[12px] sm:grid-cols-2">
            <div className="rounded-xl border border-white/15 bg-white/10 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-200/75">Algorithm</p>
              <p className="font-mono text-white">{system.algorithm}</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-200/75">Public key fingerprint</p>
              <p className="truncate font-mono text-[11px] text-emerald-100">{system.keyFingerprint}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/admin/audit" className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/20">
              <ShieldCheck className="h-3.5 w-3.5" /> Audit trail
            </Link>
            <Link to="/staff/documents" className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/20">
              <Ban className="h-3.5 w-3.5" /> Revoked documents
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-1.5 text-[12px] font-semibold text-emerald-200">
              <TrendingUp className="h-3.5 w-3.5" /> {totals.approvalRate}% approval rate
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
