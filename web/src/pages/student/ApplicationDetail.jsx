import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Download, Eye, FileText, Clock, CheckCircle2, XCircle, AlertTriangle,
  ExternalLink, Ban, RefreshCw, CopyPlus, PencilLine, Send, ShieldCheck
} from 'lucide-react';
import api, { downloadPdf } from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { formatDate, titleCase } from '../../utils/format.js';
import {
  BackButton, Button, Card, DetailList, Modal, Skeleton, StatusPill, AttachmentModal, PdfModal, AlertBanner
} from '../../components/ui/index.js';
import AttachmentsCard from '../../components/applications/AttachmentsCard.jsx';

const TIMELINE_ICON = { DRAFT: FileText, PENDING: Clock, APPROVED: CheckCircle2, REJECTED: XCircle, CANCELLED: Ban };

export default function ApplicationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState(null);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);

  const load = () => {
    api.get(`/student/applications/${id}`).then(setData).catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, [id]);

  if (error) {
    return (
      <div className="card p-6 text-center">
        <p className="text-[13.5px] text-rose-700 dark:text-rose-300">{error}</p>
        <Link to="/student/applications" className="mt-3 inline-block text-[12.5px] font-semibold text-brand-600 dark:text-brand-300">Back to applications</Link>
      </div>
    );
  }

  if (!data) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  const { application, documentType, attachments, issued } = data;

  // A draft can be submitted from here only after the same checks the API
  // enforces on submit: required form answers and required files.
  const requiredFields = (documentType?.formFields || []).filter((field) => field.required);
  const missingFieldLabels = requiredFields
    .filter((field) => !String(application.formData?.[field.key] ?? '').trim())
    .map((field) => field.label);
  const requiredFiles = (documentType?.requirements || []).filter((requirement) => requirement.required);
  const uploadedKeys = new Set((attachments || []).map((file) => file.requirementKey));
  const missingFileLabels = requiredFiles
    .filter((requirement) => !uploadedKeys.has(requirement.key))
    .map((requirement) => requirement.label);
  const readyToSubmit = Boolean(documentType) && missingFieldLabels.length === 0 && missingFileLabels.length === 0;
  const missingLabels = [...missingFieldLabels, ...missingFileLabels];

  const submitDraft = async () => {
    setSubmitting(true);
    try {
      await api.post(`/student/applications/${id}/submit`);
      toast.success('Application submitted for review');
      setConfirmSubmit(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await api.post(`/student/applications/${id}/cancel`);
      toast.success('Application cancelled');
      setConfirmCancel(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-in mx-auto max-w-4xl">
      <BackButton onClick={() => navigate('/student/applications')} label="All applications" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-ink-900">{application.documentTypeName}</h1>
          <p className="mt-1 font-mono text-[12.5px] text-ink-500">{application.applicationNo}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill status={application.status} />
          {['DRAFT', 'PENDING'].includes(application.status) && (
            <Button size="sm" variant="secondary" icon={Ban} onClick={() => setConfirmCancel(true)}>Cancel</Button>
          )}
          {['REJECTED', 'CANCELLED'].includes(application.status) && (
            <Link to={`/student/new?type=${application.documentTypeCode}&from=${application._id}`}>
              <Button size="sm" variant="secondary" icon={CopyPlus}>Duplicate as new</Button>
            </Link>
          )}
        </div>
      </div>

      {application.status === 'DRAFT' && (
        <Card className="mt-5 border-brand-500/35 bg-gradient-to-br from-brand-500/10 to-surface/80 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
                <PencilLine className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-ink-950">Draft — not submitted yet</p>
                <p className="mt-0.5 max-w-xl text-[12px] leading-relaxed text-ink-600">
                  Your answers and files are saved. Finish the draft when you are ready, then submit it to the department for review.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="rounded-md border border-ink-200 bg-surface/80 px-2 py-0.5 text-ink-600">
                    Details {requiredFields.length - missingFieldLabels.length}/{requiredFields.length}
                  </span>
                  <span className="rounded-md border border-ink-200 bg-surface/80 px-2 py-0.5 text-ink-600">
                    Files {requiredFiles.length - missingFileLabels.length}/{requiredFiles.length}
                  </span>
                  {readyToSubmit && (
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      Ready to submit
                    </span>
                  )}
                </div>
                {!readyToSubmit && (
                  <p className="mt-2 text-[11.5px] text-ink-500">
                    {missingLabels.length
                      ? `Still needed: ${missingLabels.join(', ')}`
                      : 'This document type is no longer available. Start a new application instead.'}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/student/new?draft=${application._id}`}>
                <Button size="sm" variant="secondary" icon={PencilLine}>Edit draft</Button>
              </Link>
              <Button
                size="sm"
                icon={Send}
                disabled={!readyToSubmit}
                title={readyToSubmit ? 'Submit this draft to the department' : 'Complete the required details and files first'}
                onClick={() => setConfirmSubmit(true)}
              >
                Submit for review
              </Button>
            </div>
          </div>
        </Card>
      )}

      {application.status === 'APPROVED' && issued && (
        <Card className="mt-5 border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-surface/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-emerald-700 dark:text-emerald-300">Document issued</p>
                <p className="font-mono text-[12px] text-emerald-800 dark:text-emerald-200">{issued.documentNumber}</p>
                <p className="mt-0.5 text-[11.5px] text-emerald-700/85 dark:text-emerald-300/85">
                  Signed {formatDate(issued.issueDate)} · {issued.signatureAlgorithm} · key {issued.signingKeyFingerprint?.slice(0, 12)}…
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={Eye} onClick={() => setPdfPreviewOpen(true)}>
                Preview PDF
              </Button>
              <Button icon={Download} onClick={() => downloadPdf(`/api/student/documents/${issued._id}/download`, `${issued.documentNumber.replace(/\//g, '-')}.pdf`).catch((e) => toast.error(e.message))}>
                Download PDF
              </Button>
              <Link to={`/verify/${issued.verificationToken}`} target="_blank">
                <Button variant="secondary" icon={ExternalLink}>Public verify page</Button>
              </Link>
            </div>
          </div>
          {issued.isValid === false && (
            <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] font-medium text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" /> This document was revoked: {issued.revocationReason}
            </p>
          )}
        </Card>
      )}

      {application.status === 'REJECTED' && (
        <Card className="mt-5 border-rose-500/30 bg-rose-500/10 p-4">
          <p className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">Rejected by {application.decidedByName}</p>
          <p className="mt-1 text-[12.5px] text-rose-700/90 dark:text-rose-200">{application.remarks}</p>
        </Card>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[13.5px] font-bold text-ink-900">Application details</h2>
            <DetailList
              className="mt-3"
              divided
              items={[
                ...Object.entries(application.formData || {})
                  .filter(([, v]) => v)
                  .map(([key, value]) => ({ key: `form-${key}`, label: titleCase(key), value: String(value) })),
                { key: 'snapshot-student', label: 'Student', value: application.profileSnapshot?.fullName || '—' },
                { key: 'snapshot-enrollment', label: 'Enrollment', value: application.profileSnapshot?.enrollmentNo || '—', mono: true },
                { key: 'snapshot-submitted', label: 'Submitted', value: formatDate(application.submittedAt, true) },
              ]}
            />
          </Card>

          <AttachmentsCard files={attachments} onPreview={setPreview} />
        </div>

        <Card className="h-fit p-5">
          <h2 className="text-[13.5px] font-bold text-ink-950">Timeline</h2>
          <ol className="mt-3 space-y-3">
            {application.timeline?.map((entry, index) => {
              const Icon = TIMELINE_ICON[entry.status] || Clock;
              const last = index === application.timeline.length - 1;
              return (
                <li key={index} className="flex gap-2.5">
                  <div className="flex flex-col items-center">
                    <div className={`flex h-6 w-6 items-center justify-center rounded-full ${last ? 'brand-gradient text-white' : 'border border-ink-200 bg-surface-2 text-ink-500'}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    {!last && <div className="mt-1 h-full w-px flex-1 bg-ink-200" />}
                  </div>
                  <div className="pb-3">
                    <p className="text-[12.5px] font-semibold text-ink-800">{titleCase(entry.status)}</p>
                    <p className="text-[11px] text-ink-500">{formatDate(entry.at, true)} · {entry.by}</p>
                    {entry.note && <p className="mt-0.5 text-[11.5px] text-ink-600">{entry.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={load} className="mt-1 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 hover:text-brand-600">
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </Card>
      </div>

      <Modal
        open={confirmCancel}
        onClose={() => { if (!busy) setConfirmCancel(false); }}
        dismissable={!busy}
        title="Cancel this application?"
        description="The department will no longer see it in the queue. You can start a new one."
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep it</Button>
            <Button variant="danger" loading={busy} onClick={cancel}>Cancel application</Button>
          </>
        }
      >
        <p className="text-[13px] text-ink-600">{application.documentTypeName} · {application.applicationNo}</p>
      </Modal>

      <Modal
        open={confirmSubmit}
        onClose={() => { if (!submitting) setConfirmSubmit(false); }}
        dismissable={!submitting}
        title="Submit this application?"
        description="The department will review it from their queue. Details and files can no longer be edited once submitted."
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setConfirmSubmit(false)}>Keep editing</Button>
            <Button icon={ShieldCheck} loading={submitting} disabled={!readyToSubmit} onClick={submitDraft}>Submit for review</Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <p className="text-[13px] text-ink-700">
            {application.documentTypeName} · <span className="font-mono text-[12px]">{application.applicationNo}</span>
          </p>
          <div className="rounded-xl border border-ink-200/70 bg-surface-2/70 p-3 text-[12.5px] text-ink-600">
            <p className="font-semibold text-ink-800">What happens next</p>
            <ul className="mt-1.5 space-y-1">
              <li>· Required details and files are checked one last time.</li>
              <li>· Duplicate hashes and image tamper cues are scored.</li>
              <li>· The office receives the application with a risk summary.</li>
            </ul>
          </div>
          {!readyToSubmit && (
            <AlertBanner tone="warning">
              {missingLabels.length
                ? `Still needed: ${missingLabels.join(', ')}`
                : 'This document type is no longer available.'}
            </AlertBanner>
          )}
        </div>
      </Modal>

      <AttachmentModal
        file={preview}
        src={preview ? `/api/student/applications/${application._id}/attachments/${preview._id}` : ''}
        onClose={() => setPreview(null)}
      />

      {issued && (
        <PdfModal
          open={pdfPreviewOpen}
          title={`${issued.documentNumber} · ${application.documentTypeName}`}
          downloadName={`${issued.documentNumber.replace(/\//g, '-')}.pdf`}
          fetchPdf={() => api.raw(`/student/documents/${issued._id}/download`).then((r) => r.blob())}
          onClose={() => setPdfPreviewOpen(false)}
        />
      )}
    </div>
  );
}
