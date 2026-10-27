import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronRight,
  Eye,
  LayoutGrid,
  LifeBuoy,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Ship,
  Sparkles,
  Star,
  Store as StoreIcon,
  Waves,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import type { Category, Listing, Store } from '@/lib/types';
import ListingCard, { ListingCardSkeleton } from '@/components/ListingCard';
import BrandMark from '@/components/BrandMark';
import { useFavorites } from '@/lib/useFavorites';
import { attachStores } from '@/lib/listingStores';
import { expirePromotions } from '@/lib/listingMaintenance';
import { usePageMeta } from '@/lib/seo';
import { categoryIcon, categoryTone } from '@/lib/categoryIcons';

export default function Home() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  usePageMeta({
    title: `${t('home.heroTitle')} — DZ Marine`,
    description: t('meta.home'),
    canonical: '/',
  });
  const navigate = useNavigate();
  const { favIds, toggle } = useFavorites();
  const [searchParams, setSearchParams] = useSearchParams();
  const marketRef = useRef<HTMLDivElement | null>(null);
  const [search, setSearch] = useState('');
  const [featured, setFeatured] = useState<Listing[]>([]);
  const [latest, setLatest] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [countListings, setCountListings] = useState(0);

  const activeCategory = searchParams.get('category') ?? '';
  const activeCategoryData = useMemo(
    () => categories.find((category) => category.slug === activeCategory) ?? null,
    [categories, activeCategory]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      void expirePromotions();
      const now = new Date().toISOString();
      const [featRes, latestRes, catRes, storeRes, countRes, categoryCountRes] = await Promise.all([
        supabase
          .from('listings')
          .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)')
          .eq('status', 'approved')
          .eq('is_featured', true)
          .gte('expires_at', now)
          .or(`featured_end.is.null,featured_end.gte.${now}`)
          .order('refreshed_at', { ascending: false })
          .limit(12),
        supabase
          .from('listings')
          .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)')
          .eq('status', 'approved')
          .gte('expires_at', now)
          .order('is_featured', { ascending: false })
          .order('refreshed_at', { ascending: false })
          .limit(24),
        supabase.from('categories').select('*').eq('is_active', true).order('sort_order'),
        supabase
          .from('stores')
          .select('*')
          .order('is_featured', { ascending: false })
          .order('rating_avg', { ascending: false })
          .limit(4),
        supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'approved').gte('expires_at', now),
        supabase.rpc('category_listing_counts'),
      ]);

      if (cancelled) return;
      const [featuredRows, latestRows] = await Promise.all([
        attachStores((featRes.data ?? []) as Listing[]),
        attachStores((latestRes.data ?? []) as Listing[]),
      ]);
      if (cancelled) return;

      setFeatured(featuredRows);
      setLatest(latestRows);
      if (catRes.data) setCategories(catRes.data);
      if (storeRes.data) setStores(storeRes.data);
      setCountListings(countRes.count ?? 0);

      if (categoryCountRes.data) {
        const counts: Record<string, number> = {};
        for (const row of categoryCountRes.data as { category_id: string; total: number }[]) {
          counts[row.category_id] = Number(row.total ?? 0);
        }
        setCategoryCounts(counts);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredFeatured = useMemo(
    () => (activeCategoryData ? featured.filter((listing) => listing.category_id === activeCategoryData.id) : featured).slice(0, 8),
    [activeCategoryData, featured]
  );
  const filteredLatest = useMemo(
    () => (activeCategoryData ? latest.filter((listing) => listing.category_id === activeCategoryData.id) : latest).slice(0, 10),
    [activeCategoryData, latest]
  );

  function selectCategory(slug: string) {
    const next = new URLSearchParams(searchParams);
    if (slug) next.set('category', slug);
    else next.delete('category');
    setSearchParams(next, { replace: true });
    window.setTimeout(() => {
      marketRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }

  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  const featuredHighlight = featured[0];
  const featuredGridClass = filteredFeatured.length === 2
    ? 'mx-auto grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4'
    : 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4';
  const storesGridClass = stores.length === 1
    ? 'mx-auto max-w-md'
    : stores.length === 2
      ? 'mx-auto grid max-w-3xl gap-3 sm:grid-cols-2 sm:gap-4'
      : stores.length === 3
        ? 'mx-auto grid max-w-5xl gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3'
        : 'grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4';

  const SectionHead = ({ eyebrow, title, to }: { eyebrow: string; title: string; to: string }) => (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <p className="pub-eyebrow flex items-center gap-1.5">
          <Waves className="h-3.5 w-3.5" /> {eyebrow}
        </p>
        <h2 className="mt-1.5 text-[22px] font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[27px]">
          {title}
        </h2>
      </div>
      <Link
        to={to}
        className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-bold text-ocean-800 shadow-pub transition duration-200 hover:border-ocean-200 hover:bg-ocean-50 hover:shadow-pub-lg dark:border-white/10 dark:bg-white/5 dark:text-aqua-200 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10"
      >
        {t('home.viewAll')}
        <Arrow className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
      </Link>
    </div>
  );

  return (
    <div>
      {/* ================= Hero ================= */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-white via-foam-50 to-foam-100 dark:border-white/5 dark:from-[#071019] dark:via-[#060d14] dark:to-[#05080c]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(63,191,186,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(47,146,198,0.12),transparent_50%)]"
        />
        <Waves
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -bottom-16 h-64 w-64 text-ocean-200/30 ltr:-left-20 rtl:-right-20 dark:text-aqua-500/5"
        />

        <div className="container-page relative py-8 sm:py-11 lg:py-14">
          <div className="grid items-center gap-8 lg:grid-cols-[1.04fr_0.96fr] lg:gap-12">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ocean-200/80 bg-white/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.13em] text-ocean-700 shadow-pub backdrop-blur dark:border-aqua-500/20 dark:bg-aqua-500/10 dark:text-aqua-300">
                <ShieldCheck className="h-3.5 w-3.5" /> {t('home.eyebrow')}
              </span>

              <h1 className="mt-4 text-[32px] font-black leading-[1.12] tracking-tight text-slate-900 dark:text-white sm:text-[44px] lg:text-[50px]">
                {t('home.heroTitleTop')}
                <span className="mt-1 block text-ocean-700 dark:text-aqua-300">
                  {t('home.heroTitleAccent')}
                </span>
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-7 text-slate-500 dark:text-slate-400 sm:text-[15px]">
                {t('home.heroSub')}
              </p>

              <form
                role="search"
                className="mt-6 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] sm:flex sm:items-center sm:gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const term = search.trim();
                  navigate(term ? `/listings?q=${encodeURIComponent(term)}` : '/listings');
                }}
              >
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ocean-400 ltr:left-3.5 rtl:right-3.5" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t('home.searchPlaceholder')}
                    aria-label={t('home.searchPlaceholder')}
                    className="h-12 w-full rounded-xl border-0 bg-transparent px-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0 ltr:pl-10 rtl:pr-10 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <button type="submit" className="btn-primary mt-1.5 h-12 w-full !rounded-xl px-6 sm:mt-0 sm:w-auto">
                  <Search className="h-4 w-4 sm:hidden" />
                  {t('shell.search')}
                </button>
              </form>

              {categories.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">{t('home.popular')}</span>
                  {categories.slice(0, 4).map((category) => {
                    const Icon = categoryIcon(category.slug);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => selectCategory(category.slug)}
                        className="pub-chip transition hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-800 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200"
                      >
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                        {localizeName(category, lang)}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-slate-200/80 pt-5 dark:border-white/5">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-black tracking-tight text-ocean-950 dark:text-white sm:text-2xl">
                    {countListings > 0 ? countListings.toLocaleString() : '—'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t('home.statListings')}</span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-black tracking-tight text-ocean-950 dark:text-white sm:text-2xl">
                    {categories.length > 0 ? categories.length : '—'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t('home.statCategories')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <LifeBuoy className="h-4 w-4 text-aqua-600 dark:text-aqua-400" />
                  <span className="text-xl font-black tracking-tight text-ocean-950 dark:text-white sm:text-2xl">1054</span>
                  <span className="max-w-[100px] text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400">{t('home.statRescue')}</span>
                </div>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[540px] lg:mx-0 lg:max-w-none">
              <div
                aria-hidden="true"
                className="absolute -inset-3 rounded-[2.5rem] bg-gradient-to-br from-aqua-200/50 via-ocean-100/30 to-sand-200/40 blur-2xl dark:from-aqua-500/10 dark:via-ocean-500/10 dark:to-sand-500/10"
              />
              {/* Brand panel — the platform logo replaces the old photo */}
              <div className="relative overflow-hidden rounded-[1.75rem] border border-white/70 bg-gradient-to-br from-[#0B3B5C] via-ocean-950 to-[#052530] shadow-pub-lg dark:border-white/10">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 opacity-[0.15]"
                  style={{
                    backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.5) 1px, transparent 0)',
                    backgroundSize: '26px 26px',
                  }}
                />
                <div aria-hidden="true" className="absolute -top-20 h-80 w-80 rounded-full bg-aqua-400/20 blur-3xl ltr:-right-16 rtl:-left-16" />
                <div aria-hidden="true" className="absolute -bottom-24 h-80 w-80 rounded-full bg-[#118A7E]/25 blur-3xl ltr:-left-20 rtl:-right-20" />

                <div className="relative flex h-[280px] flex-col items-center justify-center px-6 text-center sm:h-[340px] lg:h-[420px]">
                  <BrandMark className="h-28 w-28 drop-shadow-2xl sm:h-32 sm:w-32" />
                  <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.42em] text-aqua-300">
                    DZ MARINE MARKETPLACE
                  </p>
                  <p className="mt-3.5 text-lg font-black leading-8 text-white sm:text-xl">
                    {t('home.taglineAr')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold leading-6 text-white/60 ltr:italic rtl:normal">
                    {t('home.taglineFr')}
                  </p>
                </div>

                <div className="absolute inset-x-3.5 top-3.5 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-2.5 py-1.5 text-[10px] font-bold text-white backdrop-blur">
                    <ShieldCheck className="h-3.5 w-3.5 text-aqua-300" /> {t('home.trustedBadge')}
                  </span>
                  <span className="hidden items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-bold text-ocean-900 shadow-sm backdrop-blur sm:inline-flex">
                    <LifeBuoy className="h-3.5 w-3.5 text-aqua-600" /> 1054
                  </span>
                </div>

                <div className="absolute inset-x-3.5 bottom-3.5 sm:inset-x-4 sm:bottom-4">
                  {featuredHighlight ? (
                    <Link
                      to={`/listings/${featuredHighlight.id}`}
                      className="group flex items-center gap-2.5 rounded-2xl border border-white/50 bg-white/95 p-2.5 shadow-pub-lg backdrop-blur transition hover:bg-white dark:border-white/15 dark:bg-[#0b1118]/95 dark:hover:bg-[#0e1721]"
                    >
                      {featuredHighlight.listing_images?.[0]?.url ? (
                        <img
                          src={featuredHighlight.listing_images[0].url}
                          alt={featuredHighlight.title}
                          className="h-14 w-16 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-500 dark:bg-white/5 dark:text-aqua-400">
                          <Ship className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-[9px] font-bold uppercase tracking-[0.1em] text-ocean-600 dark:text-aqua-300">
                          {featuredHighlight.categories ? localizeName(featuredHighlight.categories, lang) : t('listing.featuredBadge')}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                          {featuredHighlight.title}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold leading-none text-ocean-800 dark:text-aqua-200">
                          {featuredHighlight.price != null
                            ? `${Number(featuredHighlight.price).toLocaleString()} ${t('common.dzd')}`
                            : t('create.free')}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ocean-50 text-ocean-700 transition group-hover:bg-ocean-700 group-hover:text-white dark:bg-white/5 dark:text-aqua-300 dark:group-hover:bg-aqua-500 dark:group-hover:text-ocean-950">
                        <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
                      </span>
                    </Link>
                  ) : (
                    <Link
                      to="/listings"
                      className="group flex items-center gap-2.5 rounded-2xl border border-white/50 bg-white/95 p-2.5 shadow-pub-lg backdrop-blur transition hover:bg-white dark:border-white/15 dark:bg-[#0b1118]/95"
                    >
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600 dark:bg-white/5 dark:text-aqua-300">
                        <Ship className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{t('home.latest')}</p>
                        <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          {countListings} {t('home.listingsCount')}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ocean-50 text-ocean-700 dark:bg-white/5 dark:text-aqua-300">
                        <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
                      </span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Category rail ================= */}
      <section className="relative z-20 -mt-5 sm:-mt-7">
        <div className="container-page">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-2 shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] sm:p-3">
            <div className="flex items-center justify-between gap-3 px-1.5 pb-2 pt-1">
              <p className="pub-eyebrow flex items-center gap-1.5">
                <LayoutGrid className="h-3.5 w-3.5" /> {t('home.browseByCategory')}
              </p>
              <div className="flex items-center gap-1.5">
                {activeCategory && (
                  <button
                    type="button"
                    onClick={() => selectCategory('')}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 transition hover:border-ocean-200 hover:text-ocean-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20"
                  >
                    <X className="h-3 w-3" /> {t('home.clearCategory')}
                  </button>
                )}
                <Link
                  to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
                  className="hidden items-center gap-1 text-[10.5px] font-bold text-ocean-700 transition hover:text-ocean-900 sm:inline-flex dark:text-aqua-300 dark:hover:text-aqua-200"
                >
                  {t('home.viewAll')}
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </Link>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar lg:grid lg:grid-cols-9 lg:overflow-visible">
              {loading && categories.length === 0
                ? Array.from({ length: 9 }).map((_, index) => (
                    <div key={index} className="h-[82px] min-w-[88px] shrink-0 skeleton lg:min-w-0 lg:shrink" />
                  ))
                : categories.map((category) => {
                    const Icon = categoryIcon(category.slug);
                    const tone = categoryTone(category.slug);
                    const isActive = activeCategory === category.slug;
                    const count = categoryCounts[category.id] ?? 0;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => selectCategory(isActive ? '' : category.slug)}
                        aria-pressed={isActive}
                        className={`group relative flex min-w-[88px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition duration-200 lg:min-w-0 lg:shrink ${
                          isActive
                            ? 'border-ocean-300 bg-ocean-50 text-ocean-900 shadow-sm dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                            : 'border-transparent bg-foam-50/70 text-slate-600 hover:border-ocean-200 hover:bg-white hover:text-ocean-800 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-white/15 dark:hover:bg-white/[0.05] dark:hover:text-white'
                        }`}
                      >
                        <span className={`flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br ${tone.gradient} text-white shadow-sm transition duration-200 group-hover:scale-105`}>
                          <Icon className="h-4 w-4" strokeWidth={1.8} />
                        </span>
                        <span className="line-clamp-1 text-[10.5px] font-bold leading-tight">{localizeName(category, lang)}</span>
                        <span className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500">
                          {count} {t('home.listingsCount')}
                        </span>
                        {isActive && (
                          <span className="absolute top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ocean-700 text-white ltr:right-1 rtl:left-1 dark:bg-aqua-400 dark:text-ocean-950">
                            <Check className="h-2 w-2" strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      </section>

      {/* ================= Featured ================= */}
      {(loading || filteredFeatured.length > 0) && (
        <section className="border-y border-slate-200/60 bg-white/70 py-9 dark:border-white/5 dark:bg-white/[0.02] sm:py-12">
          <div className="container-page">
            <SectionHead
              eyebrow={t('home.featuredHint')}
              title={activeCategoryData ? localizeName(activeCategoryData, lang) : t('home.featured')}
              to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
            />
            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => <ListingCardSkeleton key={index} />)}
              </div>
            ) : filteredFeatured.length === 1 ? (
              <div className="mx-auto max-w-4xl">
                <ListingCard
                  listing={filteredFeatured[0]}
                  isFavorite={favIds.has(filteredFeatured[0].id)}
                  onToggleFavorite={toggle}
                  variant="spotlight"
                />
              </div>
            ) : (
              <div className={featuredGridClass}>
                {filteredFeatured.map((listing, index) => (
                  <div key={listing.id} className="h-full animate-slide-up" style={{ animationDelay: `${index * 55}ms` }}>
                    <ListingCard listing={listing} isFavorite={favIds.has(listing.id)} onToggleFavorite={toggle} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================= Latest ================= */}
      <section ref={marketRef} id="market" className="container-page scroll-mt-36 py-9 sm:py-12">
        <SectionHead
          eyebrow={t('home.latestHint')}
          title={activeCategoryData ? localizeName(activeCategoryData, lang) : t('home.latest')}
          to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
        />
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, index) => <ListingCardSkeleton key={index} />)}
          </div>
        ) : filteredLatest.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center shadow-pub dark:border-white/10 dark:bg-[#0b1118] sm:p-14">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-400 dark:bg-white/5 dark:text-aqua-400">
              <Ship className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
              {activeCategoryData ? t('home.categoryEmpty') : t('listings.noResults')}
            </p>
            {activeCategoryData && (
              <button type="button" onClick={() => selectCategory('')} className="btn-secondary mx-auto mt-4">
                <X className="h-4 w-4" /> {t('home.clearCategory')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {filteredLatest.map((listing) => (
              <ListingCard key={listing.id} listing={listing} isFavorite={favIds.has(listing.id)} onToggleFavorite={toggle} />
            ))}
          </div>
        )}

        <div className="mt-7 text-center">
          <Link
            to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
            className="btn-secondary !rounded-full px-6"
          >
            {t('home.viewAll')}
            <Arrow className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ================= Stores ================= */}
      {stores.length > 0 && (
        <section className="border-t border-slate-200/60 bg-white/70 py-9 dark:border-white/5 dark:bg-white/[0.02] sm:py-12">
          <div className="container-page">
            <SectionHead eyebrow={t('home.storesHint')} title={t('home.stores')} to="/stores" />
            <div className={storesGridClass}>
              {stores.map((store, index) => (
                <Link
                  key={store.id}
                  to={`/stores/${store.slug}`}
                  className="group flex h-full animate-slide-up flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-pub transition duration-300 hover:-translate-y-1 hover:border-ocean-200 hover:shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] dark:hover:border-aqua-500/30"
                  style={{ animationDelay: `${index * 55}ms` }}
                >
                  <div className="flex items-start gap-3">
                    {store.logo_url ? (
                      <img
                        src={store.logo_url}
                        alt={store.name}
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/10"
                      />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ocean-600 to-ocean-950 text-white shadow-sm">
                        <StoreIcon className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                        <span className="truncate">{store.name}</span>
                        {store.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-500">
                        <Star className="h-3 w-3 fill-current" />
                        {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                        <MapPin className="h-3 w-3" /> {store.wilaya}
                      </p>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-ocean-600 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 dark:text-slate-600" />
                  </div>
                  {store.description && (
                    <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{store.description}</p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10.5px] dark:border-white/5">
                    <span className="flex items-center gap-1 font-medium text-slate-400 dark:text-slate-500">
                      <Eye className="h-3.5 w-3.5" /> {store.followers_count} {t('stores.followers')}
                    </span>
                    <span className="font-semibold text-ocean-700 dark:text-aqua-300">{t('nav.stores')}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================= Sell CTA ================= */}
      <section className="container-page py-9 sm:py-12">
        <div className="relative grid overflow-hidden rounded-[2rem] border border-ocean-100 bg-gradient-to-br from-ocean-50 via-white to-aqua-50 p-5 shadow-pub-lg dark:border-white/10 dark:from-[#0a1620] dark:via-[#0b1118] dark:to-[#08201f] sm:p-8 lg:grid-cols-[1fr_340px] lg:items-center lg:gap-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 h-56 w-56 rounded-full border border-ocean-200/50 ltr:-right-10 rtl:-left-10 dark:border-white/5"
          />
          <div className="relative min-w-0">
            <p className="pub-eyebrow flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> {t('home.ctaEyebrow')}
            </p>
            <h2 className="mt-2 text-xl font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[26px]">
              {t('home.ctaTitle')}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('home.ctaDesc')}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link to="/create-listing" className="btn-primary !rounded-full px-5">
                <PlusCircle className="h-4 w-4" /> {t('nav.addListing')}
              </Link>
              <Link to="/stores" className="btn-secondary !rounded-full px-5">
                <StoreIcon className="h-4 w-4" /> {t('stores.title')}
              </Link>
              {!profile && (
                <Link to="/signup" className="btn-secondary !rounded-full px-5">
                  {t('auth.signup')}
                </Link>
              )}
            </div>
          </div>

          <div className="relative mt-5 hidden overflow-hidden rounded-2xl lg:mt-0 lg:block">
            <img
              src="/images/cta-marine.jpg"
              alt=""
              loading="lazy"
              className="h-48 w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/65 via-ocean-950/5 to-transparent" />
            <span className="absolute bottom-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-ocean-900 backdrop-blur ltr:left-3 rtl:right-3">
              <ShieldCheck className="h-3.5 w-3.5 text-aqua-600" /> {t('shell.verifiedListings')}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
