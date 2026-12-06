import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff } from 'lucide-react';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { useToast } from '../lib/toast.jsx';
import { Button, Field, Input } from '../components/ui.jsx';
import AuthLayout from './AuthLayout.jsx';

const DEMO = [
  ['Student', 'sairaj', 'Student@123'],
  ['HOD', 'hod.cse', 'Hod@12345'],
  ['Admin', 'admin', 'Admin@12345']
];

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [pendingToken, setPendingToken] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.identifier.trim(), form.password);
      toast.success(`Signed in as ${user.username}`);
      navigate(homeFor(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
      setPendingToken(err.payload?.registrationToken || '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Students, department heads and the office use the same door."
      footer={
        <>
          New student? <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">Create an account</Link>
          <span className="mx-2 text-ink-300">·</span>
          <Link to="/verify" className="font-medium text-ink-600 hover:text-ink-900">Verify a document</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Username or email" required>
          <Input
            value={form.identifier}
            onChange={(e) => setForm({ ...form, identifier: e.target.value })}
            placeholder="sairaj"
            autoComplete="username"
            required
          />
        </Field>

        <Field label="Password" required error={error}>
          <div className="relative">
            <Input
              type={show ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              autoComplete="current-password"
              error={error}
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-700"
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot" className="text-[12.5px] font-medium text-ink-500 hover:text-brand-600">Forgot password?</Link>
        </div>

        {pendingToken && (
          <Link
            to={`/register/status/${pendingToken}`}
            className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] font-semibold text-amber-700 hover:border-amber-500/50 dark:text-amber-300"
          >
            Check your registration status
            <span className="font-mono text-[10.5px] opacity-80">{pendingToken}</span>
          </Link>
        )}

        <Button type="submit" size="lg" className="w-full" loading={loading} icon={LogIn}>Sign in</Button>
      </form>

      <div className="mt-6 rounded-xl border border-ink-200/80 bg-surface-2/80 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-500">Demo accounts</p>
        <div className="mt-2 space-y-1.5">
          {DEMO.map(([role, username, password]) => (
            <button
              key={username}
              type="button"
              onClick={() => setForm({ identifier: username, password })}
              className="flex w-full items-center justify-between rounded-lg border border-ink-200/60 bg-surface px-2.5 py-1.5 text-left text-[12px] transition-colors hover:border-brand-400/50 hover:bg-brand-500/10"
            >
              <span className="font-semibold text-ink-800">{role}</span>
              <span className="font-mono text-ink-500">{username} / {password}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
