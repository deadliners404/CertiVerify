import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check, ChevronRight, Upload, X, FileBadge, Sparkles, Loader2, AlertTriangle,
  ShieldCheck, ScanLine, ArrowLeft
} from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { formatBytes, titleCase } from '../../utils/format.js';
import { Button, Card, Field, Input, Select, Skeleton, Textarea } from '../../components/ui/index.js';

const STEPS = ['Document', 'Details & files', 'Review'];

export default function NewApplication() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();

  const [types, setTypes] = useState(null);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(null);
  const [application, setApplication] = useState(null);
  const [formData, setFormData] = useState({});
  const [files, setFiles] = useState({});
  const [uploads, setUploads] = useState({});
  const [previews, setPreviews] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/public/document-types').then((list) => {
      setTypes(list);
      const code = params.get('type');
      if (code) {
        const found = list.find((t) => t.code === code);
        if (found) setSelected(found);
      }
    }).catch(() => setTypes([]));

    const fromId = params.get('from');
    if (fromId) {
      api.get(`/student/applications/${fromId}`)
        .then((res) => {
          if (res?.application?.formData) setFormData(res.application.formData);
        })
        .catch(() => {});
    }
  }, [params]);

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

  const goReview = async () => {
    setBusy(true);
    setError('');
    try {
      if (Object.keys(formData).length) {
        await api.patch(`/student/applications/${application._id}`, { formData });
      }
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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

  return (
    <div className="animate-in mx-auto max-w-3xl">
      <div className="mb-6">
        <button onClick={() => (step === 0 ? navigate('/student') : setStep(step - 1))} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-500 hover:text-ink-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {step === 0 ? 'Dashboard' : 'Back'}
        </button>
        <h1 className="text-[22px] font-bold tracking-tight text-ink-900">New application</h1>
        <div className="mt-4 flex items-center gap-2">
          {STEPS.map((label, index) => (
            <div key={label} className="flex flex-1 items-center gap-2">
              <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${index < step ? 'bg-emerald-500 text-white' : index === step ? 'bg-brand-600 text-white' : 'bg-ink-200 text-ink-500'}`}>
                {index < step ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </div>
              <span className={`text-[12px] font-semibold ${index === step ? 'text-ink-900' : 'text-ink-500'}`}>{label}</span>
              {index < STEPS.length - 1 && <div className="h-px flex-1 bg-ink-200" />}
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] text-rose-700 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {step === 0 && (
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
                    <div key={requirement.key} className="rounded-xl border border-ink-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-ink-800">
                            {requirement.label} {requirement.required && <span className="text-rose-500">*</span>}
                          </p>
                          <p className="text-[11px] text-ink-400">
                            Accepts {requirement.accept.join(', ').toUpperCase()} · max {requirement.maxSizeMB || 4} MB
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {uploaded && (
                            <>
                              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {formatBytes(uploaded.size)}
                              </span>
                              <Button size="sm" variant="ghost" icon={ScanLine} onClick={() => runPreview(requirement, files[requirement.key])}>
                                Check file
                              </Button>
                            </>
                          )}
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-ink-200 bg-surface-2 px-2.5 py-1.5 text-[12px] font-semibold text-ink-800 hover:border-brand-400/50">
                            <Upload className="h-3.5 w-3.5" />
                            {uploaded ? 'Replace' : 'Upload'}
                            <input
                              type="file"
                              className="hidden"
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
                      {preview?.error && <p className="mt-2 text-[11.5px] text-rose-600">{preview.error}</p>}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11.5px] text-ink-500">
              {missing.length ? `Still needed: ${missing.join(', ')}` : missingFiles.length ? `Still needed: ${missingFiles.join(', ')}` : 'All required details are in place.'}
            </p>
            <Button onClick={goReview} loading={busy} disabled={missing.length > 0 || missingFiles.length > 0} icon={ChevronRight}>
              Review
            </Button>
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
              <dl className="mt-2 space-y-1.5">
                {Object.entries(formData).filter(([, v]) => v).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-3 text-[12.5px]">
                    <dt className="text-ink-500">{titleCase(key)}</dt>
                    <dd className="text-right font-medium text-ink-800">{String(value)}</dd>
                  </div>
                ))}
              </dl>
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
