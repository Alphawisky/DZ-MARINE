import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpDown, Heart } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { useAuth } from '@/lib/auth';
import type { Listing } from '@/lib/types';
import ListingCard, { ListingCardSkeleton } from '@/components/ListingCard';
import { attachStores } from '@/lib/listingStores';

type SortKey = 'recent' | 'priceAsc' | 'priceDesc';

function isSortKey(value: string): value is SortKey {
  return value === 'recent' || value === 'priceAsc' || value === 'priceDesc';
}

export default function Favorites() {
  const { t } = useUi();
  const { profile, loading: authLoading } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<SortKey>('recent');

  useEffect(() => {
    (async () => {
      if (!profile) {
        setLoading(false);
        return;
      }
      const { data: favs } = await supabase
        .from('favorites')
        .select('listing_id, listings!inner(*, listing_images(*), categories(*))')
        .eq('user_id', profile.id)
        .eq('listings.status', 'approved')
        .order('created_at', { ascending: false });
      const rows = ((favs ?? []).map((f) => f.listings) as unknown as (Listing | null)[])
        .filter((x): x is Listing => !!x);
      const withStores = await attachStores(rows);
      setListings(withStores);
      setFavIds(new Set(withStores.map((l) => l.id)));
      setLoading(false);
    })();
  }, [profile]);

  const sorted = useMemo(() => {
    const rows = [...listings];
    if (sort === 'priceAsc') rows.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    else if (sort === 'priceDesc') rows.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
    return rows;
  }, [listings, sort]);

  async function toggleFav(id: string) {
    if (!profile) return;
    if (favIds.has(id)) {
      await supabase.from('favorites').delete().eq('user_id', profile.id).eq('listing_id', id);
      setListings((ls) => ls.filter((l) => l.id !== id));
      const next = new Set(favIds);
      next.delete(id);
      setFavIds(next);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="container-page space-y-4 py-10">
        <div className="skeleton h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="container-page py-8">
        <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">{t('dashboard.favorites')}</h1>
        <div className="card mx-auto flex max-w-xl flex-col items-center gap-4 p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-400">
            <Heart className="h-7 w-7" />
          </span>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('v2.favorites.loginTitle')}</p>
          <Link to="/login" state={{ from: '/favorites' }} className="btn-primary min-h-[44px]">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page py-8">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <BackArrow />
        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">{t('dashboard.favorites')}</h1>
        {listings.length > 0 && (
          <span className="pub-chip">
            <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
            {listings.length} {t('listings.results')}
          </span>
        )}
      </div>
      <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">{t('v2.favorites.subtitle')}</p>

      {listings.length === 0 ? (
        <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-400 ring-1 ring-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20">
            <Heart className="h-8 w-8" />
          </span>
          <h2 className="text-base font-extrabold text-slate-800 dark:text-slate-100">{t('v2.favorites.emptyTitle')}</h2>
          <p className="max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">{t('v2.favorites.emptyHint')}</p>
          <Link to="/listings" className="btn-primary mt-2 min-h-[44px] !rounded-full px-5">
            {t('nav.listings')}
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-end gap-2">
            <label htmlFor="favorites-sort" className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
              <ArrowUpDown className="h-3.5 w-3.5" />
              {t('listings.sort')}
            </label>
            <select
              id="favorites-sort"
              value={sort}
              onChange={(e) => setSort(isSortKey(e.target.value) ? e.target.value : 'recent')}
              className="input min-h-[44px] w-auto !py-2 text-xs font-semibold"
            >
              <option value="recent">{t('listings.newest')}</option>
              <option value="priceAsc">{t('listings.priceAsc')}</option>
              <option value="priceDesc">{t('listings.priceDesc')}</option>
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {sorted.map((l) => (
              <ListingCard key={l.id} listing={l} isFavorite onToggleFavorite={toggleFav} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
