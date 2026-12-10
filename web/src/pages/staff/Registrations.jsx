import { useEffect, useState } from 'react';
import { UserCheck, XCircle, RefreshCw, Mail, Phone, GraduationCap, Inbox } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { formatDate } from '../../utils/format.js';
import { AlertBanner, Button, Card, DetailList, EmptyState, Field, Modal, PageHeader, SearchInput, Skeleton, StatusPill, Textarea } from '../../components/ui/index.js';

export default function Registrations() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api.get('/staff/registrations').then(setData).catch(() => setData({ items: [], pending: 0 }));
  };

  useEffect(load, []);

  const approve = async () => {
    setBusy('approve');
    setError('');
    try {
      await api.post(`/staff/registrations/${selected._id}/approve`, { remarks });
      toast.success(`${selected.fullName} approved — the account is now active`);
      setSelected(null);
      setRemarks('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const reject = async () => {
    setBusy('reject');
    setError('');
    try {
      await api.post(`/staff/registrations/${selected._id}/reject`, { remarks });
      toast.success('Registration rejected');
      setSelected(null);
      setRemarks('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const items = (data?.items || []).filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${item.fullName} ${item.enrollmentNo} ${item.email} ${item.department}`.toLowerCase().includes(q);
  });

  return (
    <div className="animate-in">
      <PageHeader
        title="Registration requests"
        subtitle="Students who verified their email and are waiting for your approval."
        actions={<Button variant="secondary" size="sm" icon={RefreshCw} onClick={load}>Refresh</Button>}
      />

      {data && (
        <div className="mb-4 flex items-center gap-2">
          <span className="chip">{data.pending} waiting</span>
          <span className="text-[11.5px] text-ink-500">Approving creates the account and the official profile with the uploaded photo.</span>
        </div>
      )}

      <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, enrollment or email" />

      {!data && <div className="grid gap-3 sm:grid-cols-2">{[1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>}

      {data && items.length === 0 && (
        <EmptyState icon={Inbox} title="Nothing waiting" description="New registrations from your department will appear here after the student verifies their email." />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <Card key={item._id} className="card-hover overflow-hidden">
            <div className="flex items-start gap-3 p-4">
              <img
                src={`/api/staff/registrations/${item._id}/photo`}
                alt={item.fullName}
                className="h-16 w-16 shrink-0 rounded-xl border border-ink-200 object-cover"
                onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-[13.5px] font-bold text-ink-950">{item.fullName}</p>
                  <StatusPill status={item.status === 'PENDING_APPROVAL' ? 'PENDING' : item.status} />
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-ink-500">{item.enrollmentNo}</p>
                <div className="mt-2 space-y-1 text-[11.5px] text-ink-600">
                  <p className="flex items-center gap-1.5"><GraduationCap className="h-3 w-3 text-ink-500" /> {item.department} · {item.yearOfStudy}</p>
                  <p className="flex items-center gap-1.5 truncate"><Mail className="h-3 w-3 text-ink-500" /> {item.email}</p>
                  {item.phone && <p className="flex items-center gap-1.5"><Phone className="h-3 w-3 text-ink-500" /> {item.phone}</p>}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-ink-200/60 px-4 py-2.5">
              <span className="text-[10.5px] text-ink-500">{formatDate(item.submittedAt || item.createdAt, true)}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => { setSelected(item); setRemarks(''); setError(''); }}>Review</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.fullName} · ${selected.enrollmentNo}` : ''}
        description="Approve to create the account, or reject with a reason."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>Cancel</Button>
            <Button variant="danger" loading={busy === 'reject'} disabled={remarks.trim().length < 10} onClick={reject} icon={XCircle}>Reject</Button>
            <Button variant="success" loading={busy === 'approve'} onClick={approve} icon={UserCheck}>Approve</Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            {error && <AlertBanner tone="error">{error}</AlertBanner>}

            <div className="flex gap-4">
              <img
                src={`/api/staff/registrations/${selected._id}/photo`}
                alt={selected.fullName}
                className="h-28 w-24 shrink-0 rounded-xl border border-ink-200 object-cover"
              />
              <DetailList
                className="min-w-0 flex-1 text-[12px]"
                items={[
                  { label: 'Name', value: selected.fullName, truncate: true },
                  { label: 'Enrollment', value: selected.enrollmentNo, mono: true, truncate: true },
                  { label: 'Department', value: selected.department, truncate: true },
                  { label: 'Year', value: selected.yearOfStudy, truncate: true },
                  { label: 'Academic year', value: selected.academicYear, truncate: true },
                  { label: 'Email', value: selected.email, truncate: true },
                  { label: 'Phone', value: selected.phone || '—', truncate: true },
                  { label: 'Token', value: selected.token, mono: true, truncate: true },
                ]}
              />
            </div>

            <Field label="Remarks" hint="Required when rejecting (at least 10 characters). Stored with the request.">
              <Textarea rows={3} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Photo is unclear, or enrollment number does not match the register" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
