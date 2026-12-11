import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check, CheckCircle2, ChevronRight, Upload, FileBadge, Sparkles, Loader2,
  ShieldCheck, ScanLine, Trash2, Save
} from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { formatBytes, titleCase } from '../../utils/format.js';
import { AlertBanner, BackButton, Button, Card, DetailList, Field, Input, Select, Skeleton, Textarea } from '../../components/ui/index.js';

const STEPS = ['Document', 'Details & files', 'Review'];

export default function NewApplication() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();

  const draftId = params.get('draft');
  const resumed = Boolean(draftId);

  const [types, setTypes] = useState(null);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(null);
  const [application, setApplication] = useState(null);
  const [formData, setFormData] = useState({});
  const [files, setFiles] = useState({});
  const [uploads, setUploads] = useState({});
  const [previews, setPreviews] = useState({});
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(resumed);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    // When switching back to /student/new without ?draft=, clear any stale draft state.
    if (!draftId) {
      setLoadingDraft(false);
      setError('');
      setStep(0);
      setSelected(null);
      setApplication(null);
      setFormData({});
      setUploads({});
      setFiles({});
      setPreviews({});
    }

    api.get('/public/document-types').then((list) => {
      if (cancelled) return;
      setTypes(list);
      const code = params.get('type');
      if (!params.get('draft') && code) {
        const found = list.find((t) => t.code === code);
        if (found) setSelected(found);
      }
    }).catch(() => {
      if (!cancelled) setTypes([]);
    });

    // Resume an existing draft: load the saved answers and files into the form.
    if (draftId) {
      setLoadingDraft(true);
      setError('');
      api.get(`/student/applications/${draftId}`)
        .then((res) => {
          if (cancelled) return;
          if (!res?.application || !res?.documentType) {
            throw new Error('This draft could not be loaded.');
          }
          if (res.application.status !== 'DRAFT') {
            navigate(`/student/applications/${draftId}`, { replace: true });
            return;
          }
          setSelected(res.documentType);
          setApplication(res.application);
          setFormData(res.application.formData || {});
          setUploads(Object.fromEntries((res.attachments || []).map((a) => [a.requirementKey, a])));
          setFiles({});
          setPreviews({});
          setStep(1);
        })
        .catch((err) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoadingDraft(false);
        });
      return () => { cancelled = true; };
    }

    // "Duplicate as new" copies the answers of a previous application, not its files.
    const fromId = params.get('from');
    if (fromId) {
      api.get(`/student/applications/${fromId}`)
        .then((res) => {
          if (!cancelled && res?.application?.formData) setFormData(res.application.formData);
        })
        .catch(() => {});
    }

    return () => { cancelled = true; };
  }, [params, draftId, navigate]);

  const missing = useMemo(() => {
    if (!selected) return [];
    return (selected.formFields || [])
      .filter((f) => f.required)
      .filter((f) => !String(formData[f.key] ?? '').trim())
      .map((f) => f.label);
  }, [selected, formData]);

  const missingFiles = useMemo(() => {
    if (!selected) return [];
    return (selected.requirements || [])
      .filter((r) => r.required)
      .filter((r) => !uploads[r.key])
      .map((r) => r.label);
  }, [selected, uploads]);

  const startDraft = async () => {
    if (application && application.documentTypeCode === selected.code) {
      setStep(1);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/student/applications', { documentTypeCode: selected.code, formData });
      setApplication(res.application);
      setUploads({});
      setFiles({});
      setPreviews({});
      setStep(1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (requirement, file) => {
    if (!application) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error(`${requirement.label} must be smaller than 4 MB.`);
      return;
    }
    setFiles((f) => ({ ...f, [requirement.key]: file }));
    setPreviews((p) => ({ ...p, [requirement.key]: null }));
    const form = new FormData();
    form.append('requirementKey', requirement.key);
    form.append('file', file);

    try {
      const res = await api.upload(`/student/applications/${application._id}/attachments`, form);
      setUploads((u) => ({ ...u, [requirement.key]: res.attachment }));
      toast.success(`${requirement.label} uploaded`);
    } catch (err) {
      setFiles((f) => ({ ...f, [requirement.key]: null }));
      toast.error(err.message);
    }
  };

  const runPreview = async (requirement, file) => {
    if (file.size > 4 * 1024 * 1024) {
      setPreviews((p) => ({ ...p, [requirement.key]: { loading: false, error: 'File must be smaller than 4 MB.' } }));
      return;
    }
    setPreviews((p) => ({ ...p, [requirement.key]: { loading: true } }));
    const form = new FormData();
    form.append('file', file);
    form.append('fullName', profile?.fullName || '');
    form.append('enrollmentNo', profile?.enrollmentNo || '');
    try {
      const res = await api.upload('/ai/preview', form);
      setPreviews((p) => ({ ...p, [requirement.key]: { loading: false, data: res } }));
    } catch (err) {
      setPreviews((p) => ({ ...p, [requirement.key]: { loading: false, error: err.message } }));
    }
  };

  const persistDetails = async () => {
    if (!application) return;
    const res = await api.patch(`/student/applications/${application._id}`, { formData });
    if (res?.application) setApplication(res.application);
  };

  const goReview = async () => {
    if (busy || saving) return;
    setBusy(true);
    setError('');
    try {
      await persistDetails();
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveAndExit = async () => {
    if (busy || saving) return;
    setSaving(true);
    setError('');
    try {
      await persistDetails();
      toast.success('Draft saved. You can continue it any time.');
      navigate(`/student/applications/${application._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Existing drafts have no local File object, so fetch their saved bytes once
  // before running the same preview analysis as a freshly picked file.
  const checkFile = async (requirement) => {
    const local = files[requirement.key];
    if (local) return runPreview(requirement, local);
    const existing = uploads[requirement.key];
    if (!existing || !application) return;

    setPreviews((p) => ({ ...p, [requirement.key]: { loading: true } }));
    try {
      const res = await api.raw(`/student/applications/${application._id}/attachments/${existing._id}`);
      const blob = await res.blob();
      const file = new File([blob], existing.originalName || 'document', {
        type: existing.contentType || 'application/octet-stream'
      });
      await runPreview(requirement, file);
    } catch (err) {
      setPreviews((p) => ({ ...p, [requirement.key]: { loading: false, error: err.message } }));
    }
  };

  const removeFile = async (requirement) => {
    const existing = uploads[requirement.key];
    if (!existing || !application) return;
    try {
      await api.del(`/student/applications/${application._id}/attachments/${existing._id}`);
      setUploads((u) => {
        const next = { ...u };
        delete next[requirement.key];
        return next;
      });
      setFiles((f) => ({ ...f, [requirement.key]: null }));
      setPreviews((p) => ({ ...p, [requirement.key]: null }));
      toast.success(`${requirement.label} removed`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/student/applications/${application._id}/submit`);
      toast.success('Application submitted. The department will review it.');
      navigate(`/student/applications/${application._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const goBack = async () => {
    if (busy || saving) return undefined;
    if (step === 0) return navigate('/student');
    if (resumed && step === 1) {
      // Keep edits made in this session instead of silently dropping them.
      setSaving(true);
      setError('');
      try {
        await persistDetails();
        navigate(`/student/applications/${draftId}`);
      } catch (err) {
        setError(err.message);
      } finally {
        setSaving(false);
      }
      return undefined;
    }
    return setStep(step - 1);
  };

  return (
    <div className="animate-in mx-auto max-w-3xl">
      <div className="mb-6">
        <BackButton onClick={goBack} label={step === 0 ? 'Dashboard' : resumed && step === 1 ? 'Application' : 'Back'} />
        <h1 className="text-[22px] font-bold tracking-tight text-ink-900">
          {resumed ? 'Complete your draft' : 'New application'}
        </h1>
        <p className="mt-1 text-[12.5px] text-ink-500">
          {resumed && application
            ? `${application.applicationNo} · saved as a draft. Nothing is sent to the department until you submit.`
            : 'Pick a document, fill what it needs and attach the supporting files.'}
        </p>
        <div className="mt-4 flex items-center gap-2">
          {STEPS.map((label, index) => (
            <div key={label} className="flex min-w-0 flex-1 items-center gap-2">
              <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${index < step ? 'bg-emerald-500 text-white' : index === step ? 'bg-brand-600 text-white' : 'bg-ink-200 text-ink-500'}`}>
                {index < step ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </div>
              <span className={`truncate text-[11.5px] font-semibold sm:text-[12px] ${index === step ? 'text-ink-900' : 'text-ink-500'}`}>{label}</span>
              {index < STEPS.length - 1 && <div className="h-px flex-1 bg-ink-200" />}
            </div>
          ))}
        </div>
      </div>

      {error && (
        <AlertBanner tone="error" className="mb-4">{error}</AlertBanner>
      )}

      {loadingDraft && (
        <div className="space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-56" />
        </div>
      )}

      {!loadingDraft && step === 0 && !(resumed && error) && (
        <div>
          {!types && <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            {types?.map((type) => (
              <button
                key={type.code}
                onClick={() => { setSelected(type); setFormData({}); }}
                className={`card p-4 text-left transition-all ${selected?.code === type.code ? 'border-brand-400/70 ring-2 ring-brand-500/30' : 'hover:border-brand-400/40'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                    <FileBadge className="h-5 w-5" />
                  </div>
                  {selected?.code === type.code && <Check className="h-4 w-4 text-brand-500" />}
                </div>
                <p className="mt-2.5 text-[14px] font-bold text-ink-950">{type.name}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{type.description}</p>
                <p className="mt-2 text-[11px] font-medium text-ink-400">{type.processingDays} working days · {type.requirements?.length || 0} file(s)</p>
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <Button disabled={!selected} loading={busy} onClick={startDraft} icon={ChevronRight}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 1 && selected && (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-bold text-ink-900">Your details</h2>
            <p className="mt-0.5 text-[12px] text-ink-500">These come from your student record and are frozen when the document is issued.</p>
            <div className="mt-3 grid gap-2 rounded-xl border border-ink-200/70 bg-surface-2/80 p-3 text-[12.5px] sm:grid-cols-2">
              {[
                ['Name', profile?.fullName],
                ['Enrollment', profile?.enrollmentNo],
                ['Department', profile?.department],
                ['Year', `${profile?.yearOfStudy} · ${profile?.academicYear}`]
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2 sm:block">
                  <span className="text-ink-500">{label}</span>
                  <p className="font-semibold text-ink-800">{value || '—'}</p>
                </div>
              ))}
            </div>
          </Card>

          {selected.formFields?.length > 0 && (
            <Card className="space-y-4 p-5">
              <h2 className="text-[14px] font-bold text-ink-900">Application details</h2>
              {selected.formFields.map((field) => (
                <Field key={field.key} label={field.label} required={field.required} hint={field.help}>
                  {field.type === 'select' ? (
                    <Select value={formData[field.key] || ''} onChange={(e) => setFormData({ ...formData, [field.key]: e.target.value })}>
                      <option value="">Select…</option>
                      {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                    </Select>
                  ) : field.type === 'textarea' ? (
                    <Textarea value={formData[field.key] || ''} onChange={(e) => setFormData({ ...formData, [field.key]: e.target.value })} placeholder={field.placeholder} />
                  ) : (
                    <Input
                      type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                      value={formData[field.key] || ''}
                      onChange={(e) => setFormData({ ...formData, [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                    />
                  )}
                </Field>
              ))}
            </Card>
          )}

          {selected.requirements?.length > 0 && (
            <Card className="p-5">
              <h2 className="text-[14px] font-bold text-ink-900">Supporting files</h2>
              <p className="mt-0.5 text-[12px] text-ink-500">PDF, JPG or PNG up to 4 MB. The file type is checked from the file contents, not the name.</p>
              <div className="mt-3 space-y-3">
                {selected.requirements.map((requirement) => {
                  const uploaded = uploads[requirement.key];
                  const preview = previews[requirement.key];
                  return (
                    <div key={requirement.key} className="rounded-xl border border-ink-200/70 bg-surface/40 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-semibold text-ink-800">
                            {requirement.label} {requirement.required && <span className="text-rose-500">*</span>}
                          </p>
                          <p className="text-[11px] text-ink-400">
                            Accepts {requirement.accept.join(', ').toUpperCase()} · max {requirement.maxSizeMB || 4} MB
                          </p>
                          {uploaded && (
                            <p className="mt-1 flex min-w-0 flex-wrap items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span className="max-w-[220px] truncate">{uploaded.originalName}</span>
                              <span className="text-emerald-600/70 dark:text-emerald-300/70">· {formatBytes(uploaded.size)}</span>
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {uploaded && (
                            <>
                              <Button size="sm" variant="ghost" icon={ScanLine} loading={preview?.loading} onClick={() => checkFile(requirement)}>
                                Check
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={Trash2}
                                onClick={() => removeFile(requirement)}
                                className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200"
                              >
                                Remove
                              </Button>
                            </>
                          )}
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-ink-200 bg-surface-2 px-2.5 py-1.5 text-[12px] font-semibold text-ink-800 transition-colors hover:border-brand-400/50 hover:bg-surface focus-within:ring-2 focus-within:ring-brand-500/40">
                            <Upload className="h-3.5 w-3.5" />
                            {uploaded ? 'Replace' : 'Upload'}
                            <input
                              type="file"
                              className="sr-only"
                              accept=".pdf,.jpg,.jpeg,.png"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) upload(requirement, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {preview?.loading && (
                        <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-ink-500"><Loader2 className="h-3 w-3 animate-spin" /> Reading the file…</p>
                      )}
                      {preview?.data && <PreviewPanel data={preview.data} />}
                      {preview?.error && <p className="mt-2 text-[11.5px] text-rose-600 dark:text-rose-300">{preview.error}</p>}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11.5px] text-ink-500">
              {missing.length ? `Still needed: ${missing.join(', ')}` : missingFiles.length ? `Still needed: ${missingFiles.join(', ')}` : 'All required details are in place.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={saveAndExit} loading={saving} disabled={busy} icon={Save}>
                Save &amp; close
              </Button>
              <Button onClick={goReview} loading={busy} disabled={saving || missing.length > 0 || missingFiles.length > 0} icon={ChevronRight}>
                Review
              </Button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && selected && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-600" />
              <h2 className="text-[14px] font-bold text-ink-900">Automatic checks will run on submit</h2>
            </div>
            <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-ink-600">
              <li>· Each file is hashed (SHA-256) and compared with earlier uploads for duplicates</li>
              <li>· Images are checked for manipulation cues</li>
              <li>· The office sees a risk score with the reasons, alongside your application</li>
            </ul>
          </Card>

          <Card className="divide-y divide-ink-200/60">
            <div className="p-5">
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-ink-500">Document</p>
              <p className="mt-1 text-[15px] font-bold text-ink-900">{selected.name}</p>
              <p className="text-[12px] text-ink-500">Application {application?.applicationNo}</p>
            </div>
            <div className="p-5">
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-ink-500">Details</p>
              <DetailList
                className="mt-2"
                items={Object.entries(formData)
                  .filter(([, v]) => v)
                  .map(([key, value]) => ({ key: `review-${key}`, label: titleCase(key), value: String(value) }))}
              />
            </div>
            <div className="p-5">
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-ink-500">Files</p>
              <ul className="mt-2 space-y-1.5">
                {Object.values(uploads).map((file) => (
                  <li key={file._id} className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="flex items-center gap-1.5 text-ink-700"><FileBadge className="h-3.5 w-3.5 text-ink-400" /> {file.originalName}</span>
                    <span className="font-mono text-[11px] text-ink-400">{file.sha256?.slice(0, 10)}…</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] text-ink-500">You can cancel a pending application later.</p>
            <Button onClick={submit} loading={busy} icon={ShieldCheck}>Submit application</Button>
          </div>
        </div>
      )}
    </div>
  );
}

const PreviewPanel = ({ data }) => (
  <div className="mt-2.5 space-y-2 rounded-xl border border-ink-200/70 bg-surface-2/80 p-3">
    <div className="flex flex-wrap gap-2 text-[11px]">
      <span className="rounded-md border border-ink-200 bg-surface px-1.5 py-0.5 font-mono text-ink-700">{data.file?.type}</span>
      <span className="rounded-md border border-ink-200 bg-surface px-1.5 py-0.5 text-ink-700">{formatBytes(data.file?.size)}</span>
      {data.phash && <span className="rounded-md border border-ink-200 bg-surface px-1.5 py-0.5 font-mono text-ink-700">hash {data.phash.slice(0, 8)}…</span>}
      {data.tamper?.available && (
        <span className={`rounded-md border px-1.5 py-0.5 font-semibold ${data.tamper.score >= 55 ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}>
          tamper cues {data.tamper.score}
        </span>
      )}
    </div>

    {data.ocr?.available ? (
      <div>
        <p className="text-[11px] font-semibold text-ink-700">
          Text read from the file{data.ocr.confidence != null ? ` (${data.ocr.confidence}% confidence)` : ''}
        </p>
        {data.ocr.match && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {Object.entries(data.ocr.match.matches || {}).map(([field, ok]) => (
              <span key={field} className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${ok === true ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : ok === false ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-ink-200 bg-surface text-ink-500'}`}>
                {field}: {ok === true ? 'matches' : ok === false ? 'mismatch' : 'not found'}
              </span>
            ))}
          </div>
        )}
        <p className="mt-1.5 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg border border-ink-200/70 bg-surface p-2 font-mono text-[10.5px] leading-relaxed text-ink-700 scrollbar-thin">
          {data.ocr.text || 'No text detected.'}
        </p>
      </div>
    ) : (
      <p className="text-[11px] text-ink-500">
        OCR not available ({data.ocr?.reason || 'disabled'}). Duplicate and forensics checks still ran.
      </p>
    )}
  </div>
);
