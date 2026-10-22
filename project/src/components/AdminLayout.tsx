import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Anchor,
  Bell,
  ChevronDown,
  ExternalLink,
  Globe,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useUi, type Lang } from '@/lib/i18n';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import {
  ADMIN_TABS,
  ADMIN_TAB_GROUPS,
  adminTabMeta,
  allowedAdminTabs,
  isAdminTab,
  type AdminTab,
} from '@/lib/adminTabs';
import { supabase } from '@/lib/supabase';
import type { AdminNavigationCounts } from '@/lib/types';
import { usePageMeta } from '@/lib/seo';
import NotificationsModal from '@/components/NotificationsModal';

const LANGS: { code: Lang; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

export default function AdminLayout() {
  const { profile, loading } = useAuth();
  const { t, lang, setLang } = useUi();
  usePageMeta({ noindex: true });
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const mainRef = useRef<HTMLElement | null>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('dzmarine-admin-sidebar') === 'collapsed');
  const [accountOpen, setAccountOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [counts, setCounts] = useState<AdminNavigationCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(false);
  const [adminTheme, setAdminTheme] = useState<'dark' | 'light'>(() => (
    localStorage.getItem('dzmarine-admin-theme') === 'light' ? 'light' : 'dark'
  ));

  const allowedTabs = useMemo(() => allowedAdminTabs(profile), [profile]);
  const tabParam = searchParams.get('tab');
  const activeTab: AdminTab = isAdminTab(tabParam) && allowedTabs.includes(tabParam) ? tabParam : 'overview';
  const activeMeta = adminTabMeta(activeTab);

  useEffect(() => {
    localStorage.setItem('dzmarine-admin-sidebar', collapsed ? 'collapsed' : 'expanded');
  }, [collapsed]);

  useEffect(() => {
    localStorage.setItem('dzmarine-admin-theme', adminTheme);
  }, [adminTheme]);

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
    setQuickOpen(false);
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.title = `${t(activeMeta.labelKey)} — DZ Marine Control Center`;
    return () => {
      document.title = 'DZ Marine — السوق البحري الجزائري';
    };
  }, [activeMeta.labelKey, t]);

  const loadCounts = useCallback(async () => {
    if (!isAdminTeamMember(profile)) return;
    setCountsLoading(true);
    const { data, error } = await supabase.rpc('admin_navigation_counts');
    if (!error && data) {
      setCounts(data as AdminNavigationCounts);
      setCountsLoading(false);
      return;
    }

    // Graceful fallback until the metrics migration is applied.
    const [listings, reports, payments, promotions] = await Promise.all([
      supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('listing_promotions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]);
    setCounts({
      pending_listings: listings.count ?? 0,
      open_reports: reports.count ?? 0,
      pending_payments: payments.count ?? 0,
      pending_promotions: promotions.count ?? 0,
    });
    setCountsLoading(false);
  }, [profile]);

  useEffect(() => {
    if (!profile || !isAdminTeamMember(profile)) return;
    void loadCounts();
    const handler = () => { void loadCounts(); };
    const interval = window.setInterval(handler, 120_000);
    window.addEventListener('admin:refresh-counts', handler);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('admin:refresh-counts', handler);
    };
  }, [loadCounts, profile]);

  useEffect(() => {
    if (!profile || !isAdminTeamMember(profile)) return;
    const refresh = () => {
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false)
        .then(({ count }) => setUnread(count ?? 0));
    };
    refresh();
    const channel = supabase
      .channel(`admin-unread-${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        refresh
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile]);

  const quickResults = useMemo(() => {
    const needle = quickSearch.trim().toLowerCase();
    return ADMIN_TABS
      .filter((tab) => allowedTabs.includes(tab.key))
      .filter((tab) => !needle || t(tab.labelKey).toLowerCase().includes(needle) || t(tab.descriptionKey).toLowerCase().includes(needle))
      .slice(0, 7);
  }, [allowedTabs, quickSearch, t]);

  function goToTab(tab: AdminTab) {
    setMobileOpen(false);
    setQuickOpen(false);
    setQuickSearch('');
    navigate(tab === 'overview' ? '/admin' : `/admin?tab=${tab}`);
  }

  function prefetch(tab: AdminTab) {
    window.dispatchEvent(new CustomEvent('admin:prefetch', { detail: tab }));
  }

  function badgeFor(tab: AdminTab) {
    if (!counts) return 0;
    if (tab === 'listings') return counts.pending_listings;
    if (tab === 'reports') return counts.open_reports;
    if (tab === 'payments') return counts.pending_payments;
    return 0;
  }

  async function logout() {
    setAccountOpen(false);
    // Leave the admin guard before clearing the session; otherwise the guard
    // redirects the now-signed-out owner to /login instead of the public home.
    navigate('/', { replace: true });
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <div className="admin-shell dark flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl border border-[var(--admin-border)] bg-[var(--admin-panel)] text-[var(--admin-accent)] shadow-[var(--admin-shadow)]">
            <Anchor className="h-7 w-7" />
          </span>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--admin-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" /> {t('common.loading')}
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (!isAdminTeamMember(profile)) {
    return (
      <div className="admin-shell dark flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-8 text-center shadow-[var(--admin-shadow)]">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-300 ring-1 ring-red-500/20">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <h1 className="mt-5 text-xl font-extrabold text-[var(--admin-text)]">{t('admin.noAccess')}</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--admin-muted)]">{t('admin.centerNoAccessHint')}</p>
          <Link to="/" className="btn-primary mt-6 inline-flex">
            {t('nav.home')}
          </Link>
        </div>
      </div>
    );
  }

  const sidebarWidth = collapsed ? 'lg:w-[84px]' : 'lg:w-[280px]';

  return (
    <div className={`admin-shell ${adminTheme} flex h-screen overflow-hidden`} data-admin-theme={adminTheme}>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 z-50 flex w-[280px] shrink-0 flex-col border-[var(--admin-border)] bg-[var(--admin-bg-2)] transition-[width,transform] duration-300 ltr:left-0 ltr:border-r rtl:right-0 rtl:border-l lg:static lg:translate-x-0 ${sidebarWidth} ${
          mobileOpen ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full lg:translate-x-0'
        }`}
      >
        <div className={`flex h-16 shrink-0 items-center gap-3 border-b border-[var(--admin-border)] px-4 ${collapsed ? 'lg:justify-center lg:px-2' : ''}`}>
          <Link to="/admin" className="group flex min-w-0 items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--admin-accent)] to-[var(--admin-accent-strong)] text-[var(--admin-accent-contrast)] shadow-[0_10px_30px_-12px_rgba(228,198,99,0.7)] transition group-hover:rotate-3">
              <Anchor className="h-5 w-5" />
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-col leading-none">
                <span className="truncate text-base font-extrabold text-[var(--admin-text)]">DZ Marine</span>
                <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.24em] text-[var(--admin-accent)]">
                  Control Center
                </span>
              </span>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="ms-auto hidden rounded-lg p-2 text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)] lg:inline-flex"
              aria-label={t('admin.collapseSidebar')}
            >
              <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="ms-auto rounded-lg p-2 text-[var(--admin-muted)] hover:bg-[var(--admin-panel-2)] lg:hidden"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="admin-scroll flex-1 overflow-y-auto px-3 py-4">
          {ADMIN_TAB_GROUPS.map((group) => {
            const tabs = ADMIN_TABS.filter((tab) => tab.group === group.key && allowedTabs.includes(tab.key));
            if (tabs.length === 0) return null;
            return (
              <div key={group.key} className="mb-5 last:mb-0">
                {!collapsed ? (
                  <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.24em] text-[var(--admin-faint)]">
                    {t(group.labelKey)}
                  </p>
                ) : (
                  <div className="mx-auto mb-2 h-px w-8 bg-[var(--admin-border)]" />
                )}
                <div className="space-y-1">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.key;
                    const badge = badgeFor(tab.key);
                    return (
                      <Link
                        key={tab.key}
                        to={tab.key === 'overview' ? '/admin' : `/admin?tab=${tab.key}`}
                        onClick={() => setMobileOpen(false)}
                        onMouseEnter={() => prefetch(tab.key)}
                        onFocus={() => prefetch(tab.key)}
                        title={collapsed ? t(tab.labelKey) : undefined}
                        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
                          isActive
                            ? 'bg-[var(--admin-panel-3)] text-[var(--admin-text)] admin-nav-glow'
                            : 'text-[var(--admin-muted)] hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)]'
                        } ${collapsed ? 'lg:justify-center lg:px-2' : ''}`}
                      >
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                          isActive
                            ? 'bg-[var(--admin-accent)]/15 text-[var(--admin-accent)]'
                            : 'bg-[var(--admin-panel-2)] text-[var(--admin-muted)] group-hover:text-[var(--admin-text)]'
                        }`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        {!collapsed && <span className="min-w-0 flex-1 truncate">{t(tab.labelKey)}</span>}
                        {!collapsed && badge > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500/15 px-1.5 text-[10px] font-extrabold text-red-500 dark:text-red-300">
                            {badge > 99 ? '99+' : badge}
                          </span>
                        )}
                        {collapsed && badge > 0 && (
                          <span className="absolute top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-[var(--admin-bg-2)] ltr:right-1.5 rtl:left-1.5" />
                        )}
                        {isActive && (
                          <span className="absolute inset-y-2 w-0.5 rounded-full bg-[var(--admin-accent)] ltr:left-0 rtl:right-0" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[var(--admin-border)] p-3">
          {!collapsed && (
            <Link
              to="/"
              className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 py-2.5 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="h-3.5 w-3.5" /> {t('admin.viewPlatform')}
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </Link>
          )}
          <div className={`flex items-center gap-3 rounded-xl bg-[var(--admin-panel)] p-2 ${collapsed ? 'lg:justify-center' : ''}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--admin-accent)]/30 to-[var(--admin-accent)]/5 text-sm font-extrabold text-[var(--admin-accent)] ring-1 ring-[var(--admin-accent)]/20">
              {profile.full_name.charAt(0).toUpperCase()}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-[var(--admin-text)]">{profile.full_name}</p>
                <p className="truncate text-[10px] font-semibold text-[var(--admin-muted)]">
                  {profile.admin_members?.is_owner ? t('admin.ownerBadge') : t('admin.adminBadge')}
                </p>
              </div>
            )}
            {!collapsed && (
              <button
                type="button"
                onClick={logout}
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-red-500/10 hover:text-red-400"
                aria-label={t('auth.logout')}
                title={t('auth.logout')}
              >
                <LogOut className="h-4 w-4 rtl:rotate-180" />
              </button>
            )}
          </div>
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="mt-2 hidden w-full items-center justify-center rounded-lg p-2 text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)] lg:flex"
              aria-label={t('admin.expandSidebar')}
            >
              <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--admin-border)] bg-[var(--admin-bg)]/90 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-5 lg:px-7">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)] lg:hidden"
              aria-label={t('admin.openMenu')}
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <p className="hidden text-[9px] font-bold uppercase tracking-[0.22em] text-[var(--admin-faint)] sm:block">
                {t('admin.center')} / {t(activeMeta.labelKey)}
              </p>
              <h2 className="truncate text-sm font-extrabold text-[var(--admin-text)] sm:mt-0.5 sm:text-base">
                {t(activeMeta.labelKey)}
              </h2>
            </div>

            <div className="relative mx-auto hidden w-full max-w-md md:block">
              <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={quickSearch}
                onChange={(event) => { setQuickSearch(event.target.value); setQuickOpen(true); }}
                onFocus={() => setQuickOpen(true)}
                onBlur={() => window.setTimeout(() => setQuickOpen(false), 150)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && quickResults[0]) goToTab(quickResults[0].key);
                  if (event.key === 'Escape') setQuickOpen(false);
                }}
                placeholder={t('admin.quickSearch')}
                className="h-10 w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel)] text-sm text-[var(--admin-text)] outline-none transition placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-9 ltr:pr-3 rtl:pr-9 rtl:pl-3"
                aria-label={t('admin.quickSearch')}
              />
              {quickOpen && quickSearch.trim() && (
                <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] shadow-2xl">
                  {quickResults.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-[var(--admin-muted)]">{t('admin.searchNoResults')}</p>
                  ) : (
                    quickResults.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => goToTab(tab.key)}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-start transition hover:bg-[var(--admin-panel-2)]"
                        >
                          <Icon className="h-4 w-4 text-[var(--admin-accent)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-[var(--admin-text)]">{t(tab.labelKey)}</span>
                            <span className="block truncate text-[10px] text-[var(--admin-muted)]">{t(tab.descriptionKey)}</span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="ms-auto flex items-center gap-1">
              <Link
                to="/"
                className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)] sm:inline-flex"
              >
                <ExternalLink className="h-3.5 w-3.5" /> {t('admin.viewPlatform')}
              </Link>

              <button
                type="button"
                onClick={() => setAdminTheme((value) => value === 'dark' ? 'light' : 'dark')}
                className="rounded-xl p-2.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)]"
                aria-label={t('admin.toggleTheme')}
                title={t('admin.toggleTheme')}
              >
                {adminTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative hidden sm:block">
                <Globe className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-2 rtl:right-2" />
                <select
                  value={lang}
                  onChange={(event) => setLang(event.target.value as Lang)}
                  className="h-9 appearance-none rounded-xl border border-transparent bg-transparent text-[11px] font-bold text-[var(--admin-muted)] outline-none transition hover:bg-[var(--admin-panel-2)] focus:border-[var(--admin-border)] ltr:pl-7 ltr:pr-2 rtl:pr-7 rtl:pl-2"
                  aria-label={t('admin.language')}
                >
                  {LANGS.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className={`relative rounded-xl p-2.5 transition hover:bg-[var(--admin-panel-2)] ${
                  unread > 0 ? 'text-[var(--admin-accent)]' : 'text-[var(--admin-muted)] hover:text-[var(--admin-text)]'
                }`}
                aria-label={t('dashboard.notifications')}
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white shadow ltr:right-0 rtl:left-0">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((value) => !value)}
                  className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-[var(--admin-panel-2)]"
                  aria-label={t('admin.accountMenu')}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--admin-accent)]/30 to-[var(--admin-accent)]/5 text-xs font-extrabold text-[var(--admin-accent)] ring-1 ring-[var(--admin-accent)]/20">
                    {profile.full_name.charAt(0).toUpperCase()}
                  </span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-[var(--admin-faint)] sm:block" />
                </button>

                {accountOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} />
                    <div className="absolute top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] shadow-2xl ltr:right-0 rtl:left-0">
                      <div className="border-b border-[var(--admin-border)] px-4 py-3.5">
                        <p className="truncate text-sm font-extrabold text-[var(--admin-text)]">{profile.full_name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--admin-muted)]" dir="ltr">
                          {profile.admin_members?.email ?? '—'}
                        </p>
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent)]/10 px-2 py-0.5 text-[9px] font-bold text-[var(--admin-accent)] ring-1 ring-[var(--admin-accent)]/20">
                          <ShieldCheck className="h-3 w-3" />
                          {profile.admin_members?.is_owner ? t('admin.ownerBadge') : t('admin.adminBadge')}
                        </span>
                      </div>
                      <div className="p-1.5">
                        <button
                          type="button"
                          onClick={() => { setAccountOpen(false); goToTab('overview'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)]"
                        >
                          <ShieldCheck className="h-4 w-4" /> {t('admin.center')}
                        </button>
                        {profile.admin_members?.is_owner && (
                          <button
                            type="button"
                            onClick={() => { setAccountOpen(false); goToTab('team'); }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)]"
                          >
                            <ShieldCheck className="h-4 w-4" /> {t('admin.ownAccount')}
                          </button>
                        )}
                        <Link
                          to="/"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--admin-muted)] transition hover:bg-[var(--admin-panel-2)] hover:text-[var(--admin-text)]"
                        >
                          <ExternalLink className="h-4 w-4" /> {t('admin.viewPlatform')}
                        </Link>
                        <button
                          type="button"
                          onClick={logout}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-500 transition hover:bg-red-500/10 dark:text-red-300"
                        >
                          <LogOut className="h-4 w-4 rtl:rotate-180" /> {t('auth.logout')}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          {countsLoading && (
            <div className="h-0.5 w-full overflow-hidden bg-[var(--admin-panel-2)]">
              <div className="h-full w-1/3 animate-pulse bg-[var(--admin-accent)]" />
            </div>
          )}
        </header>

        <main ref={mainRef} className="admin-grid-bg flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>

      <NotificationsModal open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
