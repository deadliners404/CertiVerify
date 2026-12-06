import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Search, FileBadge, LogOut, ArrowRightLeft, QrCode,
  Lock, ScanLine, Sparkles, CheckCircle2, Building2, Bot, Gauge, Fingerprint,
  Zap, ChevronRight, Link2, HelpCircle, ChevronDown, ArrowRight, FileCheck2
} from 'lucide-react';
import api from '../lib/api.js';
import PublicLayout from '../components/PublicLayout.jsx';
import { AnimatedNumber, Button, Card, Input, Reveal, RiskGauge, Skeleton } from '../components/ui.jsx';

const ICONS = { FileBadge, ShieldCheck, LogOut, ArrowRightLeft, FileText: FileBadge };

const STEPS = [
  {
    step: '01',
    icon: FileBadge,
    title: 'Gated student request',
    text: 'Students register with a passport photo and email OTP, then apply only for the fields and uploads each certificate requires.'
  },
  {
    step: '02',
    icon: Sparkles,
    title: 'Explainable AI triage',
    text: 'On submit, attachments are hashed (SHA-256 + dHash), OCR cross-checked against student records, and inspected for manipulation cues.'
  },
  {
    step: '03',
    icon: QrCode,
    title: 'Signed PDF & hash chain',
    text: 'HOD approval freezes an issuance snapshot, signs it with RSA-2048, embeds a PAdES signature + QR code, and appends it to the register.'
  }
];

const AI_CARDS = [
  {
    icon: Bot,
    title: 'Grounded office assistant',
    text: 'Answers questions directly from the institute’s configured document catalogue, required uploads, and live student application status.'
  },
  {
    icon: Gauge,
    title: 'Transparent risk score',
    text: 'Weighted 0–100 score with every contributing reason listed—duplicate hashes, OCR mismatches, image forensics, and submission velocity.'
  },
  {
    icon: Fingerprint,
    title: 'Plain-language verification',
    text: 'Employers see what cryptographic checks ran, what the verdict means, and clear next steps rather than an opaque status code.'
  }
];

const FAQS = [
  {
    q: 'Do employers or verifiers need an account to verify a certificate?',
    a: 'No. Anyone can verify a document on the public verification portal using the printed document number, QR code, or by uploading the PDF file directly.'
  },
  {
    q: 'How does CertiVerify detect if a record or PDF was altered?',
    a: 'At approval, the student snapshot is canonicalized with sorted keys, hashed with SHA-256, and signed using the institution’s RSA-2048 private key. Verification recomputes the digest and checks both the signature and the exact PDF SHA-256.'
  },
  {
    q: 'Why can’t a newly registered student sign in immediately?',
    a: 'Registration creates a pending request rather than an active account. After email OTP verification, the department HOD inspects the passport photo and enrollment details before provisioning the student account.'
  },
  {
    q: 'What happens when an issued certificate is revoked?',
    a: 'Revoked documents remain in the register but immediately report REVOKED on public verification along with the revocation reason, timestamp, and acting authority.'
  }
];

