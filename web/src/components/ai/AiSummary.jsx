import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, CheckCircle2, XCircle, MinusCircle, Wand2, Loader2 } from 'lucide-react';
import api from '../../services/api.js';
import { AIBadge, Button, Card, Skeleton } from '../ui/index.js';

const RECOMMENDATION_STYLE = {
  APPROVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  REVIEW: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  HOLD: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
};

export default function AiSummary({ applicationId, onUseRemarks }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api
      .get(`/ai/summary/${applicationId}`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [applicationId]);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-ink-200/70 bg-gradient-to-r from-brand-500/10 to-brand-300/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand-500" />
          <h2 className="text-[12.5px] font-bold text-ink-950">Assistant summary</h2>
          {data && <AIBadge source={data.source} />}
        </div>
        <button onClick={load} className="rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-brand-500/10 hover:text-ink-900" aria-label="Regenerate summary">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="space-y-3 p-4">
        {loading && <Skeleton className="h-24" />}

        {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-700 dark:text-rose-300">{error}</p>}

        {data && !loading && (
          <>
            <p className="text-[12.5px] leading-relaxed text-ink-700">{data.summary}</p>

            <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${RECOMMENDATION_STYLE[data.recommendation.action] || RECOMMENDATION_STYLE.REVIEW}`}>
              <Wand2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="text-[11.5px] font-bold">{data.recommendation.label}</p>
                <p className="mt-0.5 text-[11px] opacity-85">{data.recommendation.why}</p>
              </div>
            </div>

            <ul className="space-y-1.5">
              {data.checklist.map((item) => {
                const Icon = item.ok === true ? CheckCircle2 : item.ok === false ? XCircle : MinusCircle;
                const tone = item.ok === true ? 'text-emerald-500' : item.ok === false ? 'text-rose-500' : 'text-ink-400';
                return (
                  <li key={item.label} className="flex items-center gap-2 text-[11.5px] text-ink-600">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${tone}`} />
                    {item.label}
                  </li>
                );
              })}
            </ul>

            <div className="rounded-xl border border-ink-200/70 bg-surface-2/80 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Suggested remarks</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-700">{data.suggestedRemarks}</p>
              {onUseRemarks && (
                <Button size="sm" variant="subtle" className="mt-2 w-full" onClick={() => onUseRemarks(data.suggestedRemarks)}>
                  Use these remarks
                </Button>
              )}
            </div>

            <p className="text-[10px] leading-relaxed text-ink-500">
              Advisory only — the decision and the final remarks stay with you.
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
