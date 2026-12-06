import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, KeyRound, ArrowLeft, MailCheck, RefreshCw } from 'lucide-react';
import api from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PublicLayout from '../components/PublicLayout.jsx';
import { Button, Card, Skeleton } from '../components/ui.jsx';

const VIEWS = {
  PENDING_OTP: {
    icon: MailCheck,
    bg: 'bg-amber-500/10',
    text: 'text-amber-700 dark:text-amber-300',
    title: 'Waiting for email verification',
    textBody: 'Open the code we emailed you and enter it on the registration page. Nothing moves until the email is verified.'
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
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .get(`/auth/register/status/${encodeURIComponent(token)}`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [token]);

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
                  <ArrowLeft className="h-3.5 w-3.5" /> Home
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
