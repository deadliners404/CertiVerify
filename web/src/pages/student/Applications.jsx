import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, FileBadge } from 'lucide-react';
import api from '../../services/api.js';
import { formatDate } from '../../utils/format.js';
import { Button, EmptyState, PageHeader, SearchInput, Select, Skeleton, StatusPill, Table } from '../../components/ui/index.js';

const FILTERS = ['ALL', 'DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

export default function Applications() {
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState('ALL');
  const [query, setQuery] = useState('');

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
          {FILTERS.map((f) => <option key={f} value={f}>{f === 'ALL' ? 'All statuses' : f}</option>)}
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
        <Table label="My applications" head={['Document', 'Application no.', 'Submitted', 'Status', '']}>
          {filtered.map((app) => (
            <tr key={app._id} className="hover:bg-brand-500/5">
              <td className="px-4 py-3">
                <p className="text-[13px] font-semibold text-ink-950">{app.documentTypeName}</p>
                <p className="text-[11.5px] text-ink-500">{app.documentTypeCode}</p>
              </td>
              <td className="px-4 py-3 font-mono text-[12px] text-ink-600">{app.applicationNo}</td>
              <td className="px-4 py-3 text-[12.5px] text-ink-600">{app.submittedAt ? formatDate(app.submittedAt) : '—'}</td>
              <td className="px-4 py-3"><StatusPill status={app.status} /></td>
              <td className="px-4 py-3 text-right">
                <Link to={`/student/applications/${app._id}`} className="text-[12.5px] font-semibold text-brand-600 hover:underline dark:text-brand-300">
                  Open
                </Link>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
