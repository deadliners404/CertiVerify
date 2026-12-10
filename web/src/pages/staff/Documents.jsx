import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Ban, ExternalLink, FileCheck2, Eye } from 'lucide-react';
import api, { downloadPdf } from '../../services/api.js';
import { useToast } from '../../hooks/useToast.js';
import { formatDate } from '../../utils/format.js';
import { Button, EmptyState, Field, Modal, PageHeader, PdfModal, SearchInput, Skeleton, StatusPill, Table, Textarea } from '../../components/ui/index.js';

export default function Documents() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/staff/documents').then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const revoke = async () => {
    setBusy(true);
    try {
      await api.post(`/staff/documents/${target._id}/revoke`, { reason });
      toast.success('Document revoked');
      setTarget(null);
      setReason('');
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const filtered = (items || []).filter((doc) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${doc.documentNumber} ${doc.documentTypeName} ${doc.application?.profileSnapshot?.fullName}`.toLowerCase().includes(q);
  });

  return (
    <div className="animate-in">
      <PageHeader title="Issued documents" subtitle="Every document issued by this department, newest first." />

      <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search document number or student" />

      {!items && <Skeleton className="h-64" />}

      {items && filtered.length === 0 && (
        <EmptyState icon={FileCheck2} title="No documents yet" description="Approved applications appear here with their document numbers." />
      )}

      {filtered.length > 0 && (
        <Table label="Issued documents" head={['Document', 'Student', 'Issued', 'Status', '']}>
          {filtered.map((doc) => (
            <tr key={doc._id} className="hover:bg-brand-500/5">
              <td className="px-4 py-3">
                <p className="font-mono text-[12px] font-semibold text-ink-950">{doc.documentNumber}</p>
                <p className="text-[11.5px] text-ink-500">{doc.documentTypeName}</p>
              </td>
              <td className="px-4 py-3">
                <p className="text-[12.5px] font-medium text-ink-800">{doc.application?.profileSnapshot?.fullName || '—'}</p>
                <p className="font-mono text-[11px] text-ink-400">{doc.application?.profileSnapshot?.enrollmentNo}</p>
              </td>
              <td className="px-4 py-3 text-[12px] text-ink-600">{formatDate(doc.issueDate)}</td>
              <td className="px-4 py-3"><StatusPill status={doc.isValid ? 'VALID' : 'REVOKED'} /></td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  <button
                    onClick={() => setPreviewDoc(doc)}
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900"
                    aria-label="Preview PDF"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => downloadPdf(`/api/staff/documents/${doc._id}/download`, `${doc.documentNumber.replace(/\//g, '-')}.pdf`).catch((e) => toast.error(e.message))}
                    className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900"
                    aria-label="Download PDF"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <Link to={`/verify/${doc.verificationToken}`} target="_blank" className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900" aria-label="Open verification page">
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  {doc.isValid && (
                    <button onClick={() => setTarget(doc)} className="rounded-lg p-1.5 text-ink-500 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300" aria-label="Revoke">
                      <Ban className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Revoke document"
        description={target ? `${target.documentNumber} · ${target.application?.profileSnapshot?.fullName}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} disabled={reason.trim().length < 10} onClick={revoke}>Revoke</Button>
          </>
        }
      >
        <Field label="Reason (recorded permanently)" required>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Shown on the public verification page" />
        </Field>
        <p className="mt-1.5 text-[11.5px] text-ink-500">Minimum 10 characters.</p>
      </Modal>

      <PdfModal
        open={Boolean(previewDoc)}
        title={previewDoc ? `${previewDoc.documentNumber} · ${previewDoc.documentTypeName}` : 'Certificate preview'}
        downloadName={previewDoc ? `${previewDoc.documentNumber.replace(/\//g, '-')}.pdf` : 'document.pdf'}
        fetchPdf={() => api.raw(`/staff/documents/${previewDoc._id}/download`).then((r) => r.blob())}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
