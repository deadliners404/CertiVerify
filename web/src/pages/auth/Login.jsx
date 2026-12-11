import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff, ChevronDown } from 'lucide-react';
import { useAuth, homeFor } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { Button, Field, Input } from '../../components/ui/index.js';
import AuthLayout from '../../layouts/AuthLayout.jsx';

const SHOW_DEMO = import.meta.env.VITE_SHOW_DEMO === 'true' || (import.meta.env.DEV && import.meta.env.VITE_SHOW_DEMO !== 'false');
const DEMO = SHOW_DEMO
  ? [
      ['Student · Comp Y1', 'gauri.dilip.sutar.0031', import.meta.env.VITE_DEMO_STUDENT_PASSWORD || 'Student@123'],
      ['HOD · Civil', 'hod_civil', import.meta.env.VITE_DEMO_HOD_PASSWORD || 'Hod@12345'],
      ['HOD · Mech', 'hod_mech', import.meta.env.VITE_DEMO_HOD_PASSWORD || 'Hod@12345'],
      ['HOD · Comp', 'hod_comp', import.meta.env.VITE_DEMO_HOD_PASSWORD || 'Hod@12345'],
      ['HOD · Med', 'hod_med', import.meta.env.VITE_DEMO_HOD_PASSWORD || 'Hod@12345'],
      ['HOD · Poly', 'hod_poly', import.meta.env.VITE_DEMO_HOD_PASSWORD || 'Hod@12345'],
      ['Admin', 'admin', import.meta.env.VITE_DEMO_ADMIN_PASSWORD || 'Admin@12345']
    ]
  : [];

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
          New student? <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200">Create an account</Link>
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
            placeholder="gauri.dilip.sutar.0031"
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
          <Link to="/forgot" className="text-[12.5px] font-medium text-ink-500 hover:text-brand-600 dark:hover:text-brand-300">Forgot password?</Link>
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

      {SHOW_DEMO && DEMO.length > 0 && (
        <details className="group mt-6 rounded-xl border border-ink-200/80 bg-surface-2/80 p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-bold uppercase tracking-wider text-ink-500 hover:text-ink-800">
            <span>Demo accounts</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className="mt-2.5 space-y-1.5">
            {DEMO.map(([role, username, password]) => (
              <button
                key={username}
                type="button"
                onClick={() => setForm({ identifier: username, password })}
                className="flex w-full items-center justify-between rounded-lg border border-ink-200/60 bg-surface px-2.5 py-1.5 text-left text-[12px] transition-colors hover:border-brand-400/50 hover:bg-brand-500/10"
              >
                <span className="font-semibold text-ink-800">{role}</span>
                <span className="font-mono text-ink-500">{username}</span>
              </button>
            ))}
          </div>
        </details>
      )}
    </AuthLayout>
  );
}
