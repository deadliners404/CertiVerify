import { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, Link2, CheckCircle2, AlertTriangle, Copy, Check, Download, RefreshCw } from 'lucide-react';
import api from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PublicLayout from '../components/PublicLayout.jsx';
import { Button, Card, Skeleton, Table } from '../components/ui.jsx';

const sha256Hex = async (text) => {
  const bytes = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

export default function Transparency() {
  const [keyInfo, setKeyInfo] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [verified, setVerified] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setVerified(null);
    Promise.all([api.get('/public/public-key'), api.get('/public/transparency?limit=25')])
      .then(([k, l]) => {
        setKeyInfo(k);
        setLedger(l);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const verifyChainInBrowser = async () => {
    if (!ledger?.entries?.length) return;
    const asc = [...ledger.entries].sort((a, b) => a.index - b.index);
    const broken = [];

    for (let i = 0; i < asc.length; i += 1) {
      const entry = asc[i];
      const recomputed = await sha256Hex(`${entry.previousChainHash}:${entry.documentHash}:${entry.pdfSha256 || 'no-pdf'}`);
      const hashOk = recomputed === entry.chainHash;
      const linkOk = i === 0
        ? (entry.index === 1 ? entry.previousChainHash === 'GENESIS' : true)
        : (entry.index === asc[i - 1].index + 1 ? entry.previousChainHash === asc[i - 1].chainHash : true);

      if (!hashOk || !linkOk) broken.push(entry.index);
    }

    setVerified({ checked: asc.length, ok: broken.length === 0, broken });
  };

  const downloadPem = () => {
    if (!keyInfo?.publicKeyPem) return;
    const blob = new Blob([keyInfo.publicKeyPem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certiverify-${keyInfo.fingerprint?.slice(0, 8) || 'public'}.pem`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PublicLayout>
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="animate-fade-up flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="chip">
              <Link2 className="h-3 w-3" /> Public transparency log
            </span>
            <h1 className="mt-3 font-display text-[28px] font-bold tracking-tight text-ink-950 sm:text-[32px]">
              Signing key & append-only chain
            </h1>
            <p className="mt-1 max-w-2xl text-[13.5px] text-ink-500">
              Every issued certificate links to the one before it using SHA-256. No personal student data is published here—only cryptographic digests.
            </p>
          </div>
          <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={load}>Refresh</Button>
        </div>

        {loading ? (
          <div className="mt-6 space-y-4"><Skeleton className="h-44" /><Skeleton className="h-64" /></div>
        ) : (
          <div className="mt-6 space-y-5">
            {keyInfo && (
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                      <KeyRound className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-[14.5px] font-bold text-ink-950">Institution public key</h2>
                      <p className="font-mono text-[11px] text-ink-500">{keyInfo.algorithm} · fingerprint {keyInfo.fingerprint}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={copied ? Check : Copy}
                      onClick={() => {
                        navigator.clipboard.writeText(keyInfo.publicKeyPem);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1600);
                      }}
                    >
                      {copied ? 'Copied' : 'Copy PEM'}
                    </Button>
                    <Button size="sm" variant="secondary" icon={Download} onClick={downloadPem}>Download .pem</Button>
                  </div>
                </div>
                <pre className="mt-3 max-h-40 overflow-auto rounded-xl border border-ink-200/70 bg-surface-2/80 p-3.5 font-mono text-[11px] leading-relaxed text-ink-700 scrollbar-thin">
                  {keyInfo.publicKeyPem}
                </pre>
              </Card>
            )}

            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[14.5px] font-bold text-ink-950">Append-only chain ({ledger?.total || 0} total)</h2>
                  <p className="text-[12px] text-ink-500">Recompute every SHA-256 chain link directly in your browser using Web Crypto.</p>
                </div>
                <Button size="sm" icon={ShieldCheck} disabled={!ledger?.entries?.length} onClick={verifyChainInBrowser}>
                  Verify chain in browser
                </Button>
              </div>

              {verified && (
                <div className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-medium ${verified.ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
                  {verified.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
                  {verified.ok
                    ? `All ${verified.checked} ledger entries verified cleanly in your browser.`
                    : `Chain mismatch detected at entry #${verified.broken.join(', #')}.`}
                </div>
              )}

              <div className="mt-4">
                {!ledger?.entries?.length ? (
                  <p className="text-[12.5px] text-ink-500">No chained entries recorded yet.</p>
                ) : (
                  <Table label="Append-only certificate ledger" head={['#', 'Ref', 'Issued', 'Chain Hash', 'Previous Hash']}>
                    {ledger.entries.map((entry) => (
                      <tr key={entry.index} className="hover:bg-brand-500/5">
                        <td className="px-4 py-2.5 font-mono text-[11.5px] font-bold text-ink-950">#{entry.index}</td>
                        <td className="px-4 py-2.5 font-mono text-[11.5px] text-ink-600">{entry.reference}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-600">{formatDate(entry.issuedAt, true)}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-brand-600 dark:text-brand-300">{entry.chainHash?.slice(0, 20)}…</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-500">
                          {entry.previousChainHash === 'GENESIS' ? 'GENESIS' : `${entry.previousChainHash?.slice(0, 20)}…`}
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </div>
            </Card>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
