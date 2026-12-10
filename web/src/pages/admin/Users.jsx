import { useEffect, useState } from 'react';
import { UserPlus, Power, ShieldCheck, Trash2, AlertTriangle, Sparkles } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { DEPARTMENTS, titleCase } from '../../utils/format.js';
import { Button, ConfirmModal, Field, Input, Modal, PageHeader, SearchInput, Select, Skeleton, Table } from '../../components/ui/index.js';

const STAFF_DEPARTMENTS = [...DEPARTMENTS, 'Administration'];

const empty = { username: '', email: '', password: '', role: 'HOD', department: STAFF_DEPARTMENTS[0], fullName: '', enrollmentNo: '', yearOfStudy: 'First Year' };

export default function Users() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [impact, setImpact] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);

  const load = () => api.get('/admin/users').then(setUsers).catch(() => setUsers([]));
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/admin/users', form);
      toast.success(`${titleCase(form.role)} account created`);
      setOpen(false);
      setForm(empty);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const activate = async (user) => {
    try {
      await api.patch(`/admin/users/${user.id}`, { isActive: true });
      toast.success(`${user.username} reactivated`);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openDelete = (user) => {
    setConfirmAction({ type: 'delete', user });
    setImpact(null);
    setImpactLoading(true);
    api.get(`/admin/users/${user.id}/deletion-impact`)
      .then(setImpact)
      .catch(() => setImpact(null))
      .finally(() => setImpactLoading(false));
  };

  const handleConfirm = async () => {
    if (!confirmAction || confirmBusy) return;
    const { type, user } = confirmAction;
    setConfirmBusy(true);
    try {
      if (type === 'deactivate') {
        await api.patch(`/admin/users/${user.id}`, { isActive: false });
        toast.success(`${user.username} deactivated`);
      } else if (type === 'delete') {
        const res = await api.del(`/admin/users/${user.id}`);
        toast.success(res.message || `${user.username} permanently deleted`);
      }
      setConfirmAction(null);
      setImpact(null);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConfirmBusy(false);
    }
  };

  const filtered = (users || []).filter((u) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${u.username} ${u.email} ${u.department} ${u.role}`.toLowerCase().includes(q);
  });

  return (
    <div className="animate-in">
      <PageHeader
        title="Users"
        subtitle="Students register themselves; staff accounts are created here."
        actions={<Button icon={UserPlus} onClick={() => setOpen(true)}>Add staff account</Button>}
      />

      <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search users" />

      {!users && <Skeleton className="h-64" />}

      {users && (
        <Table label="System users" head={['User', 'Role', 'Department', 'Status', '']}>
          {filtered.map((user) => (
            <tr key={user.id} className="hover:bg-brand-500/5">
              <td className="px-4 py-3">
                <p className="text-[12.5px] font-semibold text-ink-950">{user.username}</p>
                <p className="text-[11.5px] text-ink-500">{user.email}</p>
              </td>
              <td className="px-4 py-3">
                <span className="rounded-md border border-ink-200 bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-700">{user.role}</span>
              </td>
              <td className="px-4 py-3 text-[12px] text-ink-600">{user.department}</td>
              <td className="px-4 py-3">
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${user.isActive ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-ink-200 bg-surface-2 text-ink-500'}`}>
                  {user.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => (user.isActive ? setConfirmAction({ type: 'deactivate', user }) : activate(user))}
                    disabled={user.isActive && currentUser?.id === user.id}
                    title={user.isActive && currentUser?.id === user.id ? 'You cannot deactivate your own account' : undefined}
                    aria-label={`${user.isActive ? 'Deactivate' : 'Activate'} ${user.username}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-2 py-1 text-[11.5px] font-semibold text-ink-600 transition-colors hover:bg-brand-500/10 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Power className="h-3 w-3" /> {user.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openDelete(user)}
                    disabled={currentUser?.id === user.id}
                    title={currentUser?.id === user.id ? 'You cannot delete your own account' : `Delete ${user.username} permanently`}
                    aria-label={`Delete ${user.username} permanently`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/5 px-2 py-1 text-[11.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create staff account"
        description="Only administrators and department heads can be created here."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button form="create-user" type="submit" loading={busy} icon={ShieldCheck}>Create account</Button>
          </>
        }
      >
        <form id="create-user" onSubmit={create} className="space-y-3.5">
          {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Username" required>
              <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
            </Field>
            <Field label="Email" required>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </Field>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Role" required>
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="HOD">HOD</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </Field>
            <Field label="Department" required>
              <Select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
                {STAFF_DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Temporary password" required hint="At least 8 characters. Ask them to change it after first sign-in.">
            <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="ChangeMe@123" required />
          </Field>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => { if (!confirmBusy) { setConfirmAction(null); setImpact(null); } }}
        onConfirm={handleConfirm}
        loading={confirmBusy}
        dismissable={!confirmBusy}
        title={
          confirmAction?.type === 'delete'
            ? `Delete ${confirmAction?.user?.username || 'user'} permanently?`
            : `Deactivate ${confirmAction?.user?.username || 'user'}?`
        }
        description={
          confirmAction?.type === 'delete'
            ? `${confirmAction?.user?.role || ''} · ${confirmAction?.user?.email || ''}`
            : 'Making this account inactive blocks future sign-ins until an admin reactivates it.'
        }
        confirmLabel={
          confirmAction?.type === 'delete'
            ? impact?.activeIssuedCount
              ? 'Delete & auto-revoke'
              : 'Delete permanently'
            : 'Yes, deactivate'
        }
        variant="danger"
      >
        {confirmAction?.type === 'delete' ? (
          <div className="space-y-3 text-[12.5px] text-ink-700">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-800 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <p>
                This permanently removes <strong>{confirmAction?.user?.username}</strong> and any unissued profile or draft application data. This action cannot be undone.
              </p>
            </div>
            {impactLoading ? (
              <p className="text-[11.5px] text-ink-500">Checking issued certificates…</p>
            ) : impact?.activeIssuedCount > 0 ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-brand-500/30 bg-brand-500/10 p-3 text-[12px] text-ink-800">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
                <div>
                  <p className="font-semibold text-ink-950">
                    AI automation will revoke {impact.activeIssuedCount} active certificate{impact.activeIssuedCount === 1 ? '' : 's'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-600">
                    {impact.activeDocumentNumbers.join(', ')} will be marked <strong>Revoked</strong> automatically rather than deleted, preserving the verification ledger.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] text-ink-500">
                {impact?.preservedCount || impact?.alreadyRevokedCount
                  ? 'Previously issued or revoked certificates remain preserved in the verification ledger.'
                  : 'Any issued certificates held by an account are automatically revoked (never deleted) to preserve verification integrity.'}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-[12.5px] text-ink-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p>
              <strong>{confirmAction?.user?.username}</strong> will be marked as <strong>Inactive</strong> and logged in the audit trail. You can reactivate them later or delete the account permanently.
            </p>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
