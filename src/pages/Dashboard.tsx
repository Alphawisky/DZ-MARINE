import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Settings, Store, PlusCircle } from 'lucide-react';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import BackArrow from '@/components/BackArrow';
import SubscriptionReminder from '@/components/SubscriptionReminder';

export default function Dashboard() {
  const { t } = useUi();
  const { profile, loading } = useAuth();
  const location = useLocation();

  const tabs = [
    { to: '/dashboard', label: t('dashboard.myListings'), icon: LayoutDashboard, end: true },
    { to: '/my-store', label: t('dashboard.myStore'), icon: Store },
    { to: '/dashboard/settings', label: t('dashboard.settings'), icon: Settings },
  ];

  if (loading) {
    return (
      <div className="container-page space-y-4 py-16">
        <div className="skeleton h-8 w-64 max-w-full" />
        <div className="skeleton h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton h-36 w-full" />
          ))}
        </div>
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-slate-500 dark:text-slate-400">{t('auth.login')}</p>
        <Link to="/login" className="btn-primary">{t('auth.login')}</Link>
      </div>
    );
  }

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow to="/" fallback="/" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {t('dashboard.title')} — {profile.full_name}
        </h1>
      </div>

      {/* ---------- Mobile: horizontal chips ---------- */}
      <div className="mb-5 flex items-center gap-2 overflow-x-auto pb-1 md:hidden no-scrollbar">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `pub-nav-link !bg-white !shadow-pub dark:!bg-[#0b1118] ${isActive ? 'is-active' : ''}`
            }
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </NavLink>
        ))}
        <Link
          to="/create-listing"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brass-400 px-4 py-2 text-sm font-bold text-navy-950 shadow-glow transition hover:bg-brass-300 active:scale-[0.98]"
        >
          <PlusCircle className="h-4 w-4" />
          {t('nav.addListing')}
        </Link>
      </div>

      {/* ---------- Large screens: sidebar + content ---------- */}
      <div className="grid items-start gap-6 md:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="hidden md:block md:sticky md:top-24">
          <nav className="rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-pub dark:border-white/10 dark:bg-[#0b1118]">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `pub-nav-link w-full !rounded-xl ${isActive ? 'is-active' : ''}`
                }
              >
                <tab.icon className="h-4 w-4 shrink-0" />
                {tab.label}
              </NavLink>
            ))}
            <div className="mx-2.5 my-2 h-px bg-slate-100 dark:bg-white/5" aria-hidden="true" />
            <Link
              to="/create-listing"
              className="btn-primary w-full !rounded-xl !justify-start"
            >
              <PlusCircle className="h-4 w-4 shrink-0" />
              {t('nav.addListing')}
            </Link>
          </nav>
        </aside>

        <div className="min-w-0">
          <SubscriptionReminder />
          <div key={location.pathname} className="page-fade">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
