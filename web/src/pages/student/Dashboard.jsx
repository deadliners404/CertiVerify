import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, Files, CheckCircle2, Clock, ArrowRight, FileBadge, PencilLine } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatDate, relativeTime } from '../../utils/format.js';
import { Button, Card, EmptyState, PageHeader, Skeleton, StatCard, StatusPill, UserAvatar } from '../../components/ui/index.js';

export default function Dashboard() {
  const { user, profile, photoUrl } = useAuth();
  const [applications, setApplications] = useState(null);
  const [types, setTypes] = useState([]);

  useEffect(() => {
    api.get('/student/applications').then(setApplications).catch(() => setApplications([]));
    api.get('/public/document-types').then(setTypes).catch(() => {});
  }, []);

  const counts = (applications || []).reduce(
    (acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }),
    {}
  );
  const latestDraft = (applications || []).find((a) => a.status === 'DRAFT');

  return (
    <div className="animate-in">
      <PageHeader
        title={`Welcome back, ${profile?.fullName?.split(' ')[0] || user?.username}`}
        subtitle={`${profile?.enrollmentNo || ''} · ${profile?.department || ''} · ${profile?.yearOfStudy || ''}`}
        actions={
          <Link to="/student/new">
            <Button icon={FilePlus2}>New application</Button>
          </Link>
        }
      />

      {latestDraft && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-500/25 bg-brand-500/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
              <PencilLine className="h-4 w-4" />
            </span>
            <p className="text-[12.5px] text-ink-700">
              <span className="font-semibold text-ink-900">
                {counts.DRAFT} draft{counts.DRAFT === 1 ? '' : 's'}
              </span>{' '}
              waiting to be finished. Your answers and files are saved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to={`/student/new?draft=${latestDraft._id}`} className="text-[12px] font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Continue {latestDraft.documentTypeName}
            </Link>
            <Link to="/student/applications?status=DRAFT" className="text-[12px] font-semibold text-ink-500 hover:text-ink-800 hover:underline">
              View drafts
            </Link>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pending" value={counts.PENDING || 0} hint="With the department" icon={Clock} tone="amber" />
        <StatCard label="Approved" value={counts.APPROVED || 0} hint="Ready to download" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Drafts" value={counts.DRAFT || 0} hint="Not submitted yet" icon={Files} />
        <StatCard label="Document types" value={types.length} hint="Available to apply" icon={FileBadge} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink-900">Recent applications</h2>
            <Link to="/student/applications" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!applications && (
            <div className="space-y-2.5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          )}

          {applications?.length === 0 && (
            <EmptyState
              icon={FilePlus2}
              title="No applications yet"
              description="Pick a document, upload the supporting files and submit. The department reviews it from a queue."
              action={<Link to="/student/new"><Button size="sm">Start an application</Button></Link>}
            />
          )}

          <div className="space-y-2.5">
            {applications?.slice(0, 5).map((app) => (
              <Link key={app._id} to={`/student/applications/${app._id}`} className="card card-hover flex items-center gap-3 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <FileBadge className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink-950">{app.documentTypeName}</p>
                  <p className="text-[11.5px] text-ink-500">
                    {app.applicationNo} · {app.submittedAt ? relativeTime(app.submittedAt) : `updated ${relativeTime(app.updatedAt)}`}
                  </p>
                </div>
                <StatusPill status={app.status} />
              </Link>
            ))}
          </div>
        </section>

        <aside className="space-y-3">
          <Card className="p-4">
            <h3 className="text-[13.5px] font-bold text-ink-950">Available documents</h3>
            <div className="mt-3 space-y-2">
              {types.map((type) => (
                <Link
                  key={type.code}
                  to={`/student/new?type=${type.code}`}
                  className="flex items-center justify-between rounded-xl border border-ink-200/70 bg-surface-2/60 px-3 py-2 text-[12.5px] transition-colors hover:border-brand-400/50 hover:bg-brand-500/10"
                >
                  <span className="font-medium text-ink-800">{type.name}</span>
                  <span className="text-[11px] text-ink-500">{type.processingDays}d</span>
                </Link>
              ))}
            </div>
          </Card>

          <Card cyber className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UserAvatar user={user} photoUrl={photoUrl} size="md" className="bg-white/15 text-white ring-1 ring-white/25" />
                <div>
                  <h3 className="text-[13.5px] font-bold text-white">Verified student identity</h3>
                  <p className="text-[11px] text-emerald-200/75">{profile?.department}</p>
                </div>
              </div>
              <Link to="/profile" className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20">
                Edit
              </Link>
            </div>
            <dl className="mt-3 space-y-1.5 text-[12.5px]">
              <div className="flex justify-between gap-2"><dt className="text-emerald-200/75">Name</dt><dd className="font-medium text-white">{profile?.fullName}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-emerald-200/75">Enrollment</dt><dd className="font-mono text-emerald-100">{profile?.enrollmentNo}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-emerald-200/75">Academic year</dt><dd className="font-medium text-white">{profile?.academicYear}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-emerald-200/75">Joined</dt><dd className="font-medium text-white">{formatDate(profile?.createdAt)}</dd></div>
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  );
}
