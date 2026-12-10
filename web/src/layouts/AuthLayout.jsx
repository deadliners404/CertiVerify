import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { BrandMark, ThemeToggle } from '../components/ui/index.js';

export default function AuthLayout({ title, subtitle, children, footer, points }) {
  return (
    <div className="flex min-h-screen bg-ink-50">
      <aside className="obsidian-panel relative hidden w-[44%] flex-col justify-between overflow-hidden border-r border-emerald-400/15 p-10 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-85"
          style={{
            background:
              'radial-gradient(circle at 18% 12%, rgba(16,185,129,0.28), transparent 46%), radial-gradient(circle at 82% 84%, rgba(217,119,6,0.18), transparent 52%)'
          }}
        />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-25" />

        <Link to="/" className="relative w-fit">
          <BrandMark light subtitle="Institutional Trust" />
        </Link>

        <div className="relative max-w-md space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-200 backdrop-blur">
              <Lock className="h-3 w-3" /> RSA-2048 & PAdES Signed Certificates
            </span>
            <h2 className="mt-4 font-display text-[34px] font-bold leading-[1.1] tracking-tight text-white">
              One institutional queue.<br />
              <span className="text-emerald-300/90">Every credential verifiable.</span>
            </h2>
          </div>

          <ul className="space-y-3">
            {(points || [
              'Bonafide, character, leaving and migration documents',
              'Duplicate, OCR & image forensics before HOD review',
              'Public QR and PDF SHA-256 verification with zero account needed'
            ]).map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/80">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/20 bg-white/5 px-4 py-3 text-[11.5px] text-white/80 backdrop-blur">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>Government Polytechnic, Miraj · Affiliated to MSBTE, Mumbai</span>
          </div>
        </div>
      </aside>

      <main className="relative flex flex-1 flex-col justify-center px-5 py-8 sm:px-8">
        <div className="absolute right-5 top-5 flex items-center gap-2">
          <Link to="/verify" className="rounded-xl border border-ink-200 bg-surface/75 px-3 py-1.5 text-[12px] font-semibold text-ink-700 backdrop-blur hover:border-brand-400/50 hover:text-brand-600 dark:hover:text-brand-300">
            Verify
          </Link>
          <ThemeToggle />
        </div>

        <div className="animate-in mx-auto w-full max-w-md pt-8 lg:pt-0">
          <Link to="/" className="mb-7 inline-block lg:hidden">
            <BrandMark />
          </Link>

          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink-950">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">{subtitle}</p>}

          <div className="card mt-6 p-5 sm:p-6">{children}</div>

          {footer && <div className="mt-5 text-center text-[12.5px] text-ink-500">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
