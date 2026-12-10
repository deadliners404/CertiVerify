import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, RefreshCw, ArrowRight, Inbox, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';
import api from '../../services/api.js';
import { relativeTime } from '../../utils/format.js';
import { Button, EmptyState, PageHeader, RiskBadge, SearchInput, Select, Skeleton, StatCard, StatusPill } from '../../components/ui/index.js';

const TABS = ['PENDING', 'APPROVED', 'REJECTED'];
const RISKS = ['ALL', 'LOW', 'MEDIUM', 'HIGH'];

export default function Queue() {
  const [status, setStatus] = useState('PENDING');
  const [risk, setRisk] = useState('ALL');
  const [docType, setDocType] = useState('ALL');
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const load = (next = status) => {
    setLoading(true);
    api.get(`/staff/queue?status=${next}`).then(setItems).catch(() => setItems([])).finally(() => setLoading(false));
  };

  useEffect(() => { load(status); }, [status]);

  const docTypes = useMemo(() => {
    const names = new Set((items || []).map((a) => a.documentTypeName).filter(Boolean));
    return ['ALL', ...names];
  }, [items]);

  const filtered = useMemo(() => {
    let list = items || [];
    if (risk !== 'ALL') list = list.filter((a) => a.ai?.level === risk);
    if (docType !== 'ALL') list = list.filter((a) => a.documentTypeName === docType);
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter((a) =>
      `${a.applicationNo} ${a.profileSnapshot?.fullName} ${a.profileSnapshot?.enrollmentNo} ${a.documentTypeName}`.toLowerCase().includes(q)
    );
  }, [items, query, risk, docType]);

  return (
    <div className="animate-in">
      <PageHeader
        title="Review queue"
        subtitle="Applications waiting for a decision, oldest first."
        actions={<Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={() => load()}>Refresh</Button>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard
          label={`${status.toLowerCase()} in view`}
          value={items ? items.length : 0}
          hint="Oldest submissions first"
          icon={status === 'APPROVED' ? CheckCircle2 : Clock}
          tone={status === 'APPROVED' ? 'emerald' : status === 'REJECTED' ? 'rose' : 'amber'}
        />
        <StatCard
          label="Needs closer look"
          value={items ? items.filter((a) => a.ai?.level === 'HIGH' || a.ai?.level === 'MEDIUM').length : 0}
          hint="Medium or high AI risk"
          icon={ShieldAlert}
          tone="rose"
        />
        <StatCard
          label="Clean signals"
          value={items ? items.filter((a) => a.ai?.level === 'LOW').length : 0}
          hint="Low risk score"
          icon={ClipboardList}
          tone="brand"
        />
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex rounded-xl border border-ink-200 bg-surface/80 p-1 backdrop-blur">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setStatus(tab)}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold capitalize transition-colors ${status === tab ? 'brand-gradient text-white' : 'text-ink-600 hover:bg-brand-500/10'}`}
            >
              {tab.toLowerCase()}
            </button>
          ))}
        </div>
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search student, enrollment or application"
          className="flex-1"
        />
        <Select value={risk} onChange={(e) => setRisk(e.target.value)} className="sm:w-36" aria-label="Filter by risk">
          {RISKS.map((r) => <option key={r} value={r}>{r === 'ALL' ? 'All risks' : `${r} risk`}</option>)}
        </Select>
        {docTypes.length > 2 && (
          <Select value={docType} onChange={(e) => setDocType(e.target.value)} className="sm:w-48" aria-label="Filter by document type">
            {docTypes.map((t) => <option key={t} value={t}>{t === 'ALL' ? 'All documents' : t}</option>)}
          </Select>
        )}
      </div>

      {!items && <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>}

      {items && filtered.length === 0 && (
        <EmptyState
          icon={status === 'PENDING' ? Inbox : ClipboardList}
          title={status === 'PENDING' ? 'Queue is clear' : 'Nothing in this tab'}
          description={status === 'PENDING' ? 'Every submitted application has been decided.' : 'No applications with this status yet.'}
        />
      )}

      <div className="space-y-2.5">
        {filtered.map((app) => (
          <Link key={app._id} to={`/staff/applications/${app._id}`} className="card card-hover flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13.5px] font-bold text-ink-900">{app.profileSnapshot?.fullName}</p>
                <span className="font-mono text-[11.5px] text-ink-400">{app.profileSnapshot?.enrollmentNo}</span>
                <StatusPill status={app.status} />
              </div>
              <p className="mt-1 text-[12.5px] text-ink-600">
                {app.documentTypeName} · {app.applicationNo}
              </p>
              <p className="mt-0.5 text-[11.5px] text-ink-400">
                {app.profileSnapshot?.department} · submitted {relativeTime(app.submittedAt)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <RiskBadge level={app.ai?.level} score={app.ai?.score} />
              <ArrowRight className="h-4 w-4 text-ink-300" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
