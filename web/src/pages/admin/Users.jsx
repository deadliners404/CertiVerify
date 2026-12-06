import { useEffect, useState } from 'react';
import { UserPlus, Power, ShieldCheck } from 'lucide-react';
import api from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { DEPARTMENTS, titleCase } from '../../lib/format.js';
import { Button, Field, Input, Modal, PageHeader, SearchInput, Select, Skeleton, Table } from '../../components/ui.jsx';

const STAFF_DEPARTMENTS = [...DEPARTMENTS, 'Administration'];

const empty = { username: '', email: '', password: '', role: 'HOD', department: STAFF_DEPARTMENTS[0], fullName: '', enrollmentNo: '', yearOfStudy: 'First Year' };

export default function Users() {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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

  const toggle = async (user) => {
    try {
      await api.patch(`/admin/users/${user.id}`, { isActive: !user.isActive });
      toast.success(`${user.username} ${user.isActive ? 'deactivated' : 'reactivated'}`);
      load();
    } catch (err) {
      toast.error(err.message);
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
                <button
                  onClick={() => toggle(user)}
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-2 py-1 text-[11.5px] font-semibold text-ink-600 hover:bg-brand-500/10 hover:text-ink-900"
                >
                  <Power className="h-3 w-3" /> {user.isActive ? 'Deactivate' : 'Activate'}
                </button>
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
    </div>
  );
}
