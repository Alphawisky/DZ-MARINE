import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  Star,
  Store as StoreIcon,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { wilayaLabel, type Store } from '@/lib/types';
import { usePageMeta } from '@/lib/seo';

type StoreFilter = 'all' | 'verified' | 'featured';

function StoreCard({ store }: { store: Store }) {
  const { t, lang } = useUi();

  return (
    <Link
      to={`/stores/${store.slug}`}
      className="group card card-hover flex h-full flex-col overflow-hidden"
      aria-label={store.name}
    >
      <div className="relative h-28 shrink-0 overflow-hidden bg-gradient-to-br from-ocean-800 via-ocean-900 to-aqua-900 dark:from-ocean-950 dark:via-[#082235] dark:to-[#050d14] sm:h-32">
        {store.cover_url ? (
          <img
            src={store.cover_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <>
            <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full border border-white/15" />
            <div className="absolute -bottom-16 left-10 h-32 w-32 rounded-full bg-aqua-400/15 blur-2xl" />
            <StoreIcon className="absolute bottom-4 left-5 h-12 w-12 text-white/20" strokeWidth={1.2} />
          </>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/55 via-transparent to-transparent" />
        {store.is_featured && (
          <span className="badge-featured absolute top-3 ltr:left-3 rtl:right-3">
            <Star className="h-3 w-3 fill-current" />
            {t('listing.featuredBadge')}
          </span>
        )}
        <span className="absolute bottom-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur ltr:right-3 rtl:left-3 dark:bg-ocean-950/80 dark:text-slate-100">
          <Users className="h-3 w-3" />
          {store.followers_count} {t('stores.followers')}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 pt-0">
        <div className="-mt-8 flex items-end justify-between gap-3">
          {store.logo_url ? (
            <img
              src={store.logo_url}
              alt=""
              loading="lazy"
              className="h-16 w-16 rounded-2xl border-4 border-white bg-white object-cover shadow-pub dark:border-[#0b1118] dark:bg-[#0b1118]"
            />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-gradient-to-br from-ocean-600 to-aqua-600 text-white shadow-pub dark:border-[#0b1118]">
              <StoreIcon className="h-7 w-7" />
            </span>
          )}
          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20">
            <Star className="h-3 w-3 fill-current" />
            {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
          </span>
        </div>

        <div className="mt-3 min-w-0">
          <h3 className="flex min-w-0 items-center gap-1.5 text-base font-extrabold text-slate-800 transition group-hover:text-ocean-800 dark:text-slate-100 dark:group-hover:text-aqua-200">
            <span className="truncate">{store.name}</span>
            {store.is_verified && (
              <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" aria-label={t('stores.verified')} />
            )}
          </h3>
          <div className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-ocean-400 dark:text-aqua-500" />
            <span className="truncate">
              {wilayaLabel(store.wilaya, lang)}
              {store.commune ? ` — ${store.commune}` : ''}
            </span>
          </div>
          {store.description && (
            <p className="mt-2 line-clamp-2 min-h-[2.5rem] break-words text-xs leading-5 text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
              {store.description}
            </p>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-ocean-700 dark:border-white/5 dark:text-aqua-300">
          <span>{t('stores.visit')}</span>
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}

function StoreCardSkeleton() {
  return (
    <div
      className="card overflow-hidden"
      aria-hidden="true"
    >
      <div className="h-28 animate-pulse bg-slate-200/75 dark:bg-white/5 sm:h-32" />
      <div className="space-y-3 p-4 pt-0">
        <div className="-mt-8 h-16 w-16 animate-pulse rounded-2xl border-4 border-white bg-slate-200 dark:border-[#0b1118] dark:bg-white/10" />
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
        <div className="h-2.5 w-1/2 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
        <div className="h-8 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
      </div>
    </div>
  );
}

export default function Stores() {
  const { t } = useUi();
  usePageMeta({
    title: `${t('stores.title')} — DZ Marine`,
    description: t('meta.stores'),
    canonical: '/stores',
  });
  const [stores, setStores] = useState<Store[]>([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<StoreFilter>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let req = supabase.from('stores').select('*').order('is_featured', { ascending: false }).limit(60);
      if (q) req = req.ilike('name', `%${q}%`);
      const { data } = await req;
      if (!cancelled) {
        // Keep the previous list visible while a new search loads
        // (same behaviour as before the redesign).
        setStores(data ?? []);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [q]);

  // Verified stores first, then featured — display ordering only, the
  // server query above is unchanged.
  const visibleStores = useMemo(() => {
    const ordered = [...stores].sort(
      (a, b) => Number(b.is_verified) - Number(a.is_verified) || Number(b.is_featured) - Number(a.is_featured),
    );
    if (filter === 'verified') return ordered.filter((s) => s.is_verified);
    if (filter === 'featured') return ordered.filter((s) => s.is_featured);
    return ordered;
  }, [stores, filter]);

  const verifiedCount = stores.filter((s) => s.is_verified).length;
  const featuredCount = stores.filter((s) => s.is_featured).length;

  const filters: { id: StoreFilter; label: string; count: number; icon: typeof StoreIcon }[] = [
    { id: 'all', label: t('v2.stores.all'), count: stores.length, icon: StoreIcon },
    { id: 'verified', label: t('v2.stores.verifiedOnly'), count: verifiedCount, icon: BadgeCheck },
    { id: 'featured', label: t('v2.stores.featuredOnly'), count: featuredCount, icon: Sparkles },
  ];

  return (
    <div className="container-page page-fade py-5 sm:py-8">
      <div className="mb-4">
        <BackArrow showLabel />
      </div>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="hero-gradient relative overflow-hidden rounded-3xl px-5 pb-16 pt-7 text-white shadow-pub-lg sm:px-8 sm:pb-20 sm:pt-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-aqua-400/20 blur-3xl" />
        <div className="relative">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-aqua-300">
            <StoreIcon className="h-3.5 w-3.5" />
            {t('home.stores')}
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{t('stores.title')}</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200/85">{t('stores.subtitle')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-aqua-300" />
              {t('shell.trusted')}
            </span>
            <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
              <StoreIcon className="h-3.5 w-3.5 text-aqua-300" />
              {stores.length} {t('listings.results')}
            </span>
          </div>
        </div>
      </section>

      {/* ── Search + filters (overlaps the hero) ─────────────────────── */}
      <div className="relative z-10 -mt-10 px-1 sm:-mt-12 sm:px-4">
        <div className="card p-3 shadow-pub-lg sm:p-4">
          <label className="relative block">
            <span className="sr-only">{t('stores.searchPlaceholder')}</span>
            <Search className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 ltr:left-3.5 rtl:right-3.5" />
            <input
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder={t('stores.searchPlaceholder')}
              className="input !h-12 !ps-11 !text-[15px]"
            />
          </label>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-0.5 no-scrollbar" role="group" aria-label={t('stores.title')}>
            {filters.map(({ id, label, count, icon: Icon }) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition ${
                    active
                      ? 'bg-ocean-700 text-white shadow-pub dark:bg-aqua-600 dark:text-ocean-950'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-ocean-200 hover:text-ocean-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-extrabold leading-none ${
                      active ? 'bg-white/20 text-white dark:bg-ocean-950/20 dark:text-ocean-950' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6">
        {q && !loading && (
          <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {visibleStores.length} {t('listings.results')} · “{q}”
          </p>
        )}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <StoreCardSkeleton key={index} />
            ))}
          </div>
        ) : visibleStores.length === 0 ? (
          <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
              <SearchX className="h-7 w-7" />
            </span>
            <h3 className="mt-4 text-lg font-extrabold text-slate-800 dark:text-slate-100">{t('listings.noResults')}</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{t('listings.noResultsHint')}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {q && (
                <button type="button" onClick={() => setQ('')} className="btn-secondary min-h-[44px]">
                  {t('listings.clear')}
                </button>
              )}
              {filter !== 'all' && (
                <button type="button" onClick={() => setFilter('all')} className="btn-ghost min-h-[44px]">
                  {t('v2.stores.all')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStores.map((store) => (
              <StoreCard key={store.id} store={store} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
