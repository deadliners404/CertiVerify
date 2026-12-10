import { Eye, FileText } from 'lucide-react';
import { formatBytes } from '../../utils/format.js';
import { Card } from '../ui/index.js';

/** Reusable supporting-attachments list with hash display and file preview trigger. */
export default function AttachmentsCard({ title = 'Supporting files', files = [], onPreview, emptyText = 'No files attached.' }) {
  const list = Array.isArray(files) ? files : [];
  return (
    <Card className="p-5">
      <h2 className="text-[13.5px] font-bold text-ink-900">{title}</h2>
      {list.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-ink-500">{emptyText}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {list.map((file) => (
            <div key={file._id} className="flex items-center gap-3 rounded-xl border border-ink-200/60 px-3 py-2">
              <FileText className="h-4 w-4 shrink-0 text-ink-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-ink-800">{file.originalName}</p>
                <p className="text-[11px] text-ink-400">
                  {file.requirementLabel} · {formatBytes(file.size)} · sha256 {file.sha256?.slice(0, 12)}…
                </p>
              </div>
              {onPreview && (
                <button
                  type="button"
                  onClick={() => onPreview(file)}
                  className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-500/10 hover:text-ink-900"
                  aria-label={`Preview ${file.originalName}`}
                >
                  <Eye className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