export default function Landing() {
  const navigate = useNavigate();
  const [types, setTypes] = useState(null);
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    api.get('/public/document-types').then(setTypes).catch(() => setTypes([]));
    api.get('/public/stats').then(setStats).catch(() => setStats(null));
  }, []);

  const submit = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/verify/${encodeURIComponent(query.trim())}`);
  };

  return (
    <PublicLayout showAnchors>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="orb left-1/2 top-[-120px] h-[400px] w-[620px] -translate-x-1/2 animate-pulse-glow bg-brand-500/20" />
        <div className="orb right-[-80px] top-[160px] h-[280px] w-[280px] animate-float-slow bg-brand-600/20" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:py-24">
          <div>
            <div className="animate-fade-up inline-flex flex-wrap items-center gap-2 rounded-full border border-ink-200/80 bg-surface/75 px-3.5 py-1.5 text-[11.5px] font-semibold text-ink-700 backdrop-blur">
              <Building2 className="h-3.5 w-3.5 text-brand-500" />
              <span>Government Polytechnic, Miraj</span>
              <span className="text-ink-300">·</span>
              <span className="text-ink-500">Affiliated to MSBTE, Mumbai</span>
            </div>

            <h1 className="animate-fade-up mt-5 font-display text-[40px] font-bold leading-[1.05] tracking-tight text-ink-950 sm:text-[54px]" style={{ animationDelay: '60ms' }}>
              Certificates built on
              <span className="text-gradient-brand"> verifiable trust.</span>
            </h1>

            <p className="animate-fade-up mt-5 max-w-xl text-[15px] leading-relaxed text-ink-600" style={{ animationDelay: '120ms' }}>
              Students apply online. Department heads review submissions assisted by explainable duplicate, OCR, and
              forensic signals. Approved documents ship with a PAdES PDF signature, QR code, and append-only chain link.
            </p>

            <form onSubmit={submit} className="animate-fade-up mt-7 flex max-w-xl flex-col gap-2.5 sm:flex-row" style={{ animationDelay: '180ms' }}>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter document number or verification token"
                  className="h-12 pl-10 font-mono text-[12.5px]"
                  aria-label="Document number or verification token"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 shrink-0" icon={ShieldCheck}>
                Verify now
              </Button>
            </form>

            <div className="animate-fade-up mt-3 flex flex-wrap items-center gap-3 text-[12px] text-ink-500" style={{ animationDelay: '220ms' }}>
              <span>
                Try{' '}
                <Link
                  to="/verify/CHAR%2F2026%2F0001"
                  className="rounded-lg border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-600 transition-colors hover:bg-brand-500/20 dark:text-brand-300"
                >
                  CHAR/2026/0001
                </Link>
              </span>
              <span className="text-ink-300">·</span>
              <Link to="/verify" className="font-semibold text-ink-700 hover:text-brand-600 dark:hover:text-brand-300">
                Upload PDF or scan QR
              </Link>
              <span className="text-ink-300">·</span>
              <Link to="/transparency" className="inline-flex items-center gap-1 font-semibold text-ink-700 hover:text-brand-600 dark:hover:text-brand-300">
                <Link2 className="h-3.5 w-3.5 text-brand-500" /> Transparency log
              </Link>
            </div>

            {stats && (
              <div className="animate-fade-up mt-9 grid max-w-md grid-cols-3 gap-3" style={{ animationDelay: '260ms' }}>
                {[
                  ['Issued', stats.issued],
                  ['In review', stats.pending],
                  ['Doc types', stats.types]
                ].map(([label, value]) => (
                  <Card key={label} className="px-3.5 py-3">
                    <p className="font-display text-xl font-bold text-ink-950">
                      <AnimatedNumber value={value} />
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">{label}</p>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Cyber-Glass Architectural Preview */}
          <div className="relative py-6 lg:py-10">
            <div className="card-cyber relative mx-auto max-w-[390px] p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-200">
                    <Lock className="h-3 w-3" /> Issuance Architecture
                  </span>
                  <h2 className="mt-2.5 font-display text-[17px] font-bold text-white">Character Certificate</h2>
                  <p className="font-mono text-[11px] text-blue-300">Sample structure · RSA-SHA256</p>
                </div>
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-blue-300/25 bg-white/10 backdrop-blur">
                  <QrCode className="h-8 w-8 text-blue-100" />
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                {[
                  ['Canonical digest', 'SHA-256 sorted snapshot'],
                  ['Document signature', 'RSA-2048 + PAdES PKCS#7'],
                  ['Ledger link', 'Append-only chainHash'],
                  ['Public portal', '/verify/:token · No login']
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-[12px]">
                    <span className="text-blue-200/70">{label}</span>
                    <span className="font-mono text-[11px] font-medium text-white">{value}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-white/15 bg-white/5 p-3">
                  <div className="flex items-center gap-2">
                    <RiskGauge score={12} level="LOW" size={44} />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">AI Triage</p>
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
        </div>
      </section>

      {/* Catalogue */}
      <section id="documents" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-500 dark:text-brand-400">Catalogue</p>
              <h2 className="mt-2 font-display text-[28px] font-bold tracking-tight text-ink-950">Available institutional documents</h2>
              <p className="mt-1.5 text-[13.5px] text-ink-500">Configured dynamically by administrators—fields, required uploads, and PDF wording live in data.</p>
            </div>
            <Link to="/login" className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-600 hover:text-brand-500 dark:text-brand-400">
              Sign in to apply <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </Reveal>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {!types && [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-48" />)}
          {types?.map((type, index) => {
            const Icon = ICONS[type.icon] || FileBadge;
            return (
              <Reveal key={type.code} delay={index * 60}>
                <Card className="card-hover group flex h-full flex-col p-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 transition-transform duration-300 group-hover:scale-105 dark:text-brand-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-bold text-ink-950">{type.name}</h3>
                  <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-ink-500">{type.description}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-lg border border-ink-200 bg-surface-2 px-2 py-0.5 text-ink-700">
                      {type.processingDays} working days
                    </span>
                    {type.validityDays > 0 && (
                      <span className="rounded-lg border border-ink-200 bg-surface-2 px-2 py-0.5 text-ink-600">
                        Valid {type.validityDays}d
                      </span>
                    )}
                  </div>
                </Card>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Workflow */}
      <section id="how" className="border-y border-ink-200/70 bg-surface/40 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <Reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-500 dark:text-brand-400">Workflow</p>
            <h2 className="mt-2 font-display text-[28px] font-bold tracking-tight text-ink-950">Three stages from request to proof</h2>
          </Reveal>

          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <Reveal key={step.title} delay={index * 80}>
                <Card className="card-hover relative h-full p-6">
                  <span className="absolute right-5 top-4 font-display text-[36px] font-bold leading-none text-ink-300/60">
                    {step.step}
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                    <step.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-bold text-ink-950">{step.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">{step.text}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* AI & Security */}
      <section id="security" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <span className="chip">
              <Zap className="h-3 w-3" /> Local-first AI & Cryptographic Integrity
            </span>
            <h2 className="mt-4 font-display text-[28px] font-bold tracking-tight text-ink-950">Explainable checks, tamper-evident records</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-500">
              Every AI surface runs locally with zero external dependencies by default, while issued documents are anchored with RSA-2048 and an append-only SHA-256 chain.
            </p>
          </div>
        </Reveal>

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {AI_CARDS.map((card, index) => (
            <Reveal key={card.title} delay={index * 70}>
              <Card className="card-hover h-full p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <card.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3.5 text-[14.5px] font-bold text-ink-950">{card.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">{card.text}</p>
              </Card>
            </Reveal>
          ))}
        </div>

        <Reveal delay={100}>
          <div className="card-cyber mt-8 grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-300">Cryptographic Verification</p>
              <h3 className="mt-2 font-display text-[24px] font-bold text-white">Inspect the public key & chain anytime</h3>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-blue-100/80">
                Third parties can export the institution’s RSA-2048 public key, verify the append-only SHA-256 chain in their browser, or hash a downloaded PDF against the issuance register.
              </p>
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {[
                  'Key-sorted canonical JSON snapshot',
                  'Detached PKCS#7 / PAdES PDF signature',
                  'Revocation with actor & reason',
                  'Append-only audit log for every action'
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12.5px] text-blue-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-blue-100">
                <ScanLine className="h-4 w-4 text-blue-300" /> Public trust tools
              </div>
              <Link to="/verify">
                <Button className="w-full" icon={ShieldCheck}>Open verification portal</Button>
              </Link>
              <Link to="/transparency">
                <Button variant="secondary" className="w-full border-white/25 bg-white/10 text-white hover:bg-white/20" icon={ArrowRight}>
                  Inspect transparency ledger
                </Button>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-ink-200/70 bg-surface/40 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <div className="text-center">
            <span className="chip">
              <HelpCircle className="h-3 w-3" /> Frequently asked questions
            </span>
            <h2 className="mt-3 font-display text-[26px] font-bold tracking-tight text-ink-950">How verification & approvals work</h2>
          </div>

          <div className="mt-8 space-y-2.5">
            {FAQS.map((item, index) => {
              const isOpen = openFaq === index;
              return (
                <Card key={item.q} className="overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : index)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-[14px] font-semibold text-ink-950">{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-ink-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="border-t border-ink-200/60 px-5 py-3.5 text-[13px] leading-relaxed text-ink-600">
                      {item.a}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
