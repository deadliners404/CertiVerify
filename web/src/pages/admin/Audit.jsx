import { useEffect, useState } from 'react';
import { ScrollText, RefreshCw, Download } from 'lucide-react';
import api from '../../services/api.js';
import { buildCsv } from '../../utils/csv.js';
import { formatDate } from '../../utils/format.js';
import { Button, EmptyState, PageHeader, Select, Skeleton, Table } from '../../components/ui/index.js';

const ACTIONS = ['', 'LOGIN_SUCCEEDED', 'LOGIN_FAILED', 'APPLICATION_SUBMITTED', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'DOCUMENT_REVOKED', 'USER_CREATED', 'USER_DELETED', 'PROFILE_UPDATED', 'DOCUMENT_TYPE_CREATED'];

const TONE = {
  APPLICATION_APPROVED: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  APPLICATION_REJECTED: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  DOCUMENT_REVOKED: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  USER_DELETED: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  LOGIN_FAILED: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
  APPLICATION_SUBMITTED: 'text-brand-600 dark:text-brand-300 bg-brand-500/10 border-brand-500/30'
};

export default function Audit() {
  const [data, setData] = useState(null);
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const load = (nextPage = page, nextAction = action) => {
    setLoading(true);
    api.get(`/admin/audit?page=${nextPage}&limit=20${nextAction ? `&action=${nextAction}` : ''}`)
      .then(setData)
      .catch(() => setData({ items: [], total: 0, totalPages: 1 }))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(page, action); }, [page, action]);

  const exportCsv = () => {
    if (!data?.items?.length) return;
    const rows = [
      ['Timestamp', 'Action', 'Actor', 'TargetType', 'TargetLabel', 'IP'],
      ...data.items.map((i) => [i.createdAt, i.action, i.actorLabel, i.targetType, i.targetLabel, i.ip])
    ];
    const blob = new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certiverify-audit-page-${data.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-in">
      <PageHeader
        title="Audit trail"
        subtitle="Append-only record of every privileged action."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={Download} disabled={!data?.items?.length} onClick={exportCsv}>Export CSV</Button>
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={() => load()}>Refresh</Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Select value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }} className="sm:w-64">
          {ACTIONS.map((a) => <option key={a} value={a}>{a || 'All actions'}</option>)}
        </Select>
        <div className="flex-1" />
        {data && <p className="self-center text-[12px] text-ink-500">{data.total} entries</p>}
      </div>

      {!data && <Skeleton className="h-72" />}
      {data && data.items.length === 0 && <EmptyState icon={ScrollText} title="No audit entries" description="Actions will appear here as they happen." />}

      {data && data.items.length > 0 && (
        <>
          <Table label="Audit log" head={['When', 'Action', 'Actor', 'Target', 'IP']}>
            {data.items.map((item) => (
              <tr key={item._id} className="hover:bg-brand-500/5">
                <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-600">{formatDate(item.createdAt, true)}</td>
                <td className="px-4 py-2.5">
                  <span className={`inline-flex rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${TONE[item.action] || 'border-ink-200 bg-surface-2 text-ink-600'}`}>
                    {item.action}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-[12px] text-ink-700">{item.actorLabel}</td>
                <td className="px-4 py-2.5 text-[12px] text-ink-600">
                  {item.targetLabel || '—'}
                  {item.targetType && <span className="ml-1 text-[10.5px] text-ink-400">{item.targetType}</span>}
                </td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-ink-500">{item.ip || '—'}</td>
              </tr>
            ))}
          </Table>

          <div className="mt-3 flex items-center justify-between">
            <p className="text-[12px] text-ink-500">Page {data.page} of {data.totalPages}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button size="sm" variant="secondary" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
