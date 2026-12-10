import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CheckCircle2, XCircle, Download, Eye, Sparkles, AlertTriangle,
  RefreshCw, Loader2, Ban
} from 'lucide-react';
import api, { downloadPdf } from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { formatBytes, formatDate, titleCase } from '../../utils/format.js';
import { Button, Card, ConfirmModal, Field, Modal, RiskBadge, RiskGauge, Skeleton, StatusPill, Textarea, AttachmentModal, PdfModal } from '../../components/ui/index.js';
import AiSummary from '../../components/ai/AiSummary.jsx';

export default function Review() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [reanalyzing, setReanalyzing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [confirmDecision, setConfirmDecision] = useState('');
  const [mlFeedbackBusy, setMlFeedbackBusy] = useState(false);

  const load = () => api.get(`/staff/applications/${id}`).then(setData).catch((err) => setError(err.message));
  useEffect(() => {
    load();
  }, [id]);

  if (error) return <div className="card p-6 text-center text-[13.5px] text-rose-700">{error}</div>;
  if (!data) return <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;

  const { application, attachments, issued, documentType } = data;
  const ai = application.ai || {};
  const pending = application.status === 'PENDING';

  const decide = async (action) => {
    setBusy(action);
    setActionError('');
    try {
      if (action === 'approve') {
        await api.post(`/staff/applications/${id}/approve`, { remarks: remarks || 'Approved' });
        toast.success('Approved and document issued');
      } else {
        await api.post(`/staff/applications/${id}/reject`, { remarks });
        toast.success('Application rejected');
      }
      setConfirmDecision('');
      await load();
      setRemarks('');
    } catch (err) {
      // Keep the reason on screen: a toast disappears before it can be read.
      setActionError(err.message);
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const reanalyze = async () => {
    setReanalyzing(true);
    try {
      const res = await api.post(`/ai/applications/${id}/analyze`);
      setData({ ...data, application: { ...application, ai: res.ai } });
      toast.success('Analysis re-run');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReanalyzing(false);
    }
  };

  const sendMlFeedback = async (label) => {
    setMlFeedbackBusy(true);
    try {
      const res = await api.post('/ai/ml/feedback', { applicationId: id, label });
      const acc = res?.model?.cv_accuracy ? ` (${Math.round(res.model.cv_accuracy * 100)}% CV acc)` : '';
      toast.success(
        res?.synced
          ? `ML model retrained on ${res.feedbackSamples} feedback sample(s)${acc}`
          : 'Training sample recorded for next ML sync'
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setMlFeedbackBusy(false);
    }
  };

  const revoke = async () => {
    setBusy('revoke');
    try {
      await api.post(`/staff/documents/${issued._id}/revoke`, { reason: revokeReason });
      toast.success('Document revoked');
      setRevokeOpen(false);
      setRevokeReason('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="animate-in mx-auto max-w-5xl">
      <button onClick={() => navigate('/staff')} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-500 hover:text-ink-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to queue
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-ink-900">{application.documentTypeName}</h1>
          <p className="mt-1 text-[12.5px] text-ink-500">
            <span className="font-mono">{application.applicationNo}</span> · {application.profileSnapshot.fullName} · {application.profileSnapshot.enrollmentNo}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill status={application.status} />
          <RiskBadge level={ai.level} score={ai.score} />
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[13.5px] font-bold text-ink-900">Applicant</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-[12.5px] sm:grid-cols-2">
              {[
                ['Name', application.profileSnapshot.fullName],
                ['Enrollment', application.profileSnapshot.enrollmentNo],
                ['Department', application.profileSnapshot.department],
                ['Year', application.profileSnapshot.yearOfStudy],
                ['Academic year', application.profileSnapshot.academicYear],
                ['Submitted', formatDate(application.submittedAt, true)]
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] uppercase tracking-wide text-ink-400">{label}</dt>
                  <dd className="font-medium text-ink-800">{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-[13.5px] font-bold text-ink-900">Declared details</h2>
            <dl className="mt-3 space-y-2 text-[12.5px]">
              {Object.entries(application.formData || {}).filter(([, v]) => v).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3 border-b border-ink-200/60 pb-1.5">
                  <dt className="text-ink-500">{titleCase(key)}</dt>
                  <dd className="text-right font-medium text-ink-800">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-[13.5px] font-bold text-ink-900">Supporting files</h2>
            {attachments.length === 0 && <p className="mt-2 text-[12.5px] text-ink-500">No files attached.</p>}
            <div className="mt-3 space-y-2">
              {attachments.map((file) => (
                <div key={file._id} className="flex items-center gap-3 rounded-xl border border-ink-200/60 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-ink-800">{file.originalName}</p>
                    <p className="text-[11px] text-ink-400">
                      {file.requirementLabel} · {formatBytes(file.size)} · sha256 {file.sha256.slice(0, 12)}…
                    </p>
                  </div>
                  <button onClick={() => setPreview(file)} className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900" aria-label="Preview">
                    <Eye className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <AiSummary applicationId={id} onUseRemarks={(text) => setRemarks(text)} />

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-ink-200/70 bg-surface-2/60 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-500" />
                <h2 className="text-[13px] font-bold text-ink-950">Automatic review</h2>
              </div>
              <button onClick={reanalyze} disabled={reanalyzing} className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900" aria-label="Re-run analysis">
                {reanalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              </button>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between gap-3">
                <RiskGauge score={ai.score ?? 0} level={ai.level || 'LOW'} size={92} />
                <div className="text-right">
                  <RiskBadge level={ai.level} score={ai.score} showScore={false} />
                  <p className="mt-1.5 max-w-[150px] text-[10.5px] leading-relaxed text-ink-500">
                    Advisory only — the decision stays with you.
                  </p>
                </div>
              </div>

              {ai.reasons?.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {ai.reasons.map((reason) => (
                    <li key={reason.code} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
                      <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">{reason.label}</p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-amber-800/90 dark:text-amber-200/90">{reason.detail}</p>
                      <p className="mt-1 font-mono text-[10.5px] text-amber-700 dark:text-amber-300">+{reason.weight} · {reason.code}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[12px] text-emerald-700 dark:text-emerald-300">
                  No risk signals fired on this application.
                </p>
              )}

              <div className="mt-3 space-y-1.5 text-[11.5px]">
                <SignalRow label="Duplicate check" value={ai.duplicates ? `${ai.duplicates.crossStudent?.length || 0} cross-student match(es)` : 'not run'} ok={!ai.duplicates?.crossStudent?.length} />
                <SignalRow label="Text vs declared" value={ai.ocr?.available ? (ai.ocr.mismatches > 0 ? `${ai.ocr.mismatches} mismatch(es)` : 'fields match') : (ai.ocr?.reason || 'not available')} ok={ai.ocr?.available ? ai.ocr.mismatches === 0 : null} />
                <SignalRow label="Image forensics" value={ai.tamper?.available ? `score ${ai.tamper.score}` : 'not available'} ok={ai.tamper?.available ? ai.tamper.score < 55 : null} />
                <SignalRow
                  label="Python ML model"
                  value={ai.ml?.used ? `${Math.round((ai.ml.fraudProbability || 0) * 100)}% risk · v${ai.ml.modelVersion || '2.0'}` : (ai.ml?.reason || 'fallback heuristics')}
                  ok={ai.ml?.used ? ai.ml.predictedLabel === 0 : null}
                />
                <SignalRow label="Cloud review" value={ai.cloud?.used ? 'summary added' : (ai.cloud?.reason || 'disabled')} ok={ai.cloud?.used ? true : null} />
              </div>

              {ai.ml?.used && ai.ml.topFactors?.length > 0 && (
                <div className="mt-3 rounded-xl border border-ink-200/70 bg-surface-2/70 p-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-500">
                    Top ML Factors ({ai.ml.modelName})
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {ai.ml.topFactors.slice(0, 3).map((factor) => (
                      <div key={factor.feature} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-ink-700">{factor.label}</span>
                        <span className={`shrink-0 font-mono font-semibold ${factor.impact === 'risk' ? 'text-rose-600 dark:text-rose-300' : 'text-emerald-600 dark:text-emerald-300'}`}>
                          {factor.value} ({Math.round(factor.importance * 100)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ai.ml?.features && (
                <div className="mt-3 rounded-xl border border-ink-200/70 bg-surface-2/60 p-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-500">Train ML from review</p>
                  <div className="mt-1.5 flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1" loading={mlFeedbackBusy} onClick={() => sendMlFeedback(0)}>
                      Mark Authentic
                    </Button>
                    <Button size="sm" variant="subtle" className="flex-1" loading={mlFeedbackBusy} onClick={() => sendMlFeedback(1)}>
                      Flag Suspicious
                    </Button>
                  </div>
                </div>
              )}

              {ai.ocr?.available && ai.ocr.extracted && (
                <details className="mt-3 rounded-xl border border-ink-200/70 bg-surface-2/80 p-2.5">
                  <summary className="cursor-pointer text-[11.5px] font-semibold text-ink-800">Extracted text</summary>
                  <pre className="mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[10.5px] text-ink-600 scrollbar-thin">
                    {JSON.stringify(ai.ocr.extracted, null, 2)}
                  </pre>
                </details>
              )}

              {ai.tamper?.cues?.length > 0 && (
                <ul className="mt-2 space-y-0.5">
                  {ai.tamper.cues.map((cue) => (
                    <li key={cue} className="text-[11px] text-ink-500">· {cue}</li>
                  ))}
                </ul>
              )}

              <p className="mt-3 text-[10.5px] leading-relaxed text-ink-400">
                Advisory only. These signals never approve or reject anything by themselves — the decision stays with you.
              </p>
            </div>
          </Card>

          {pending && (
            <Card className="p-4">
              <h2 className="text-[13px] font-bold text-ink-950">Decision</h2>
              {actionError && (
                <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11.5px] leading-relaxed text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
              <Field label="Remarks" className="mt-2.5">
                <Textarea rows={3} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Required when rejecting. Stored with the application." />
              </Field>
              <div className="mt-3 flex gap-2">
                <Button variant="success" className="flex-1" icon={CheckCircle2} loading={busy === 'approve'} onClick={() => setConfirmDecision('approve')}>
                  Approve
                </Button>
                <Button variant="danger" className="flex-1" icon={XCircle} loading={busy === 'reject'} disabled={remarks.trim().length < 5} onClick={() => setConfirmDecision('reject')}>
                  Reject
                </Button>
              </div>
              {remarks.trim().length < 5 && <p className="mt-1.5 text-[11px] text-ink-500">A reason of at least 5 characters is needed to reject.</p>}
            </Card>
          )}

          {issued && (
            <Card className="p-4">
              <h2 className="text-[13px] font-bold text-ink-900">Issued document</h2>
              <p className="mt-1 font-mono text-[12px] text-ink-600">{issued.documentNumber}</p>
              <p className="mt-0.5 text-[11.5px] text-ink-500">
                {formatDate(issued.issueDate)} · {issued.isValid ? 'Valid' : 'Revoked'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={Eye} onClick={() => setPdfPreviewOpen(true)}>
                  Preview
                </Button>
                <Button size="sm" icon={Download} onClick={() => downloadPdf(`/api/staff/documents/${issued._id}/download`, `${issued.documentNumber.replace(/\//g, '-')}.pdf`).catch((e) => toast.error(e.message))}>
                  PDF
                </Button>
                {issued.isValid && (
                  <Button size="sm" variant="secondary" icon={Ban} onClick={() => setRevokeOpen(true)}>Revoke</Button>
                )}
              </div>
              {!issued.isValid && (
                <p className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11.5px] text-rose-700 dark:text-rose-300">
                  Revoked by {issued.revokedByName}: {issued.revocationReason}
                </p>
              )}
            </Card>
          )}

          {!pending && application.remarks && (
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Decision remarks</p>
              <p className="mt-1 text-[12.5px] text-ink-700">{application.remarks}</p>
              <p className="mt-1 text-[11px] text-ink-400">{application.decidedByName} · {formatDate(application.decidedAt, true)}</p>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        title="Revoke this document"
        description="Public verification will immediately report the document as revoked."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={busy === 'revoke'} disabled={revokeReason.trim().length < 10} onClick={revoke}>Revoke document</Button>
          </>
        }
      >
        <Field label="Reason (recorded permanently)" required>
          <Textarea rows={3} value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="e.g. Issued against the wrong academic year" />
        </Field>
        <p className="mt-1.5 text-[11.5px] text-ink-500">Minimum 10 characters. Shown to anyone who verifies the document.</p>
      </Modal>

      <AttachmentModal
        file={preview}
        src={preview ? `/api/staff/applications/${application._id}/attachments/${preview._id}` : ''}
        onClose={() => setPreview(null)}
      />

      {issued && (
        <PdfModal
          open={pdfPreviewOpen}
          title={`${issued.documentNumber} · ${application.documentTypeName}`}
          downloadName={`${issued.documentNumber.replace(/\//g, '-')}.pdf`}
          fetchPdf={() => api.raw(`/staff/documents/${issued._id}/download`).then((r) => r.blob())}
          onClose={() => setPdfPreviewOpen(false)}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmDecision)}
        onClose={() => setConfirmDecision('')}
        onConfirm={() => decide(confirmDecision)}
        title={confirmDecision === 'approve' ? 'Approve & issue signed certificate?' : 'Reject this application?'}
        description={`${application.applicationNo} · ${application.profileSnapshot?.fullName}`}
        confirmLabel={confirmDecision === 'approve' ? 'Approve & sign' : 'Reject application'}
        variant={confirmDecision === 'approve' ? 'success' : 'danger'}
        loading={Boolean(busy)}
      >
        <p className="text-[12.5px] leading-relaxed text-ink-700">
          {confirmDecision === 'approve'
            ? 'Approving freezes the student snapshot, signs the PDF with RSA-2048, and appends the certificate to the public transparency chain.'
            : `Rejection reason: "${remarks}"`}
        </p>
      </ConfirmModal>
    </div>
  );
}

const SignalRow = ({ label, value, ok }) => (
  <div className="flex items-center justify-between gap-2 rounded-lg border border-ink-200/60 px-2.5 py-1.5">
    <span className="text-ink-600">{label}</span>
    <span className={`text-right font-medium ${ok === true ? 'text-emerald-700' : ok === false ? 'text-rose-700' : 'text-ink-500'}`}>{value}</span>
  </div>
);
