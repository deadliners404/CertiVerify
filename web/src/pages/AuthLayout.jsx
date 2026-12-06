import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { BrandMark, ThemeToggle } from '../components/ui.jsx';

export default function AuthLayout({ title, subtitle, children, footer, points }) {
  return (
    <div className="flex min-h-screen bg-ink-50">
      <aside className="brand-gradient relative hidden w-[44%] flex-col justify-between overflow-hidden p-10 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              'radial-gradient(circle at 18% 12%, rgba(96,165,250,0.34), transparent 46%), radial-gradient(circle at 82% 82%, rgba(30,64,175,0.45), transparent 52%)'
          }}
        />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-25" />

        <Link to="/" className="relative w-fit">
          <BrandMark light subtitle="Institutional Trust" />
        </Link>

        <div className="relative max-w-md space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-100 backdrop-blur">
              <Lock className="h-3 w-3" /> RSA-2048 & PAdES Signed Certificates
            </span>
            <h2 className="mt-4 font-display text-[32px] font-bold leading-[1.12] tracking-tight text-white">
              One institutional queue.<br />
              <span className="text-blue-200/80">Every credential verifiable.</span>
            </h2>
          </div>

          <ul className="space-y-3">
            {(points || [
              'Bonafide, character, leaving and migration documents',
              'Duplicate, OCR & image forensics before HOD review',
              'Public QR and PDF SHA-256 verification with zero account needed'
            ]).map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/80">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-[11.5px] text-white/80 backdrop-blur">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-200" />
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
