import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Camera, ShieldCheck, KeyRound, CheckCircle2, ArrowRight, AlertTriangle } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { DEPARTMENTS } from '../../utils/format.js';
import { Button, Field, Input, Select } from '../../components/ui/index.js';
import AuthLayout from '../../layouts/AuthLayout.jsx';

const YEARS = ['First Year', 'Second Year', 'Third Year'];

const initial = {
  fullName: '', username: '', email: '', password: '', enrollmentNo: '',
  department: DEPARTMENTS[0], yearOfStudy: YEARS[0], academicYear: '2026-2027',
  phone: '', contactNo: '', gender: '', dateOfBirth: ''
};

const STEPS = ['Your details', 'Verify email', 'With your HOD'];

export default function Register() {
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initial);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [token, setToken] = useState('');
  const [otpInfo, setOtpInfo] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const pickPhoto = (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type)) {
      setError('Photo must be a JPG or PNG image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Photo must be smaller than 2 MB.');
      return;
    }
    setError('');
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const submitDetails = async (e) => {
    e.preventDefault();
    setError('');

    if (!photo) {
      setError('A passport-style photo is required.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, value ?? ''));
      body.append('photo', photo);

      const res = await api.upload('/auth/register', body);
      setToken(res.token);
      setOtpInfo(res.otp);
      setStep(1);
      toast.success('Code sent. Verify to send your request to the HOD.');
    } catch (err) {
      if (err.payload?.token) {
        toast.info('You already have a request waiting.');
        navigate(`/register/status/${err.payload.token}`);
        return;
      }
      const details = err.payload?.issues?.map((i) => i.message).filter(Boolean);
      setError(details?.length ? details.join(' ') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/auth/register/verify-otp', { token, code });
      setStep(2);
      toast.success('Verified. Your request is with your department HOD.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/register/resend-otp', { token });
      setOtpInfo(res.otp);
      toast.success('A new code is on its way.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Student registration"
      subtitle="Your account is created only after your department HOD approves it."
      points={[
        'Photo and details are checked by your department HOD',
        'Email verification keeps fake registrations out',
        'You get a tracking token to follow the request'
      ]}
      footer={
        <>
          Already approved? <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Sign in</Link>
        </>
      }
    >
      <div className="mb-6 flex items-center gap-2">
        {STEPS.map((label, index) => (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold ${
                index < step ? 'bg-emerald-500 text-white' : index === step ? 'brand-gradient text-white' : 'border border-ink-200 bg-surface-2 text-ink-500'
              }`}
            >
              {index < step ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
            </div>
            <span className={`hidden text-[11px] font-semibold sm:block ${index === step ? 'text-ink-900' : 'text-ink-500'}`}>{label}</span>
            {index < STEPS.length - 1 && <div className="h-px flex-1 bg-ink-200" />}
          </div>
        ))}
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-700 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </div>
      )}

      {step === 0 && (
        <form onSubmit={submitDetails} className="space-y-3.5">
          <div className="flex items-center gap-4 rounded-2xl border border-ink-200/80 bg-surface-2/80 p-3">
            <label className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-ink-300 bg-surface transition-colors hover:border-brand-400">
              {photoPreview ? (
                <img src={photoPreview} alt="Selected" className="h-full w-full object-cover" />
              ) : (
                <Camera className="h-6 w-6 text-ink-500" />
              )}
              <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
            </label>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-ink-900">Passport photo <span className="text-rose-400">*</span></p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500">
                JPG or PNG, up to 2 MB. This becomes your official profile photo after approval.
              </p>
              {photo && <p className="mt-1 truncate text-[10.5px] text-emerald-700">{photo.name}</p>}
            </div>
          </div>

          <Field label="Full name (as on the register)" required>
            <Input value={form.fullName} onChange={set('fullName')} placeholder="Gauri Dilip Sutar" required />
          </Field>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Enrollment number" required>
              <Input value={form.enrollmentNo} onChange={set('enrollmentNo')} placeholder="26210240031" className="font-mono" required />
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
            </Field>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Department" required>
              <Select value={form.department} onChange={set('department')}>
                {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
              </Select>
            </Field>
            <Field label="Year of study" required>
              <Select value={form.yearOfStudy} onChange={set('yearOfStudy')}>
                {YEARS.map((y) => <option key={y}>{y}</option>)}
              </Select>
            </Field>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Username" required hint="Letters, numbers, dot, dash">
              <Input value={form.username} onChange={set('username')} placeholder="gauri.sutar" autoComplete="username" required />
            </Field>
            <Field label="Mobile number" hint="Optional, for your record">
              <Input value={form.phone} onChange={set('phone')} placeholder="98765 43210" />
            </Field>
          </div>

          <Field label="Email" required hint="The verification code goes here">
            <Input type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" required />
          </Field>

          <Field label="Password" required hint="At least 8 characters">
            <Input type="password" value={form.password} onChange={set('password')} placeholder="••••••••" autoComplete="new-password" required />
          </Field>

          <Button type="submit" size="lg" className="w-full" loading={busy} icon={UserPlus}>
            Send verification code
          </Button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={verify} className="space-y-4">
          <div className="rounded-xl border border-ink-200/80 bg-surface-2/80 p-3">
            <p className="text-[11.5px] text-ink-600">
              We sent a six-digit code to <span className="font-semibold text-ink-900">{form.email}</span>
              {otpInfo?.channel === 'SMS' ? ' by SMS' : ' by email'}.
            </p>
            {otpInfo?.devCode && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                SMTP is not configured, so nothing was actually sent. Your code is{' '}
                <span className="font-mono font-bold">{otpInfo.devCode}</span>.
              </p>
            )}
            {otpInfo && otpInfo.delivered === false && !otpInfo.devCode && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                Email could not be sent ({otpInfo.reason || 'SMTP not configured on the server'}). Configure SMTP_HOST, SMTP_USER, and SMTP_PASS in deployment settings.
              </p>
            )}
          </div>

          <Field label="Six-digit code" required>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="text-center font-mono text-lg tracking-[0.4em]"
              inputMode="numeric"
              required
            />
          </Field>

          <Button type="submit" size="lg" className="w-full" loading={busy} icon={ShieldCheck}>
            Verify and send to HOD
          </Button>

          <button type="button" onClick={resend} disabled={busy} className="w-full text-[12px] font-medium text-ink-500 hover:text-ink-800">
            Send a new code
          </button>
        </form>
      )}

      {step === 2 && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-[17px] font-bold text-ink-950">Request sent to your HOD</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">
              Your email is verified. The {form.department} HOD will review your photo and details. You can sign in only
              after that approval.
            </p>
          </div>

          <div className="rounded-xl border border-ink-200/80 bg-surface-2/80 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Your tracking token</p>
            <p className="mt-1 font-mono text-[13px] font-bold text-brand-600 dark:text-brand-300">{token}</p>
            <p className="mt-1 text-[10.5px] text-ink-500">Keep this. You can check the status any time without signing in.</p>
          </div>

          <div className="flex flex-col gap-2">
            <Link to={`/register/status/${token}`}>
              <Button className="w-full" icon={ArrowRight}>Check status</Button>
            </Link>
            <Link to="/login" className="text-[12px] font-medium text-ink-500 hover:text-ink-800">Back to sign in</Link>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
