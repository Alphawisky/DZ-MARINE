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
    return <div className="container-page py-16 text-center">{t('common.loading')}</div>;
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
      <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-navy-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`
            }
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </NavLink>
        ))}
        <Link
          to="/create-listing"
          className="flex shrink-0 items-center gap-2 rounded-xl bg-brass-400 px-4 py-2.5 text-sm font-bold text-navy-950 shadow-glow transition hover:bg-brass-300 active:scale-[0.98]"
        >
          <PlusCircle className="h-4 w-4" />
          {t('nav.addListing')}
        </Link>
      </div>
      <SubscriptionReminder />
      <div key={location.pathname} className="animate-fade-in">
        <Outlet />
      </div>
    </div>
  );
}
