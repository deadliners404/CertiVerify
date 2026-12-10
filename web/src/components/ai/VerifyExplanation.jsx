import { useEffect, useState } from 'react';
import { Sparkles, ChevronDown, CheckCircle2, XCircle, MinusCircle, ArrowRight } from 'lucide-react';
import api from '../../services/api.js';
import { AIBadge, Card, Skeleton } from '../ui/index.js';

export default function VerifyExplanation({ identifier }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!identifier) return;
    setLoading(true);
    api
      .get(`/ai/explain/${encodeURIComponent(identifier)}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [identifier]);

  if (loading) return <Skeleton className="h-32" />;
  if (!data) return null;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-ink-200/70 bg-gradient-to-r from-brand-500/10 to-aqua-500/5 px-4 py-3">
        <Sparkles className="h-4 w-4 text-brand-500" />
        <h2 className="flex-1 text-[12.5px] font-bold text-ink-950">What this means</h2>
        <AIBadge source={data.source} />
      </div>

      <div className="space-y-3 p-4">
        <p className="font-display text-[15px] font-bold text-ink-950">{data.headline}</p>
        {data.paragraphs.map((paragraph, index) => (
          <p key={index} className="text-[12.5px] leading-relaxed text-ink-600">{paragraph}</p>
        ))}

        <div className="flex items-start gap-2 rounded-xl border border-ink-200/80 bg-surface-2/80 px-3 py-2.5">
          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
          <p className="text-[12px] font-medium text-ink-800">{data.advice}</p>
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-500 hover:text-ink-800"
        >
          What was checked
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <ul className="animate-fade-in space-y-1.5">
            {data.checks.map((check) => {
              const Icon = check.ok === true ? CheckCircle2 : check.ok === false ? XCircle : MinusCircle;
              const tone = check.ok === true ? 'text-emerald-500' : check.ok === false ? 'text-rose-500' : 'text-ink-400';
              return (
                <li key={check.label} className="flex items-center justify-between gap-2 rounded-lg border border-ink-200/70 bg-surface-2/80 px-2.5 py-1.5">
                  <span className="flex items-center gap-2 text-[11.5px] text-ink-700">
                    <Icon className={`h-3.5 w-3.5 ${tone}`} /> {check.label}
                  </span>
                  {check.detail && <span className="truncate font-mono text-[10px] text-ink-500">{check.detail}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
