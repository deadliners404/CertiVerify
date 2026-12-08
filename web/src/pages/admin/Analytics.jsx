import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3, FileCheck2, Users, Clock, ShieldCheck, Ban, TrendingUp,
  AlertTriangle, RefreshCw, Cloud, Cpu
} from 'lucide-react';
import api from '../../lib/api.js';
import { Button, Card, PageHeader, Skeleton, StatCard } from '../../components/ui.jsx';
import { DepartmentChart, DonutChart, TrendBarChart } from '../../components/Charts.jsx';

const RankedBar = ({ label, value, total, max, tone = 'bg-brand-500' }) => {
  const pct = total ? Math.round((value / total) * 1000) / 10 : 0;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="truncate font-medium text-ink-800">{label}</span>
        <span className="shrink-0 font-mono text-[11.5px] text-ink-600">
          <strong className="text-ink-950">{value}</strong> ({pct}%)
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className={`h-full rounded-full transition-all duration-500 ${tone}`}
          style={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%` }}
        />
      </div>
    </div>
  );
};

const ChartCard = ({ title, subtitle, className = '', children }) => (
  <Card className={`p-5 ${className}`}>
    <h2 className="text-[14px] font-bold text-ink-950">{title}</h2>
    {subtitle && <p className="mt-0.5 text-[11.5px] text-ink-500">{subtitle}</p>}
    <div className="mt-4 space-y-3">{children}</div>
  </Card>
);

export default function Analytics() {
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    setRefreshing(true);
    api.get('/admin/analytics')
      .then(setData)
      .catch((err) => setError(err.message || 'Could not load analytics.'))
      .finally(() => setRefreshing(false));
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
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  const {
    totals, byStatus = {}, byType = {}, byDepartment = {}, departmentStats = [],
    byRisk = {}, monthly = {}, monthlyTrend = [], cloudAi, system
  } = data;

  const totalApps = totals.applications || 0;
  const maxType = Math.max(1, ...Object.values(byType));

  const trendSeries = monthlyTrend.length
    ? monthlyTrend
    : Object.entries(monthly)
        .sort()
        .map(([month, issued]) => ({ month, applications: 0, issued }));

  const deptRows = departmentStats.length
    ? departmentStats
    : Object.entries(byDepartment).map(([department, total]) => ({
        department,
        total,
        approved: 0,
        pending: 0,
        rejected: 0
      }));

  const statusSegments = [
    { key: 'APPROVED', label: 'Approved', value: byStatus.APPROVED || 0, color: '#10b981' },
    { key: 'PENDING', label: 'Pending', value: byStatus.PENDING || 0, color: '#f59e0b' },
    { key: 'REJECTED', label: 'Rejected', value: byStatus.REJECTED || 0, color: '#f43f5e' },
    { key: 'DRAFT', label: 'Draft', value: byStatus.DRAFT || 0, color: '#64748b' },
    { key: 'CANCELLED', label: 'Cancelled', value: byStatus.CANCELLED || 0, color: '#94a3b8' }
  ];

  const riskSegments = [
    { key: 'LOW', label: 'Low risk', value: byRisk.LOW || 0, color: '#10b981' },
    { key: 'MEDIUM', label: 'Medium risk', value: byRisk.MEDIUM || 0, color: '#f59e0b' },
    { key: 'HIGH', label: 'High risk', value: byRisk.HIGH || 0, color: '#f43f5e' },
    { key: 'NOT_ANALYSED', label: 'Not analysed', value: byRisk.NOT_ANALYSED || 0, color: '#94a3b8' }
  ];

  return (
    <div className="animate-in">
      <PageHeader
        eyebrow="Operations telemetry"
        title="Analytics"
        subtitle="Live charts and visual breakdowns from application and certificate issuance records."
        actions={
          <Button size="sm" variant="secondary" icon={RefreshCw} loading={refreshing} onClick={load}>
            Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Applications" value={totals.applications} hint={`${totals.approvalRate}% approved`} icon={BarChart3} />
        <StatCard label="Documents issued" value={totals.issued} hint={`${totals.revoked} revoked`} icon={FileCheck2} tone="emerald" />
        <StatCard label="Avg decision time" value={`${totals.avgDecisionHours}h`} hint="submit → decision" icon={Clock} tone="amber" animate={false} />
        <StatCard label="Students" value={totals.students} hint={`${totals.staff} staff accounts`} icon={Users} tone="aqua" />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-7"
          title="Monthly applications vs issued certificates"
          subtitle="Tracks submission volume alongside signed certificate issuance over time"
        >
          <TrendBarChart data={trendSeries} title="Monthly applications vs issued certificates" />
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title="Application status split"
          subtitle="Proportion of requests across every workflow stage"
        >
          <DonutChart
            title="Application status split"
            segments={statusSegments}
            centerLabel="Applications"
            emptyText="No applications submitted yet."
          />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-5"
          title="AI risk distribution"
          subtitle="Automated triage level assigned on submission"
        >
          <DonutChart
            title="AI risk distribution"
            segments={riskSegments}
            centerLabel="Evaluated"
            emptyText="No risk evaluations yet."
          />
        </ChartCard>

        <ChartCard
          className="lg:col-span-7"
          title="Demand by certificate type"
          subtitle="Share of requests across active certificate templates"
        >
          {Object.entries(byType)
            .sort((a, b) => b[1] - a[1])
            .map(([label, value]) => (
              <RankedBar key={label} label={label} value={value} total={totalApps} max={maxType} />
            ))}
          {Object.keys(byType).length === 0 && <p className="text-[12.5px] text-ink-500">No applications yet.</p>}
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-7"
          title="Department workload & approval mix"
          subtitle="Stacked comparison of approved, pending, rejected, and draft or other applications by department"
        >
          <DepartmentChart rows={deptRows} />
        </ChartCard>

        <Card cyber className="flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <h2 className="text-[14px] font-bold text-white">Signing & AI infrastructure</h2>
            <div className="mt-3 grid gap-2.5 text-[12px]">
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-200/75">Signing algorithm & key</p>
                <p className="mt-0.5 font-mono text-white">{system.algorithm}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-100/80">{system.keyFingerprint}</p>
              </div>

              {cloudAi && (
                <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-emerald-200/75">
                      {cloudAi.configured ? <Cloud className="h-3.5 w-3.5 text-emerald-300" /> : <Cpu className="h-3.5 w-3.5 text-amber-300" />}
                      Cloud AI ({cloudAi.provider})
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      cloudAi.configured && !cloudAi.lastError
                        ? 'bg-emerald-400/20 text-emerald-200'
                        : 'bg-amber-400/20 text-amber-200'
                    }`}>
                      {!cloudAi.enabled ? 'Disabled' : !cloudAi.configured ? 'Missing key' : cloudAi.lastError ? 'Fallback active' : 'Ready'}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11.5px] text-white">{cloudAi.model}</p>
                  {cloudAi.lastError && (
                    <p className="mt-1 truncate text-[11px] text-amber-200/90" title={cloudAi.lastError}>{cloudAi.lastError}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/admin/audit" className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/20">
              <ShieldCheck className="h-3.5 w-3.5" /> Audit trail
            </Link>
            <Link to="/staff/documents" className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/20">
              <Ban className="h-3.5 w-3.5" /> Revoked ({totals.revoked})
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-1.5 text-[12px] font-semibold text-emerald-200">
              <TrendingUp className="h-3.5 w-3.5" /> {totals.approvalRate}% approval
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
