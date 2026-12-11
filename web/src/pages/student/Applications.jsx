import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilePlus2, FileBadge, PencilLine, CopyPlus } from 'lucide-react';
import api from '../../services/api.js';
import { formatDate, titleCase } from '../../utils/format.js';
import { Button, EmptyState, PageHeader, SearchInput, Select, Skeleton, StatusPill, Table } from '../../components/ui/index.js';

const FILTERS = ['ALL', 'DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

export default function Applications() {
  const [params] = useSearchParams();
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState(() => {
    const fromUrl = params.get('status');
    return FILTERS.includes(fromUrl) ? fromUrl : 'ALL';
  });
  const [query, setQuery] = useState('');

  useEffect(() => {
    const fromUrl = params.get('status');
    setStatus(FILTERS.includes(fromUrl) ? fromUrl : 'ALL');
  }, [params]);

  useEffect(() => {
    api.get('/student/applications').then(setItems).catch(() => setItems([]));
  }, []);

  const filtered = useMemo(() => {
    let list = items || [];
    if (status !== 'ALL') list = list.filter((a) => a.status === status);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((a) =>
        `${a.documentTypeName} ${a.applicationNo}`.toLowerCase().includes(q)
      );
    }
    return list;
  }, [items, status, query]);

  return (
    <div className="animate-in">
      <PageHeader
        title="My applications"
        subtitle="Every request you have started, submitted or received."
        actions={<Link to="/student/new"><Button icon={FilePlus2}>New application</Button></Link>}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by document or application number" className="flex-1" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44">
          {FILTERS.map((f) => <option key={f} value={f}>{f === 'ALL' ? 'All statuses' : titleCase(f)}</option>)}
        </Select>
      </div>

      {!items && <Skeleton className="h-64" />}

      {items && filtered.length === 0 && (
        <EmptyState
          icon={FileBadge}
          title="Nothing here"
          description={items.length === 0 ? 'You have not applied for anything yet.' : 'No application matches this filter.'}
          action={<Link to="/student/new"><Button size="sm" icon={FilePlus2}>Start an application</Button></Link>}
        />
      )}

      {filtered.length > 0 && (
        <Table label="My applications" head={['Document', 'Application no.', 'Updated', 'Status', '']}>
          {filtered.map((app) => (
            <tr key={app._id} className="hover:bg-brand-500/5">
              <td className="px-4 py-3">
                <p className="text-[13px] font-semibold text-ink-950">{app.documentTypeName}</p>
                <p className="text-[11.5px] text-ink-500">{app.documentTypeCode}</p>
              </td>
              <td className="px-4 py-3 font-mono text-[12px] text-ink-600">{app.applicationNo}</td>
              <td className="px-4 py-3 text-[12.5px] text-ink-600">
                <p>{formatDate(app.submittedAt || app.updatedAt)}</p>
                <p className="text-[10.5px] text-ink-400">
                  {app.submittedAt ? 'Submitted' : app.status === 'DRAFT' ? 'Draft updated' : 'Updated'}
                </p>
              </td>
              <td className="px-4 py-3"><StatusPill status={app.status} /></td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  {app.status === 'DRAFT' && (
                    <Link
                      to={`/student/new?draft=${app._id}`}
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-600 hover:underline dark:text-brand-300"
                    >
                      <PencilLine className="h-3.5 w-3.5" /> Continue
                    </Link>
                  )}
                  {['REJECTED', 'CANCELLED'].includes(app.status) && (
                    <Link
                      to={`/student/new?type=${app.documentTypeCode}&from=${app._id}`}
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-ink-500 hover:text-ink-800 hover:underline"
                    >
                      <CopyPlus className="h-3.5 w-3.5" /> Reapply
                    </Link>
                  )}
                  <Link
                    to={`/student/applications/${app._id}`}
                    className="text-[12.5px] font-semibold text-ink-600 hover:text-ink-900 hover:underline"
                  >
                    Open
                  </Link>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
