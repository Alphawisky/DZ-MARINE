import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowUp, Bell, Check, ChevronDown, Compass, Heart, Home, LayoutDashboard, LayoutGrid,
  LifeBuoy, LogOut, Mail, Menu, MessageSquare, Moon, Phone, PlusCircle, Search, ShieldCheck,
  ShoppingBag, Sparkles, Store, Sun, User, X,
} from 'lucide-react';
import LanguageFlag from '@/components/LanguageFlag';
import { useAuth } from '@/lib/auth';
import { useUi, localizeName, type Lang } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import { supabase } from '@/lib/supabase';
import NotificationsModal from '@/components/NotificationsModal';
import BrandMark from '@/components/BrandMark';

const langs: { code: Lang; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

export default function Layout() {
  const { profile } = useAuth();
  const { t, lang, setLang, theme, toggleTheme } = useUi();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCats, setQuickCats] = useState<Category[]>([]);
  const isAdmin = isAdminTeamMember(profile);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
    setLangOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // Smart search suggestions: real active categories, fetched on first open
  useEffect(() => {
    if (!searchOpen || quickCats.length > 0) return;
    let cancelled = false;
    supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .limit(6)
      .then(({ data }: { data: Category[] | null }) => {
        if (!cancelled && data) setQuickCats(data);
      });
    return () => { cancelled = true; };
  }, [searchOpen, quickCats.length]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/listings') {
      setSearchTerm(new URLSearchParams(location.search).get('q') ?? '');
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setProgress(max > 0 ? (h.scrollTop / max) * 100 : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!profile || !isAdminTeamMember(profile)) {
      setUnread(0);
      return;
    }
    const refresh = () =>
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false)
        .then(({ count }) => setUnread(count ?? 0));
    refresh();
    const channel = supabase
      .channel(`unread-${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        () => refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile]);

  const navItems = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/listings', label: t('nav.listings'), icon: LayoutGrid },
    { to: '/stores', label: t('nav.stores'), icon: Store },
    { to: '/directory', label: t('nav.directory'), icon: Compass },
  ];

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `pub-nav-link ${isActive ? 'is-active' : ''}`;

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = searchTerm.trim();
    navigate(term ? `/listings?q=${encodeURIComponent(term)}` : '/listings');
    setMobileOpen(false);
  }

  async function handleSignOut() {
    setMenuOpen(false);
    setMobileOpen(false);
    await supabase.auth.signOut();
    navigate('/');
  }

  return (
    <div className="public-shell flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-ocean-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white ltr:left-3 rtl:right-3"
      >
        {t('shell.skip')}
      </a>

      {/* Scroll progress moved into the sticky header below. */}

      {isAdmin && (
        <div className="border-b border-white/5 bg-[#07141d] text-slate-300">
          <div className="container-page flex flex-wrap items-center justify-between gap-2 py-2 text-[11px] font-semibold">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-brass-300" />
              {t('admin.previewMode')}
            </span>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/30 bg-brass-400/10 px-3 py-1 text-brass-200 transition hover:border-brass-400/60 hover:bg-brass-400/20"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> {t('admin.backToCenter')}
            </Link>
          </div>
        </div>
      )}


      <header className="pub-header-surface sticky top-0 z-50 border-b border-slate-200/80 shadow-[0_12px_36px_-30px_rgb(11_42_64_/_0.5)] dark:border-white/10">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5" aria-hidden="true">
          <div
            className="h-full bg-gradient-to-r from-aqua-400 via-ocean-500 to-ocean-700 transition-[width] duration-150 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="container-page flex h-14 items-center gap-1 sm:gap-3 sm:h-[74px]">
          <Link to="/" className="group flex shrink-0 items-center gap-2">
            <BrandMark className="h-8 w-8 transition duration-300 group-hover:-rotate-3 sm:h-11 sm:w-11" />
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-[19px]">
                DZ Marine
              </span>
              <span className="mt-1 hidden text-[9px] font-bold uppercase tracking-[0.16em] text-ocean-600 sm:block dark:text-aqua-300">
                {t('shell.tagline')}
              </span>
            </span>
          </Link>

          <form
            role="search"
            onSubmit={handleSearch}
            className="relative mx-auto hidden min-w-0 max-w-xl flex-1 items-center lg:flex"
          >
            <Search className="pointer-events-none absolute h-4 w-4 text-slate-400 ltr:left-3.5 rtl:right-3.5" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={t('shell.searchPlaceholder')}
              aria-label={t('shell.searchPlaceholder')}
              className="pub-search-input h-11 w-full rounded-full border border-slate-200 bg-foam-100/80 text-sm text-slate-700 shadow-[0_1px_2px_rgb(11_42_64_/_0.04)] outline-none transition placeholder:text-slate-400 focus:border-ocean-400 focus:bg-white focus:ring-4 focus:ring-ocean-500/10 ltr:pl-10 ltr:pr-24 rtl:pr-10 rtl:pl-24 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-aqua-500/60 dark:focus:bg-white/[0.07]"
            />
            <button
              type="submit"
              className="absolute inline-flex h-8 items-center gap-1 rounded-full bg-ocean-700 px-4 text-xs font-bold text-white transition hover:bg-ocean-800 ltr:right-1.5 rtl:left-1.5"
            >
              {t('shell.search')}
            </button>
          </form>

          <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
            <button
              onClick={() => setSearchOpen((open) => !open)}
              className="pub-icon-btn !h-8 !w-8 sm:!h-10 sm:!w-10 lg:hidden"
              aria-label={t('shell.search')}
              aria-expanded={searchOpen}
              title={t('shell.search')}
            >
              <Search className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangOpen((open) => !open)}
                className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/70 py-1 shadow-pub transition hover:border-ocean-200 ltr:pl-1.5 ltr:pr-1 rtl:pr-1.5 rtl:pl-1 sm:gap-1.5 sm:ltr:pl-2 sm:ltr:pr-1.5 sm:rtl:pr-2 sm:rtl:pl-1.5 dark:border-white/10 dark:bg-white/5 dark:hover:border-white/20"
                aria-label={t('shell.language')}
                aria-expanded={langOpen}
                title={t('shell.language')}
              >
                <LanguageFlag code={lang} />
                <span className="max-w-[44px] truncate text-[11px] font-semibold text-slate-600 sm:max-w-none sm:text-xs dark:text-slate-300">
                  {langs.find((l) => l.code === lang)?.label}
                </span>
                <ChevronDown className={`h-3 w-3 text-slate-400 transition duration-200 ${langOpen ? 'rotate-180' : ''}`} />
              </button>

              {langOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} aria-hidden="true" />
                  <div
                    role="menu"
                    className="pub-menu absolute top-full z-50 mt-2 w-44 animate-slide-up overflow-hidden rounded-2xl p-1.5 ltr:right-0 rtl:left-0"
                  >
                    {langs.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLang(l.code);
                          setLangOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-150 ${
                          lang === l.code
                            ? 'bg-ocean-50 text-ocean-800 dark:bg-aqua-500/10 dark:text-aqua-300'
                            : 'text-slate-600 hover:bg-foam-100 hover:text-ocean-800 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                        }`}
                      >
                        <LanguageFlag code={l.code} className="h-4 w-4" />
                        <span className="flex-1 text-start">{l.label}</span>
                        {lang === l.code && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button
              onClick={toggleTheme}
              className="pub-icon-btn !h-8 !w-8 sm:!h-10 sm:!w-10"
              aria-label={t('admin.toggleTheme')}
              title={t('admin.toggleTheme')}
            >
              {theme === 'light' ? <Moon className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" /> : <Sun className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" />}
            </button>

            {profile && (
              <>
                {!isAdmin && (
                  <>
                    <Link
                      to="/messages"
                      className="pub-icon-btn !h-8 !w-8 sm:!h-10 sm:!w-10"
                      aria-label={t('msg.title')}
                      title={t('msg.title')}
                    >
                      <MessageSquare className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" />
                    </Link>
                    <Link
                      to="/favorites"
                      className="pub-icon-btn !h-8 !w-8 sm:!h-10 sm:!w-10"
                      aria-label={t('dashboard.favorites')}
                      title={t('dashboard.favorites')}
                    >
                      <Heart className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px]" />
                    </Link>
                  </>
                )}
                {isAdmin && (
                  <button
                    onClick={() => setNotifOpen(true)}
                    className={`pub-icon-btn relative hidden sm:inline-flex ${unread > 0 ? 'text-brass-600 dark:text-brass-300' : ''}`}
                    aria-label={t('dashboard.notifications')}
                    title={t('dashboard.notifications')}
                  >
                    <Bell className="h-[18px] w-[18px]" />
                    {unread > 0 && (
                      <span className="absolute top-0.5 flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow ltr:right-0.5 rtl:left-0.5">
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </button>
                )}
              </>
            )}

            {!isAdmin && (
              <Link to="/create-listing" className="btn-primary ms-1 hidden !rounded-full !px-5 !py-2 lg:inline-flex">
                <PlusCircle className="h-4 w-4" /> {t('nav.addListing')}
              </Link>
            )}

            <div className="relative">
              <button
                onClick={() => setMenuOpen((open) => !open)}
                className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-pub transition hover:border-ocean-200 ltr:pl-1.5 rtl:pr-1.5 dark:border-white/10 dark:bg-white/5 dark:hover:border-white/20"
                aria-label={t('shell.account')}
                aria-expanded={menuOpen}
                title={t('shell.account')}
              >
                {profile ? (
                  profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt=""
                      className="h-9 w-9 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-ocean-600 to-ocean-950 text-sm font-bold text-white shadow">
                      {profile.full_name.charAt(0).toUpperCase()}
                    </span>
                  )
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ocean-100 bg-foam-100/80 text-ocean-700 transition group-hover:border-ocean-200 dark:border-aqua-500/25 dark:bg-aqua-500/10 dark:text-aqua-300">
                    <User className="h-[18px] w-[18px]" />
                  </span>
                )}
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${menuOpen ? 'rotate-180' : ''}`} />
              </button>

              {menuOpen && profile && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                    <div className="pub-menu absolute top-full z-50 mt-2 w-64 animate-slide-up overflow-hidden rounded-2xl p-1.5 ltr:right-0 rtl:left-0">
                      <div className="border-b border-slate-100 px-3.5 py-3 dark:border-white/10">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{profile.full_name}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {isAdmin ? t('admin.adminBadge') : t('shell.member')}
                        </p>
                      </div>
                      <div className="p-1">
                        {isAdmin ? (
                          <>
                            <Link
                              to="/admin"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl bg-brass-400/10 px-3 py-2.5 text-sm font-semibold text-brass-700 transition hover:bg-brass-400/20 dark:text-brass-300"
                            >
                              <ShieldCheck className="h-4 w-4" /> {t('admin.center')}
                            </Link>
                            <button
                              onClick={() => {
                                setMenuOpen(false);
                                setNotifOpen(true);
                              }}
                              className="pub-account-link"
                            >
                              <Bell className="h-4 w-4" /> {t('dashboard.notifications')}
                            </button>
                            <button
                              onClick={handleSignOut}
                              className="mt-1 flex w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2.5 pt-3 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-white/10 dark:text-red-400 dark:hover:bg-red-500/10"
                            >
                              <LogOut className="h-4 w-4" /> {t('auth.logout')}
                            </button>
                          </>
                        ) : (
                          <>
                            <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="pub-account-link">
                              <LayoutDashboard className="h-4 w-4" /> {t('nav.dashboard')}
                            </Link>
                            <Link to="/my-store" onClick={() => setMenuOpen(false)} className="pub-account-link">
                              <ShoppingBag className="h-4 w-4" /> {t('dashboard.myStore')}
                            </Link>
                            <Link to="/messages" onClick={() => setMenuOpen(false)} className="pub-account-link">
                              <MessageSquare className="h-4 w-4" /> {t('msg.title')}
                            </Link>
                            <Link to="/favorites" onClick={() => setMenuOpen(false)} className="pub-account-link">
                              <Heart className="h-4 w-4" /> {t('dashboard.favorites')}
                            </Link>
                            <button
                              onClick={handleSignOut}
                              className="mt-1 flex w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2.5 pt-3 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-white/10 dark:text-red-400 dark:hover:bg-red-500/10"
                            >
                              <LogOut className="h-4 w-4" /> {t('auth.logout')}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {menuOpen && !profile && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                    <div className="pub-menu absolute top-full z-50 mt-2 w-56 animate-slide-up overflow-hidden rounded-2xl p-1.5 ltr:right-0 rtl:left-0">
                      <div className="border-b border-slate-100 px-3.5 py-3 dark:border-white/10">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{t('shell.account')}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{t('shell.tagline')}</p>
                      </div>
                      <div className="p-1">
                        <Link to="/login" onClick={() => setMenuOpen(false)} className="pub-account-link">
                          <User className="h-4 w-4" /> {t('auth.login')}
                        </Link>
                        <Link to="/signup" onClick={() => setMenuOpen(false)} className="pub-account-link">
                          <Sparkles className="h-4 w-4" /> {t('auth.signup')}
                        </Link>
                      </div>
                    </div>
                  </>
                )}
              </div>

            <button
              className="pub-icon-btn !h-8 !w-8 md:hidden"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label={mobileOpen ? t('shell.closeMenu') : t('shell.openMenu')}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-4 w-4 sm:h-5 sm:w-5" /> : <Menu className="h-4 w-4 sm:h-5 sm:w-5" />}
            </button>
          </div>
        </div>

        {/* Smart search popover */}
        {searchOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setSearchOpen(false)} aria-hidden="true" />
            <div className="absolute inset-x-0 top-full z-50 mt-1 animate-slide-up border-b border-slate-200/80 bg-white/95 shadow-pub-xl backdrop-blur-md dark:border-white/10 dark:bg-[#071019]/95">
              <div className="container-page py-3">
                <form
                  role="search"
                  onSubmit={(event) => {
                    handleSearch(event);
                    setSearchOpen(false);
                  }}
                  className="relative flex items-center"
                >
                  <Search className="pointer-events-none absolute h-4 w-4 text-slate-400 ltr:left-3.5 rtl:right-3.5" />
                  <input
                    type="search"
                    autoFocus
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder={t('shell.searchPlaceholder')}
                    aria-label={t('shell.searchPlaceholder')}
                    className="pub-search-input h-11 w-full rounded-full border border-slate-200 bg-foam-100/80 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-ocean-400 focus:bg-white focus:ring-4 focus:ring-ocean-500/10 ltr:pl-10 ltr:pr-24 rtl:pr-10 rtl:pl-24 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:placeholder:text-slate-500"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ltr:right-[76px] rtl:left-[76px] dark:hover:bg-white/10"
                      aria-label={t('shell.closeMenu')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="absolute inline-flex h-8 items-center rounded-full bg-ocean-700 px-4 text-xs font-bold text-white transition hover:bg-ocean-800 ltr:right-1.5 rtl:left-1.5 dark:bg-aqua-500 dark:hover:bg-aqua-600"
                  >
                    {t('shell.search')}
                  </button>
                </form>

                {quickCats.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">{t('home.popular')}</span>
                    {quickCats.slice(0, 5).map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => {
                          navigate(`/listings?category=${category.slug}`);
                          setSearchOpen(false);
                        }}
                        className="pub-chip transition hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-800 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200"
                      >
                        {localizeName(category, lang)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        <div className="hidden border-t border-slate-200/70 md:block dark:border-white/5">
          <div className="container-page flex items-center gap-1 overflow-x-auto py-1 no-scrollbar">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={linkCls}>
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] md:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-ocean-950/55"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('shell.mainNav')}
            className="pub-mobile-panel pub-drawer-in absolute top-0 flex h-full w-[86%] max-w-sm flex-col ltr:right-0 rtl:left-0"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 dark:border-white/10">
              <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
                <BrandMark className="h-10 w-10" />
                <span className="flex flex-col leading-none">
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">DZ Marine</span>
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-ocean-600 dark:text-aqua-300">
                    {t('shell.tagline')}
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="pub-icon-btn"
                aria-label={t('shell.closeMenu')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5">
              <p className="pub-eyebrow px-2">{t('shell.mainNav')}</p>
              <nav className="mt-2 flex flex-col gap-1">
                {navItems.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                        isActive
                          ? 'bg-ocean-50 text-ocean-800 dark:bg-aqua-500/10 dark:text-aqua-300'
                          : 'text-slate-600 hover:bg-foam-100 hover:text-ocean-800 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                      }`
                    }
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-ocean-700 shadow-pub dark:bg-white/5 dark:text-aqua-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    {label}
                  </NavLink>
                ))}
                {isAdmin && (
                  <NavLink
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-brass-700 transition hover:bg-brass-400/10 dark:text-brass-300"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-400/15 text-brass-700 dark:text-brass-300">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    {t('admin.center')}
                  </NavLink>
                )}
              </nav>

              {profile && (
                <>
                  <div className="my-5 h-px bg-slate-100 dark:bg-white/10" />
                  <p className="pub-eyebrow px-2">{t('shell.account')}</p>
                  <div className="mt-2 flex flex-col gap-0.5">
                    {!isAdmin && (
                      <>
                        <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="pub-account-link">
                          <LayoutDashboard className="h-4 w-4" /> {t('nav.dashboard')}
                        </Link>
                        <Link to="/my-store" onClick={() => setMobileOpen(false)} className="pub-account-link">
                          <ShoppingBag className="h-4 w-4" /> {t('dashboard.myStore')}
                        </Link>
                        <Link to="/messages" onClick={() => setMobileOpen(false)} className="pub-account-link">
                          <MessageSquare className="h-4 w-4" /> {t('msg.title')}
                        </Link>
                        <Link to="/favorites" onClick={() => setMobileOpen(false)} className="pub-account-link">
                          <Heart className="h-4 w-4" /> {t('dashboard.favorites')}
                        </Link>
                      </>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          setNotifOpen(true);
                        }}
                        className="pub-account-link"
                      >
                        <Bell className="h-4 w-4" /> {t('dashboard.notifications')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4" /> {t('auth.logout')}
                    </button>
                  </div>
                </>
              )}

              {!profile && (
                <div className="mt-6 grid gap-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary">
                    <User className="h-4 w-4" /> {t('auth.login')}
                  </Link>
                  <Link to="/signup" onClick={() => setMobileOpen(false)} className="btn-primary">
                    {t('auth.signup')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" key={location.pathname} className="animate-fade-in flex-1">
        <Outlet />
      </main>

      {isAdmin && (
        <NotificationsModal open={notifOpen} onClose={() => setNotifOpen(false)} />
      )}

      <footer className="mt-10">
        {location.pathname !== '/' && (
        <div className="pub-cta-band relative overflow-hidden text-white">
          <div className="pointer-events-none absolute -top-24 h-64 w-64 rounded-full border border-white/10 ltr:-right-16 rtl:-left-16" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-32 h-72 w-72 rounded-full bg-aqua-400/10 blur-2xl ltr:left-1/4 rtl:right-1/4" aria-hidden="true" />
          <div className="container-page relative flex flex-col gap-7 py-12 lg:flex-row lg:items-center lg:justify-between lg:py-14">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-aqua-200">
                <Sparkles className="h-3.5 w-3.5" /> {t('shell.sell')}
              </span>
              <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('shell.sellTitle')}</h2>
              <p className="mt-2 max-w-xl text-sm leading-7 text-white/70">{t('shell.sellDesc')}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {isAdmin ? (
                <Link
                  to="/admin"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-ocean-900 shadow-lg transition hover:bg-aqua-50 active:scale-[0.98]"
                >
                  <ShieldCheck className="h-4 w-4" /> {t('admin.center')}
                </Link>
              ) : (
                <Link
                  to="/create-listing"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-ocean-900 shadow-lg transition hover:bg-aqua-50 active:scale-[0.98]"
                >
                  <PlusCircle className="h-4 w-4" /> {t('nav.addListing')}
                </Link>
              )}
              {!profile && (
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/15 active:scale-[0.98]"
                >
                  {t('auth.signup')}
                </Link>
              )}
            </div>
          </div>
        </div>
        )}

        <div className="pub-footer text-slate-300">
          <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <BrandMark className="h-11 w-11" />
                <span className="flex flex-col leading-none">
                  <span className="text-lg font-extrabold text-white">DZ Marine</span>
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-aqua-300">
                    {t('shell.tagline')}
                  </span>
                </span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-7 text-slate-400">{t('auth.subtitle')}</p>
              <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-aqua-300" /> {t('shell.verifiedListings')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                  <LifeBuoy className="h-3.5 w-3.5 text-aqua-300" /> {t('shell.available')}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white">{t('shell.explore')}</h3>
              <ul className="mt-4 space-y-2.5">
                <li><Link to="/listings" className="pub-footer-link">{t('listings.title')}</Link></li>
                <li><Link to="/stores" className="pub-footer-link">{t('stores.title')}</Link></li>
                <li><Link to="/directory" className="pub-footer-link">{t('dir.title')}</Link></li>
                <li><Link to="/favorites" className="pub-footer-link">{t('dashboard.favorites')}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white">{t('shell.account')}</h3>
              <ul className="mt-4 space-y-2.5">
                <li><Link to="/create-listing" className="pub-footer-link">{t('nav.addListing')}</Link></li>
                <li><Link to="/dashboard" className="pub-footer-link">{t('nav.dashboard')}</Link></li>
                <li><Link to="/my-store" className="pub-footer-link">{t('dashboard.myStore')}</Link></li>
                <li><Link to="/dashboard/plans" className="pub-footer-link">{t('monetize.subscribe')}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white">{t('shell.support')}</h3>
              <div className="mt-4 space-y-3">
                <a href="tel:1054" className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 transition hover:border-aqua-400/40 hover:bg-white/10">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-aqua-400/15 text-aqua-300">
                    <Phone className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-[11px] text-slate-400">{t('shell.hotline')}</span>
                    <span className="block text-sm font-bold text-white">1054</span>
                  </span>
                </a>
                <a href="mailto:admin@dzmarine.dz" className="pub-footer-link">
                  <Mail className="h-4 w-4 text-aqua-300" /> admin@dzmarine.dz
                </a>
                <Link to="/privacy" className="pub-footer-link">
                  <ShieldCheck className="h-4 w-4 text-aqua-300" /> {t('footer.privacy')}
                </Link>
                <Link to="/terms" className="pub-footer-link">
                  <ShieldCheck className="h-4 w-4 text-aqua-300" /> {t('footer.terms')}
                </Link>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10">
            <div className="container-page flex flex-col items-center justify-between gap-3 py-5 text-xs text-slate-500 sm:flex-row">
              <span>© {new Date().getFullYear()} DZ Marine — {t('shell.rights')}</span>
              <div className="flex flex-wrap items-center justify-center gap-4">
                <Link to="/privacy" className="transition hover:text-white">{t('footer.privacy')}</Link>
                <span className="h-3 w-px bg-white/15" aria-hidden="true" />
                <Link to="/terms" className="transition hover:text-white">{t('footer.terms')}</Link>
                <span className="h-3 w-px bg-white/15" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="inline-flex items-center gap-1.5 transition hover:text-white"
                >
                  <ArrowUp className="h-3.5 w-3.5" /> {t('shell.backToTop')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
