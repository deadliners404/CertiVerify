import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, CheckCircle2, Clock, XCircle, Users, ShieldCheck,
  AlertTriangle, RefreshCw, Cloud, Cpu, ArrowRight, Activity, FileCheck2, Ban
} from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { relativeTime, titleCase } from '../../utils/format.js';
import { AnimatedNumber, Button, Card, PageHeader, Skeleton } from '../../components/ui/index.js';
import { AreaLineChart, DepartmentChart, DonutChart, Sparkline } from '../../components/charts/Charts.jsx';

const RANGES = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '1y', label: '1Y' }
];

const DEPT_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#f43f5e', '#14b8a6'];

const KpiCard = ({ label, value, hint, icon: Icon, color = '#10b981', toneClass = 'text-brand-600 dark:text-brand-300 bg-brand-500/10', sparkPoints }) => (
  <Card className="card-hover p-4">
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneClass}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">{label}</p>
          <p className="mt-0.5 font-display text-2xl font-bold tracking-tight text-ink-950">
            <AnimatedNumber value={value} />
          </p>
        </div>
      </div>
      <Sparkline points={sparkPoints} color={color} />
    </div>
    {hint && <p className="mt-2.5 text-[11.5px] font-medium text-ink-500">{hint}</p>}
  </Card>
);

