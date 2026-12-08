import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, FilePlus2, Files, Users, Settings2, ScrollText, BarChart3,
  LogOut, ShieldCheck, Menu, X, ClipboardList, UserPlus, Link2, Lock, UserCircle
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { titleCase } from '../lib/format.js';
import { BrandMark, ThemeToggle, UserAvatar } from './ui.jsx';

const NAV = {
  STUDENT: [
    { to: '/student', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/student/new', label: 'New application', icon: FilePlus2 },
    { to: '/student/applications', label: 'My applications', icon: Files },
    { to: '/profile', label: 'My profile', icon: UserCircle }
  ],
  HOD: [
    { to: '/staff', label: 'Review queue', icon: ClipboardList, end: true },
    { to: '/staff/registrations', label: 'Registrations', icon: UserPlus },
    { to: '/staff/documents', label: 'Issued documents', icon: Files },
    { to: '/staff/students', label: 'Students', icon: Users },
    { to: '/profile', label: 'My profile', icon: UserCircle }
  ],
  ADMIN: [
    { to: '/admin', label: 'Analytics', icon: BarChart3, end: true },
    { to: '/staff', label: 'Review queue', icon: ClipboardList },
    { to: '/staff/registrations', label: 'Registrations', icon: UserPlus },
    { to: '/staff/documents', label: 'Issued documents', icon: Files },
    { to: '/admin/document-types', label: 'Document types', icon: Settings2 },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/audit', label: 'Audit trail', icon: ScrollText },
    { to: '/profile', label: 'My profile', icon: UserCircle }
  ]
};

export default function Shell({ children }) {
  const { user, photoUrl, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const items = NAV[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <div className="relative flex h-full flex-col gap-5 overflow-hidden p-4">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-20" />

      <div className="relative flex items-center justify-between px-1 pt-0.5">
        <BrandMark light subtitle={`${titleCase(user?.role)} desk`} />
      </div>

      <nav aria-label="Workspace navigation" className="relative flex-1 space-y-1 overflow-y-auto scrollbar-thin">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="my-3 border-t border-white/10 pt-3">
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Public trust</p>
          <NavLink to="/verify" onClick={() => setOpen(false)} className="nav-item">
            <ShieldCheck className="h-4 w-4 shrink-0" /> Verify portal
          </NavLink>
          <NavLink to="/transparency" onClick={() => setOpen(false)} className="nav-item">
            <Link2 className="h-4 w-4 shrink-0" /> Transparency log
          </NavLink>
        </div>
      </nav>

      <div className="relative rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur">
        <NavLink
          to="/profile"
          onClick={() => setOpen(false)}
          className="-m-1 flex items-center gap-2.5 rounded-xl p-1 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <UserAvatar user={user} photoUrl={photoUrl} decorative className="bg-white/20 text-white ring-1 ring-white/25" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-white">{user?.fullName || user?.username}</p>
            <p className="truncate text-[10.5px] text-white/65">{titleCase(user?.role)} · {user?.department}</p>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 py-1.5 text-[11.5px] font-semibold text-white/90 transition-colors hover:bg-white/20 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="obsidian-panel fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-emerald-400/15 shadow-[0_24px_60px_-24px_rgba(4,12,10,0.9)] lg:block">
        {sidebar}
      </aside>

      {open && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-ink-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="obsidian-panel animate-slide-in absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-emerald-400/15 shadow-lift">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="glass-bar sticky top-0 z-40 flex h-14 items-center gap-3 px-4 lg:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-xl border border-ink-200 bg-surface/75 p-1.5 text-ink-700 hover:border-brand-400/50 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="lg:hidden">
            <BrandMark subtitle={null} />
          </div>

          <div className="hidden items-center gap-2 text-[12px] text-ink-500 lg:flex">
            <Lock className="h-3.5 w-3.5 text-brand-500" />
            <span className="font-medium text-ink-700">{user?.department}</span>
            <span className="text-ink-300">·</span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-500">{user?.role}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <NavLink
              to="/verify"
              className="hidden items-center gap-1.5 rounded-xl border border-ink-200 bg-surface/75 px-3 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-brand-400/50 hover:text-brand-600 dark:hover:text-brand-300 sm:flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Verify portal
            </NavLink>
            <ThemeToggle />
            <NavLink
              to="/profile"
              title="Open my profile"
              aria-label="Open my profile"
              className="rounded-xl transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              <UserAvatar user={user} photoUrl={photoUrl} className="brand-gradient text-white ring-1 ring-brand-400/30" />
            </NavLink>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
