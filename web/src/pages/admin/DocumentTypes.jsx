import { useEffect, useState } from 'react';
import { Plus, Trash2, FileBadge, Pencil, Eye } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { Button, Card, Field, Input, Modal, PageHeader, PdfModal, Select, Skeleton, Textarea } from '../../components/ui/index.js';

const CATEGORIES = ['ACADEMIC', 'TRANSFER', 'IDENTITY', 'OTHER'];
const FIELD_TYPES = ['text', 'textarea', 'date', 'select', 'number'];
const BASE_PLACEHOLDERS = ['{{fullName}}', '{{enrollmentNo}}', '{{department}}', '{{yearOfStudy}}', '{{academicYear}}', '{{issueDate}}', '{{documentNumber}}'];

const blankType = {
  code: '', name: '', category: 'ACADEMIC', description: '',
  processingDays: 3, validityDays: 0, includePhoto: false, isActive: true,
  formFields: [], requirements: [],
  template: { title: '', subtitle: '', bodyParagraphs: [], footerNote: '', signatoryRole: 'Principal', sealText: 'OFFICE OF THE PRINCIPAL' }
};

export default function DocumentTypes() {
  const toast = useToast();
  const [types, setTypes] = useState(null);
  const [editing, setEditing] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => api.get('/admin/document-types').then(setTypes).catch(() => setTypes([]));
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing({ ...blankType, isNew: true }); setError(''); };
  const openEdit = (type) => { setEditing({ ...type, isNew: false, bodyText: (type.template?.bodyParagraphs || []).join('\n\n') }); setError(''); };

  const buildPayload = () => ({
    code: editing.code.toLowerCase().trim(),
    name: editing.name.trim(),
    category: editing.category,
    description: editing.description,
    processingDays: Number(editing.processingDays) || 0,
    validityDays: Number(editing.validityDays) || 0,
    includePhoto: Boolean(editing.includePhoto),
    isActive: editing.isActive,
    formFields: editing.formFields.map((f) => ({
      key: f.key.trim(), label: f.label.trim(), type: f.type, required: Boolean(f.required),
      placeholder: f.placeholder || '', help: f.help || '',
      options: f.type === 'select' ? String(f.options || '').split(',').map((o) => o.trim()).filter(Boolean) : []
    })),
    requirements: editing.requirements.map((r) => ({
      key: r.key.trim(), label: r.label.trim(), required: Boolean(r.required),
      accept: ['pdf', 'jpg', 'png'], maxSizeMB: 4
    })),
    template: {
      ...editing.template,
      title: editing.template.title || editing.name,
      bodyParagraphs: (editing.bodyText ?? (editing.template.bodyParagraphs || []).join('\n\n'))
        .split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    }
  });

  const save = async () => {
    setBusy(true);
    setError('');
    const payload = buildPayload();

    try {
      if (editing.isNew) {
        await api.post('/admin/document-types', payload);
        toast.success('Document type created');
      } else {
        await api.patch(`/admin/document-types/${editing._id}`, payload);
        toast.success('Document type updated');
      }
      setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (type) => {
    try {
      const res = await api.del(`/admin/document-types/${type._id}`);
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const setField = (index, patch) => {
    const next = [...editing.formFields];
    next[index] = { ...next[index], ...patch };
    setEditing({ ...editing, formFields: next });
  };

  const setRequirement = (index, patch) => {
    const next = [...editing.requirements];
    next[index] = { ...next[index], ...patch };
    setEditing({ ...editing, requirements: next });
  };

  return (
    <div className="animate-in">
      <PageHeader
        title="Document types"
        subtitle="Add or change a document without touching code. Students see the change immediately."
        actions={<Button icon={Plus} onClick={openNew}>New document type</Button>}
      />

      {!types && <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-36" />)}</div>}

      <div className="grid gap-3 sm:grid-cols-2">
        {types?.map((type) => (
          <Card key={type._id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <FileBadge className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[13.5px] font-bold text-ink-950">{type.name}</p>
                  <p className="font-mono text-[11px] text-ink-400">{type.code}</p>
                </div>
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${type.isActive ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-ink-200 bg-surface-2 text-ink-500'}`}>
                {type.isActive ? 'Active' : 'Hidden'}
              </span>
            </div>
            <p className="mt-2.5 line-clamp-2 text-[12px] leading-relaxed text-ink-500">{type.description}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] font-medium text-ink-600">
              <span className="rounded border border-ink-200/70 bg-surface-2 px-1.5 py-0.5">{type.category}</span>
              <span className="rounded border border-ink-200/70 bg-surface-2 px-1.5 py-0.5">{type.formFields?.length || 0} fields</span>
              <span className="rounded border border-ink-200/70 bg-surface-2 px-1.5 py-0.5">{type.requirements?.length || 0} files</span>
              <span className="rounded border border-ink-200/70 bg-surface-2 px-1.5 py-0.5">{type.processingDays}d</span>
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" icon={Pencil} onClick={() => openEdit(type)}>Edit</Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(type)}>Remove</Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.isNew ? 'New document type' : `Edit ${editing?.name || ''}`}
        description="Fields, required files and the PDF wording are all editable."
        size="xl"
        footer={
          <>
            <Button variant="secondary" icon={Eye} onClick={() => setPreviewOpen(true)} disabled={!editing?.name}>
              Preview PDF
            </Button>
            <div className="flex-1" />
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button loading={busy} onClick={save} disabled={!editing?.code || !editing?.name}>Save</Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-5">
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>}

            <section className="grid gap-3 sm:grid-cols-2">
              <Field label="Code" required hint="Lowercase, used in document numbers">
                <Input value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value })} placeholder="bonafide" disabled={!editing.isNew} />
              </Field>
              <Field label="Name" required>
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Bonafide Certificate" />
              </Field>
              <Field label="Category">
                <Select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Processing days">
                  <Input type="number" value={editing.processingDays} onChange={(e) => setEditing({ ...editing, processingDays: e.target.value })} />
                </Field>
                <Field label="Validity (days)" hint="0 = never expires">
                  <Input type="number" value={editing.validityDays} onChange={(e) => setEditing({ ...editing, validityDays: e.target.value })} />
                </Field>
              </div>
              <Field label="Description" className="sm:col-span-2">
                <Textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </Field>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[12.5px] font-bold text-ink-900">Form fields students fill</h3>
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => setEditing({ ...editing, formFields: [...editing.formFields, { key: '', label: '', type: 'text', required: false, options: '' }] })}>
                  Add field
                </Button>
              </div>
              <div className="space-y-2">
                {editing.formFields.length === 0 && <p className="rounded-lg border border-dashed border-ink-200 px-3 py-2 text-[12px] text-ink-500">No fields. The student will only confirm their profile details.</p>}
                {editing.formFields.map((field, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-ink-200 p-2.5 sm:grid-cols-[1fr_1fr_auto_auto_auto]">
                    <Input placeholder="key (purpose)" value={field.key} onChange={(e) => setField(index, { key: e.target.value })} className="text-[12px]" />
                    <Input placeholder="Label" value={field.label} onChange={(e) => setField(index, { label: e.target.value })} className="text-[12px]" />
                    <Select value={field.type} onChange={(e) => setField(index, { type: e.target.value })} className="text-[12px]">
                      {FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}
                    </Select>
                    <label className="flex items-center gap-1.5 px-1 text-[11.5px] text-ink-600">
                      <input type="checkbox" checked={Boolean(field.required)} onChange={(e) => setField(index, { required: e.target.checked })} /> req
                    </label>
                    <button onClick={() => setEditing({ ...editing, formFields: editing.formFields.filter((_, i) => i !== index) })} className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300" aria-label="Remove field">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {field.type === 'select' && (
                      <Input
                        placeholder="Options, comma separated"
                        value={field.options || ''}
                        onChange={(e) => setField(index, { options: e.target.value })}
                        className="text-[12px] sm:col-span-5"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[12.5px] font-bold text-ink-900">Required files</h3>
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => setEditing({ ...editing, requirements: [...editing.requirements, { key: '', label: '', required: true }] })}>
                  Add file
                </Button>
              </div>
              <div className="space-y-2">
                {editing.requirements.length === 0 && <p className="rounded-lg border border-dashed border-ink-200 px-3 py-2 text-[12px] text-ink-500">No uploads required for this document.</p>}
                {editing.requirements.map((requirement, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-ink-200 p-2.5 sm:grid-cols-[1fr_1.4fr_auto_auto]">
                    <Input placeholder="key" value={requirement.key} onChange={(e) => setRequirement(index, { key: e.target.value })} className="text-[12px]" />
                    <Input placeholder="Label" value={requirement.label} onChange={(e) => setRequirement(index, { label: e.target.value })} className="text-[12px]" />
                    <label className="flex items-center gap-1.5 px-1 text-[11.5px] text-ink-600">
                      <input type="checkbox" checked={Boolean(requirement.required)} onChange={(e) => setRequirement(index, { required: e.target.checked })} /> req
                    </label>
                    <button onClick={() => setEditing({ ...editing, requirements: editing.requirements.filter((_, i) => i !== index) })} className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300" aria-label="Remove file">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="text-[12.5px] font-bold text-ink-900">PDF wording</h3>
              <Field label="Title on the document">
                <Input value={editing.template.title || ''} onChange={(e) => setEditing({ ...editing, template: { ...editing.template, title: e.target.value } })} />
              </Field>
              <Field
                label="Body paragraphs"
                hint="Blank line between paragraphs. Click a placeholder below to insert it."
              >
                <Textarea
                  rows={6}
                  value={editing.bodyText ?? (editing.template.bodyParagraphs || []).join('\n\n')}
                  onChange={(e) => setEditing({ ...editing, bodyText: e.target.value })}
                  className="font-mono text-[12px]"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    ...BASE_PLACEHOLDERS,
                    ...(editing.formFields || []).filter((f) => f.key?.trim()).map((f) => `{{field:${f.key.trim()}}}`)
                  ].map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => {
                        const current = editing.bodyText ?? (editing.template.bodyParagraphs || []).join('\n\n');
                        const sep = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
                        setEditing({ ...editing, bodyText: `${current}${sep}${token}` });
                      }}
                      className="rounded-md border border-brand-200 bg-brand-50/70 px-2 py-0.5 font-mono text-[10.5px] font-medium text-brand-700 hover:bg-brand-100"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Signatory role">
                  <Input value={editing.template.signatoryRole || ''} onChange={(e) => setEditing({ ...editing, template: { ...editing.template, signatoryRole: e.target.value } })} />
                </Field>
                <Field label="Footer note">
                  <Input value={editing.template.footerNote || ''} onChange={(e) => setEditing({ ...editing, template: { ...editing.template, footerNote: e.target.value } })} />
                </Field>
              </div>
            </section>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/80 px-3 py-2 text-[12.5px] font-medium text-ink-800">
                <input type="checkbox" checked={Boolean(editing.isActive)} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
                Visible to students
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/80 px-3 py-2 text-[12.5px] font-medium text-ink-800">
                <input type="checkbox" checked={Boolean(editing.includePhoto)} onChange={(e) => setEditing({ ...editing, includePhoto: e.target.checked })} />
                Include student photo on PDF
              </label>
            </div>
          </div>
        )}
      </Modal>

      {editing && (
        <PdfModal
          open={previewOpen}
          title={`Sample preview · ${editing.name || 'Certificate'}`}
          downloadName={`${(editing.code || 'sample').toLowerCase()}-preview.pdf`}
          fetchPdf={() => api.raw('/admin/document-types/preview', { method: 'POST', body: buildPayload() }).then((r) => r.blob())}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