export default function Analytics() {
  const toast = useToast();
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [error, setError] = useState('');

  const retrainMl = async () => {
    setRetraining(true);
    try {
      const res = await api.post('/ai/ml/retrain');
      toast.success(`ML model retrained (${res.feedbackSamples} feedback sample(s), v${res.model?.model_version || '2.0'})`);
      load(range);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRetraining(false);
    }
  };

  const load = useCallback((selectedRange = range) => {
    setError('');
    setRefreshing(true);
    api.get(`/admin/analytics?range=${selectedRange}`)
      .then(setData)
      .catch((err) => setError(err.message || 'Could not load analytics.'))
      .finally(() => setRefreshing(false));
  }, [range]);

  useEffect(() => {
    load(range);
  }, [range, load]);

  if (error && !data) {
    return (
      <div>
        <PageHeader title="Analytics Dashboard" subtitle="Real-time insights into CertiVerify system activity." />
        <Card className="flex flex-wrap items-center justify-between gap-3 border-rose-500/30 bg-rose-500/10 p-5 text-[13px] text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /> {error}</span>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={() => load(range)}>Retry</Button>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <PageHeader title="Analytics Dashboard" subtitle="Real-time insights into CertiVerify system activity." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 lg:col-span-7" />
          <Skeleton className="h-72 lg:col-span-5" />
        </div>
      </div>
    );
  }

  const {
    totals,
    byStatus = {},
    byType = {},
    departmentStats = [],
    byDepartment = {},
    byRisk = {},
    applicationTrend = [],
    recentActivity = [],
    cloudAi,
    mlModel,
    system
  } = data;

  const approvedCount = byStatus.APPROVED || 0;
  const pendingCount = byStatus.PENDING || 0;
  const rejectedCount = byStatus.REJECTED || 0;
  const totalApps = totals.applications || 0;
  const pctOfTotal = (n) => (totalApps ? Math.round((n / totalApps) * 1000) / 10 : 0);

  const deptRows = departmentStats.length
    ? departmentStats
    : Object.entries(byDepartment).map(([department, total]) => ({
        department, total, approved: 0, pending: 0, rejected: 0
      }));

  const deptSegments = deptRows.map((row, idx) => ({
    key: row.department,
    label: row.department,
    value: row.total,
    color: DEPT_COLORS[idx % DEPT_COLORS.length]
  }));

  const riskSegments = [
    { key: 'LOW', label: 'Low risk', value: byRisk.LOW || 0, color: '#10b981' },
    { key: 'MEDIUM', label: 'Medium risk', value: byRisk.MEDIUM || 0, color: '#f59e0b' },
    { key: 'HIGH', label: 'High risk', value: byRisk.HIGH || 0, color: '#f43f5e' },
    { key: 'NOT_ANALYSED', label: 'Not analysed', value: byRisk.NOT_ANALYSED || 0, color: '#94a3b8' }
  ];

  const trendPoints = applicationTrend.slice(-7).map((p) => p.count);
  const sparkTotal = trendPoints.length >= 2 ? trendPoints : [1, 2, 2, 3, Math.max(1, totalApps)];

  return (
    <div className="animate-in space-y-5">
      <PageHeader
        eyebrow="Operations telemetry"
        title="Analytics Dashboard"
        subtitle="Real-time insights into CertiVerify system activity."
        actions={
          <Button size="sm" variant="secondary" icon={RefreshCw} loading={refreshing} onClick={() => load(range)}>
            Refresh
          </Button>
        }
      />

      {/* 4 KPI cards with sparklines */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Applications"
          value={totalApps}
          hint={`${totals.issued} issued · ${Object.keys(byType).length} types`}
          icon={FileText}
          color="#10b981"
          toneClass="bg-brand-500/15 text-brand-600 dark:text-brand-300"
          sparkPoints={sparkTotal}
        />
        <KpiCard
          label="Approved"
          value={approvedCount}
          hint={`${pctOfTotal(approvedCount)}% approval rate`}
          icon={CheckCircle2}
          color="#10b981"
          toneClass="bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
          sparkPoints={[1, 2, 3, 4, Math.max(1, approvedCount)]}
        />
        <KpiCard
          label="Pending"
          value={pendingCount}
          hint={`${pctOfTotal(pendingCount)}% in review queue`}
          icon={Clock}
          color="#f59e0b"
          toneClass="bg-amber-500/15 text-amber-600 dark:text-amber-300"
          sparkPoints={[2, 1, 3, 2, Math.max(1, pendingCount)]}
        />
        <KpiCard
          label="Rejected"
          value={rejectedCount}
          hint={`${pctOfTotal(rejectedCount)}% rejected`}
          icon={XCircle}
          color="#f43f5e"
          toneClass="bg-rose-500/15 text-rose-600 dark:text-rose-300"
          sparkPoints={[1, 1, 2, 1, Math.max(0, rejectedCount)]}
        />
      </div>

      {/* Application Trends + Department-wise Stats */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-bold text-ink-950">Application Trends</h2>
              <p className="text-[11.5px] text-ink-500">Submitted applications over the selected timeframe</p>
            </div>
            <div role="group" aria-label="Trend timeframe" className="inline-flex rounded-xl border border-ink-200 bg-surface-2/80 p-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  aria-pressed={range === r.id}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    range === r.id ? 'brand-gradient text-white shadow-sm' : 'text-ink-600 hover:text-ink-950'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <AreaLineChart data={applicationTrend} title="Application Trends" />
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <h2 className="text-[14.5px] font-bold text-ink-950">Department-wise Stats</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-500">Share of applications across academic departments</p>
          <div className="mt-4">
            <DonutChart
              title="Department-wise Stats"
              segments={deptSegments}
              centerLabel="Total"
              emptyText="No department records yet."
            />
          </div>
        </Card>
      </div>

      {/* Recent Activity + System Overview */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-950">
              <Activity className="h-4 w-4 text-brand-500" /> Recent Activity
            </h2>
            <Link to="/admin/audit" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-300">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3.5 space-y-2.5">
            {recentActivity.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-ink-500">No recent audit events.</p>
            ) : (
              recentActivity.map((item) => (
                <div key={item._id} className="flex items-start justify-between gap-3 rounded-xl border border-ink-200/70 bg-surface-2/60 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-ink-900">
                      {titleCase(item.action)}
                      {item.targetLabel ? ` · ${item.targetLabel}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">
                      {relativeTime(item.createdAt)} · by {item.actorLabel || 'system'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card cyber className="flex flex-col justify-between p-5 lg:col-span-6">
          <div>
            <h2 className="text-[14.5px] font-bold text-white">System Overview</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-200/75"><Users className="h-3 w-3" /> Total Users</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{totals.users}</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-200/75"><ShieldCheck className="h-3 w-3" /> Approval</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{totals.approvalRate}%</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-200/75"><Clock className="h-3 w-3" /> Avg. Time</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{totals.avgDecisionHours}h</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-200/75"><FileCheck2 className="h-3 w-3" /> Issued</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{totals.issued}</p>
              </div>
            </div>

            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3 text-[11.5px]">
              <div className="rounded-xl border border-white/15 bg-white/10 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200/75">Signing ({system.algorithm})</p>
                <p className="mt-0.5 truncate font-mono text-emerald-100">{system.keyFingerprint}</p>
              </div>
              {cloudAi && (
                <div className="rounded-xl border border-white/15 bg-white/10 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-200/75">
                      {cloudAi.configured ? <Cloud className="h-3 w-3 text-emerald-300" /> : <Cpu className="h-3 w-3 text-amber-300" />}
                      Cloud AI
                    </span>
                    <span className="font-mono text-[10.5px] text-emerald-200">
                      {!cloudAi.enabled ? 'Disabled' : !cloudAi.configured ? 'No key' : cloudAi.lastError ? 'Fallback' : 'Ready'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-white">{cloudAi.model}</p>
                </div>
              )}
              {mlModel && (
                <div className="rounded-xl border border-white/15 bg-white/10 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-200/75">
                      <Cpu className={`h-3 w-3 ${mlModel.pythonOnline ? 'text-emerald-300' : 'text-amber-300'}`} />
                      Python ML
                    </span>
                    <span className="font-mono text-[10.5px] text-emerald-200">
                      {mlModel.pythonOnline ? `v${mlModel.modelVersion}` : 'Standby'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-white">
                    {mlModel.totalSamples} samples · {mlModel.feedbackSamples} learned
                  </p>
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
            <button
              type="button"
              disabled={retraining}
              onClick={retrainMl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/20 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-500/35 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
              {retraining ? 'Retraining…' : 'Retrain ML Model'}
            </button>
          </div>
        </Card>
      </div>

      {/* Risk & Department Approval Breakdown */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <h2 className="text-[14px] font-bold text-ink-950">AI Risk Distribution</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-500">Automated triage level assigned on submission</p>
          <div className="mt-4">
            <DonutChart title="AI risk distribution" segments={riskSegments} centerLabel="Evaluated" emptyText="No risk evaluations yet." />
          </div>
        </Card>

        <Card className="p-5 lg:col-span-7">
          <h2 className="text-[14px] font-bold text-ink-950">Department Workload &amp; Approval Mix</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-500">Approved, pending, rejected, and draft requests per department</p>
          <div className="mt-4">
            <DepartmentChart rows={deptRows} />
          </div>
        </Card>
      </div>
    </div>
  );
}
