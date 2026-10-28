import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Search,
  SearchX,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { wilayaLabel, type Store } from '@/lib/types';
import { usePageMeta } from '@/lib/seo';

function StoreCard({ store }: { store: Store }) {
  const { t, lang } = useUi();

  return (
    <Link
      to={`/stores/${store.slug}`}
      className="group card-hover flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
    >
      <div className="relative h-32 overflow-hidden bg-gradient-to-br from-ocean-800 via-ocean-900 to-aqua-900">
        {store.cover_url ? (
          <img
            src={store.cover_url}
            alt=""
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
        <span className="absolute bottom-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur ltr:right-3 rtl:left-3 dark:bg-ocean-950/80 dark:text-slate-100">
          <Users className="h-3 w-3" />
          {store.followers_count} {t('stores.followers')}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 pt-0">
        <div className="-mt-7 flex items-end justify-between gap-3">
          {store.logo_url ? (
            <img
              src={store.logo_url}
              alt=""
              className="h-16 w-16 rounded-2xl border-4 border-white bg-white object-cover shadow-pub dark:border-[#0b1118] dark:bg-[#0b1118]"
            />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-ocean-700 text-white shadow-pub dark:border-[#0b1118]">
              <StoreIcon className="h-7 w-7" />
            </span>
          )}
          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20">
            <Star className="h-3 w-3 fill-current" />
            {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
          </span>
        </div>

        <div className="mt-3">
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

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-bold text-ocean-700 dark:border-white/5 dark:text-aqua-300">
          <span>{t('stores.visit')}</span>
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </div>
      </div>
    </Link>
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
  const [loading, setLoading] = useState(true);

  const cardsClass =
    stores.length === 1
      ? 'mx-auto grid max-w-sm grid-cols-1 gap-4'
      : stores.length === 2
        ? 'mx-auto grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2'
        : stores.length === 3
          ? 'mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';

  useEffect(() => {
    (async () => {
      let req = supabase.from('stores').select('*').order('is_featured', { ascending: false }).limit(60);
      if (q) req = req.ilike('name', `%${q}%`);
      const { data } = await req;
      setStores(data ?? []);
      setLoading(false);
    })();
  }, [q]);

  return (
    <div className="container-page py-5 sm:py-8">
      <div className="mb-4">
        <BackArrow showLabel />
      </div>

      <section className="relative overflow-hidden rounded-3xl border border-ocean-900/60 bg-ocean-950 px-5 py-7 text-white shadow-pub-lg sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-aqua-400/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-aqua-500/10 to-transparent" />

        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-aqua-300">{t('home.stores')}</p>
            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{t('stores.title')}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200/80">{t('stores.subtitle')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5 text-aqua-300" />
                {t('stores.verified')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
                <StoreIcon className="h-3.5 w-3.5 text-aqua-300" />
                {stores.length} {t('listings.results')}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 shadow-lg backdrop-blur">
            <label className="relative block">
              <span className="sr-only">{t('stores.searchPlaceholder')}</span>
              <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ltr:left-3.5 rtl:right-3.5" />
              <input
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder={t('stores.searchPlaceholder')}
                className="h-11 w-full rounded-xl border border-transparent bg-white px-10 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-aqua-300 focus:ring-4 focus:ring-aqua-300/20 dark:bg-white/95"
              />
            </label>
          </div>
        </div>
      </section>

      <div className="mt-6">
        {q && !loading && (
          <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {stores.length} {t('listings.results')} · “{q}”
          </p>
        )}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
              aria-hidden="true"
            >
              <div className="h-32 animate-pulse bg-slate-200/75 dark:bg-white/5" />
              <div className="space-y-3 p-4 pt-0">
                <div className="-mt-7 h-16 w-16 animate-pulse rounded-2xl border-4 border-white bg-slate-200 dark:border-[#0b1118] dark:bg-white/10" />
                <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-2.5 w-1/2 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-8 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : stores.length === 0 ? (
        <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
            <SearchX className="h-7 w-7" />
          </span>
          <h3 className="mt-4 text-lg font-extrabold text-slate-800 dark:text-slate-100">{t('listings.noResults')}</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{t('listings.noResultsHint')}</p>
          {q && (
            <button type="button" onClick={() => setQ('')} className="btn-secondary mt-5">
              {t('listings.clear')}
            </button>
          )}
        </div>
      ) : (
        <div className={cardsClass}>
          {stores.map((store) => (
            <StoreCard key={store.id} store={store} />
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
