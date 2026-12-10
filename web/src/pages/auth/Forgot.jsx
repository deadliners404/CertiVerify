import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, MailCheck } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { Button, Field, Input } from '../../components/ui/index.js';
import AuthLayout from '../../layouts/AuthLayout.jsx';

export default function Forgot() {
  const toast = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ email: '', code: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [delivery, setDelivery] = useState(null);

  const requestCode = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot', { email: form.email });
      setDelivery(res.delivery || null);
      toast.success(res.message);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/reset', form);
      toast.success('Password updated. Sign in with the new password.');
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={step === 1 ? 'Reset your password' : 'Enter the code'}
      subtitle={step === 1 ? 'We will email a six-digit code valid for ten minutes.' : `Sent to ${form.email}. Check the server console if SMTP is not configured.`}
      footer={<Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Back to sign in</Link>}
    >
      {delivery && delivery.delivered === false && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-700 dark:text-amber-300">
          <p className="font-semibold">The email could not be sent.</p>
          <p className="mt-0.5 opacity-90">{delivery.reason || 'SMTP is not configured on the server.'}</p>
          {delivery.devCode && (
            <p className="mt-1.5">
              Development code: <span className="font-mono text-[13px] font-bold">{delivery.devCode}</span>
            </p>
          )}
          <p className="mt-1.5 opacity-75">
            Check the server console, or run <span className="font-mono">npm run mailtest</span> in the server folder.
          </p>
        </div>
      )}

      {step === 1 ? (
        <form onSubmit={requestCode} className="space-y-4">
          <Field label="Registered email" required error={error}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" error={error} required />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={loading} icon={MailCheck}>Send reset code</Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <Field label="Six-digit code" required>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="123456" className="font-mono text-center text-lg tracking-[0.4em]" required />
          </Field>
          <Field label="New password" required hint="At least 8 characters" error={error}>
            <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={error} required />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={loading} icon={KeyRound}>Set new password</Button>
          <button type="button" onClick={() => setStep(1)} className="w-full text-[12.5px] font-medium text-ink-500 hover:text-ink-800">Use a different email</button>
        </form>
      )}
    </AuthLayout>
  );
}
