import { useState } from 'react';
import { Lock, QrCode, FileCheck2, KeyRound, Blocks, FileSignature } from 'lucide-react';
import { RiskGauge } from '../ui/index.js';

const SPECIMEN_TABS = [
  { id: 'specimen', label: 'Specimen', icon: FileSignature },
  { id: 'signature', label: 'Signature', icon: KeyRound },
  { id: 'chain', label: 'Hash Chain', icon: Blocks }
];

const SPECIMEN_ROWS = [
  ['Canonical digest', 'SHA-256 sorted snapshot'],
  ['PDF integrity', 'Detached PAdES PKCS#7'],
  ['Ledger link', 'Append-only chainHash'],
  ['Public portal', '/verify · Zero login']
];

export default function SpecimenShowcase() {
  const [specTab, setSpecTab] = useState('specimen');

  return (
    <div className="relative py-4 lg:py-8">
      <div className="card-cyber relative mx-auto max-w-[420px] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              <Lock className="h-3 w-3" /> Live Proof Architecture
            </span>
            <h2 className="mt-2.5 font-display text-[19px] font-bold text-white">Character Certificate</h2>
            <p className="font-mono text-[11px] text-emerald-300/90">CHAR/2026/0001 · RSA-SHA256</p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/25 bg-white/5 backdrop-blur">
            <QrCode className="h-8 w-8 text-emerald-200" />
          </div>
        </div>

        <div role="tablist" aria-label="Proof inspection views" className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1">
          {SPECIMEN_TABS.map((tab) => {
            const active = specTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`specimen-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`specimen-panel-${tab.id}`}
                onClick={() => setSpecTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all ${
                  active ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/35' : 'text-white/65 hover:text-white'
                }`}
              >
                <tab.icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {specTab === 'specimen' && (
          <div id="specimen-panel-specimen" role="tabpanel" aria-labelledby="specimen-tab-specimen" className="mt-4 space-y-2.5 animate-fade-in">
            {SPECIMEN_ROWS.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-[12px]">
                <span className="text-emerald-100/70">{label}</span>
                <span className="font-mono text-[11px] font-medium text-white">{value}</span>
              </div>
            ))}
          </div>
        )}

        {specTab === 'signature' && (
          <div id="specimen-panel-signature" role="tabpanel" aria-labelledby="specimen-tab-signature" className="mt-4 space-y-2.5 animate-fade-in">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[10.5px] leading-relaxed text-emerald-200/90">
              <p className="text-amber-300/90">// Key-sorted canonical payload</p>
              <p>SHA256(canonicalize(snapshot)) =&gt; 64 hex</p>
              <p className="mt-1 text-emerald-400">RSA-2048 SIGN(digest, instPrivKey) ✓</p>
            </div>
            <p className="text-[11.5px] leading-relaxed text-white/75">
              Any single-byte change to student metadata or the downloaded PDF immediately invalidates both the signature and register hash.
            </p>
          </div>
        )}

        {specTab === 'chain' && (
          <div id="specimen-panel-chain" role="tabpanel" aria-labelledby="specimen-tab-chain" className="mt-4 space-y-2.5 animate-fade-in">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[10.5px] leading-relaxed text-emerald-200/90">
              <p className="text-white/60">prev: GENESIS</p>
              <p>hash: SHA256(prev + docHash + pdfSha256)</p>
              <p className="mt-1 text-emerald-400">verified in browser via Web Crypto API ✓</p>
            </div>
            <p className="text-[11.5px] leading-relaxed text-white/75">
              Every issued certificate chains into an append-only SHA-256 ledger audited from the Admin console.
            </p>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-2">
              <RiskGauge score={12} level="LOW" size={44} dark />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">AI Triage</p>
                <p className="text-[11.5px] font-semibold text-white">Advisory score</p>
              </div>
            </div>
          </div>
          <div className="flex flex-col justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
            <div className="flex items-center gap-1.5 text-emerald-300">
              <FileCheck2 className="h-4 w-4" />
              <span className="text-[11.5px] font-bold">Tamper check</span>
            </div>
            <p className="mt-1 text-[10.5px] text-emerald-100/80">Recomputed live on every lookup</p>
          </div>
        </div>
      </div>
    </div>
  );
}
