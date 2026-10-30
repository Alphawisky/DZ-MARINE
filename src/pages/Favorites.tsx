import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { useAuth } from '@/lib/auth';
import type { Listing } from '@/lib/types';
import ListingCard from '@/components/ListingCard';
import { attachStores } from '@/lib/listingStores';

export default function Favorites() {
  const { t } = useUi();
  const { profile, loading: authLoading } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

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
        .gte('listings.expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      const rows = ((favs ?? []).map((f) => f.listings) as unknown as (Listing | null)[])
        .filter((x): x is Listing => !!x);
      const withStores = await attachStores(rows);
      setListings(withStores);
      setFavIds(new Set(withStores.map((l) => l.id)));
      setLoading(false);
    })();
  }, [profile]);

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
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton h-64 w-full" />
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
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500 dark:bg-red-500/10">
            <Heart className="h-7 w-7" />
          </span>
          <p className="text-slate-500 dark:text-slate-400">{t('auth.login')}</p>
          <Link to="/login" state={{ from: '/favorites' }} className="btn-primary">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow />
        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">{t('dashboard.favorites')}</h1>
      </div>
      {listings.length === 0 ? (
        <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-400 ring-1 ring-rose-100 dark:bg-rose-500/10 dark:ring-rose-500/20">
            <Heart className="h-7 w-7" />
          </span>
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">{t('listings.noResults')}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('home.heroSub')}</p>
          <Link to="/listings" className="btn-primary mt-1 !rounded-full px-5">
            {t('nav.listings')}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} isFavorite onToggleFavorite={toggleFav} />
          ))}
        </div>
      )}
    </div>
  );
}
