import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, KeyRound, ArrowLeft, MailCheck, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import api from '../../services/api.js';
import { formatDate } from '../../utils/format.js';
import { useToast } from '../../hooks/useToast.js';
import PublicLayout from '../../layouts/PublicLayout.jsx';
import { Button, Card, Field, Input, Skeleton } from '../../components/ui/index.js';

const VIEWS = {
  PENDING_OTP: {
    icon: MailCheck,
    bg: 'bg-amber-500/10',
    text: 'text-amber-700 dark:text-amber-300',
    title: 'Waiting for email verification',
    textBody: 'Enter the six-digit code sent to your email below, or request a fresh code if yours expired.'
  },
  PENDING_APPROVAL: {
    icon: Clock,
    bg: 'bg-brand-500/10',
    text: 'text-brand-600 dark:text-brand-300',
    title: 'With your department HOD',
    textBody: 'Your email is verified. The HOD is reviewing your photo and details. You will be able to sign in as soon as it is approved.'
  },
  APPROVED: {
    icon: CheckCircle2,
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
    title: 'Approved — you can sign in',
    textBody: 'Your account and official profile are created. Sign in with the username and password you chose.'
  },
  REJECTED: {
    icon: XCircle,
    bg: 'bg-rose-500/10',
    text: 'text-rose-700 dark:text-rose-300',
    title: 'Not approved',
    textBody: 'The department did not approve this registration. The reason is shown below.'
  }
};

export default function RegisterStatus() {
  const { token } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpInfo, setOtpInfo] = useState(null);

  const load = () => {
    setLoading(true);
    setError('');
    api
      .get(`/auth/register/status/${encodeURIComponent(token)}`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [token]);

  const verifyOtp = async (e) => {
    e.preventDefault();
    setOtpError('');
    setOtpBusy(true);
    try {
      await api.post('/auth/register/verify-otp', { token, code });
      toast.success('Email verified. Your request is now with your department HOD.');
      setCode('');
      setOtpInfo(null);
      load();
    } catch (err) {
      setOtpError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  const resendOtp = async () => {
    setOtpError('');
    setOtpBusy(true);
    try {
      const res = await api.post('/auth/register/resend-otp', { token });
      setOtpInfo(res.otp || null);
      if (res.otp?.delivered === false && !res.otp?.devCode) {
        toast.error(res.otp.reason || 'Email delivery failed on the server.');
      } else {
        toast.success('A new verification code has been sent.');
      }
    } catch (err) {
      setOtpError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  const view = data ? VIEWS[data.status] || VIEWS.PENDING_APPROVAL : null;
  const Icon = view?.icon;

  return (
    <PublicLayout>
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="animate-fade-up text-center">
          <span className="chip">
            <KeyRound className="h-3 w-3" /> Registration status
          </span>
          <h1 className="mt-4 font-display text-[28px] font-bold tracking-tight text-ink-950">Your request</h1>
          <p className="mt-1.5 font-mono text-[12px] text-ink-500">{token}</p>
        </div>

        {loading && <Skeleton className="mt-8 h-48" />}

        {!loading && error && (
          <Card className="mt-8 border-rose-500/30 bg-rose-500/10 p-5 text-center text-[13px] text-rose-700 dark:text-rose-300">
            {error}
          </Card>
        )}

        {!loading && data && (
          <div className="mt-8 space-y-4">
            <Card className="overflow-hidden">
              <div className={`flex items-start gap-3.5 border-b border-ink-200/70 px-5 py-4 ${view.bg}`}>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ink-200/60 bg-surface/85 ${view.text}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className={`font-display text-[16px] font-bold ${view.text}`}>{view.title}</h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">{view.textBody}</p>
                </div>
              </div>

              {data.status === 'PENDING_OTP' && (
                <form onSubmit={verifyOtp} className="space-y-3 border-b border-ink-200/70 bg-surface-2/60 p-5">
                  {otpError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {otpError}
                    </div>
                  )}
                  {otpInfo?.devCode && (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-700 dark:text-amber-300">
                      SMTP is not configured on this server. Development code: <span className="font-mono font-bold">{otpInfo.devCode}</span>
                    </p>
                  )}
                  {otpInfo && otpInfo.delivered === false && !otpInfo.devCode && (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-700 dark:text-amber-300">
                      Email could not be delivered ({otpInfo.reason || 'SMTP error'}). Check SMTP settings and try resending.
                    </p>
                  )}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <Field label="Six-digit verification code" className="flex-1" required>
                      <Input
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="text-center font-mono text-lg tracking-[0.4em]"
                        inputMode="numeric"
                        required
                      />
                    </Field>
                    <Button type="submit" loading={otpBusy} icon={ShieldCheck}>
                      Verify email
                    </Button>
                    <Button type="button" variant="secondary" loading={otpBusy} onClick={resendOtp}>
                      Resend code
                    </Button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-ink-200/60">
                {[
                  ['Name', data.fullName],
                  ['Enrollment', data.enrollmentNo],
                  ['Department', data.department],
                  ['Submitted', data.submittedAt ? formatDate(data.submittedAt, true) : '—'],
                  ['Decided', data.decidedAt ? `${formatDate(data.decidedAt, true)} · ${data.decidedByName || ''}` : '—']
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 px-5 py-3">
                    <span className="text-[12px] text-ink-500">{label}</span>
                    <span className="text-right text-[12.5px] font-semibold text-ink-900">{value || '—'}</span>
                  </div>
                ))}
              </div>

              {data.remarks && (
                <div className="border-t border-ink-200/70 px-5 py-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Remarks</p>
                  <p className="mt-1 text-[12.5px] text-ink-800">{data.remarks}</p>
                </div>
              )}
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="secondary" icon={RefreshCw} onClick={load}>Refresh status</Button>
              {data.canSignIn ? (
                <Link to="/login"><Button icon={CheckCircle2}>Sign in now</Button></Link>
              ) : (
                <Link to="/" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-500 hover:text-ink-900">
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to home
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
