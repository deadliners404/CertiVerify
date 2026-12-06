import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { BrandMark, Button, ThemeToggle } from './ui.jsx';

const PUBLIC_LINKS = [
  { to: '/verify', label: 'Verify certificate' },
  { to: '/transparency', label: 'Transparency log' }
];

export default function PublicLayout({ children, showAnchors = false }) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-[520px]" />

      <header className="glass-bar sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="CertiVerify home">
            <BrandMark />
          </Link>

          <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
            {showAnchors && (
              <>
                <a href="#documents" className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-brand-500/10 hover:text-ink-950">
                  Documents
                </a>
                <a href="#how" className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-brand-500/10 hover:text-ink-950">
                  Workflow
                </a>
                <a href="#security" className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-brand-500/10 hover:text-ink-950">
                  Security
                </a>
                <a href="#faq" className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-brand-500/10 hover:text-ink-950">
                  FAQ
                </a>
              </>
            )}
            {PUBLIC_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300'
                      : 'text-ink-600 hover:bg-brand-500/10 hover:text-ink-950'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />

            <div className="hidden items-center gap-2 sm:flex">
              {user ? (
                <Link to={homeFor(user.role)}>
                  <Button size="sm" icon={ArrowRight}>Open workspace</Button>
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="rounded-xl px-3 py-2 text-[13px] font-semibold text-ink-700 transition-colors hover:bg-brand-500/10 hover:text-ink-950"
                  >
                    Sign in
                  </Link>
                  <Link to="/register">
                    <Button size="sm">Student sign up</Button>
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-ink-200 bg-surface/75 text-ink-700 md:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="animate-fade-in border-t border-ink-200/70 bg-surface/95 px-4 py-3 backdrop-blur-xl md:hidden">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {showAnchors && (
                <>
                  <a href="#documents" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2 text-[13px] font-medium text-ink-700 hover:bg-brand-500/10">Documents</a>
                  <a href="#how" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2 text-[13px] font-medium text-ink-700 hover:bg-brand-500/10">Workflow</a>
                  <a href="#security" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2 text-[13px] font-medium text-ink-700 hover:bg-brand-500/10">Security</a>
                  <a href="#faq" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2 text-[13px] font-medium text-ink-700 hover:bg-brand-500/10">FAQ</a>
                </>
              )}
              {PUBLIC_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-2 text-[13px] font-semibold ${isActive ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300' : 'text-ink-700 hover:bg-brand-500/10'}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex gap-2 border-t border-ink-200/70 pt-3">
                {user ? (
                  <Link to={homeFor(user.role)} onClick={() => setMenuOpen(false)} className="flex-1">
                    <Button size="sm" className="w-full" icon={ArrowRight}>Open workspace</Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMenuOpen(false)} className="flex-1">
                      <Button size="sm" variant="secondary" className="w-full">Sign in</Button>
                    </Link>
                    <Link to="/register" onClick={() => setMenuOpen(false)} className="flex-1">
                      <Button size="sm" className="w-full">Sign up</Button>
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <div className="relative flex-1">{children}</div>

      <footer className="relative border-t border-ink-200/70 bg-surface/50 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5 text-[12.5px] text-ink-500">
            <ShieldCheck className="h-4 w-4 text-brand-500" />
            <span>
              <strong className="font-semibold text-ink-800">CertiVerify</strong> · Government Polytechnic, Miraj · Institutional Document Issuance & Verification
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[12.5px] font-medium text-ink-500">
            <Link to="/verify" className="transition-colors hover:text-ink-950">Verify document</Link>
            <Link to="/transparency" className="transition-colors hover:text-ink-950">Transparency</Link>
            <Link to="/login" className="transition-colors hover:text-ink-950">Sign in</Link>
            <Link to="/register" className="transition-colors hover:text-ink-950">Student registration</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
