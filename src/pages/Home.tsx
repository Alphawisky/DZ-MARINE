import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Ship, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import type { Category, Listing, Store } from '@/lib/types';
import ListingCard, { ListingCardSkeleton } from '@/components/ListingCard';
import { useFavorites } from '@/lib/useFavorites';
import { attachStores } from '@/lib/listingStores';
import { expirePromotions } from '@/lib/listingMaintenance';
import { usePageMeta } from '@/lib/seo';
import HeroSection from '@/components/home/HeroSection';
import GateCards from '@/components/home/GateCards';
import CategoryGrid from '@/components/home/CategoryGrid';
import StoreStrip from '@/components/home/StoreStrip';
import SectionHead from '@/components/home/SectionHead';

/**
 * Home v2 — presentation-only redesign.
 * All Supabase queries below are unchanged from the previous Home:
 * featured (approved + featured, unexpired), latest (approved), active
 * categories, top stores, exact approved-listings count and the
 * category_listing_counts RPC. Only the rendering changed.
 */
export default function Home() {
  const { t, lang } = useUi();
  usePageMeta({
    title: `${t('home.heroTitle')} — DZ Marine`,
    description: t('meta.home'),
    canonical: '/',
  });
  const { favIds, toggle } = useFavorites();
  const [searchParams, setSearchParams] = useSearchParams();
  const marketRef = useRef<HTMLDivElement | null>(null);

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
          .or(`featured_end.is.null,featured_end.gte.${now}`)
          .order('refreshed_at', { ascending: false })
          .limit(12),
        supabase
          .from('listings')
          .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)')
          .eq('status', 'approved')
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
        supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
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
  const featuredGridClass = filteredFeatured.length === 2
    ? 'mx-auto grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4'
    : 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4';

  return (
    <div className="overflow-x-clip">
      {/* ================= Hero ================= */}
      <HeroSection countListings={countListings} categoriesCount={categories.length} loading={loading} />

      {/* ================= Gateways ================= */}
      <GateCards categories={categories} categoryCounts={categoryCounts} />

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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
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
              <button type="button" onClick={() => selectCategory('')} className="btn-secondary mx-auto mt-4 min-h-[44px]">
                <X className="h-4 w-4" /> {t('home.clearCategory')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {filteredLatest.map((listing) => (
              <ListingCard key={listing.id} listing={listing} isFavorite={favIds.has(listing.id)} onToggleFavorite={toggle} />
            ))}
          </div>
        )}

        <div className="mt-7 text-center">
          <Link
            to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
            className="btn-secondary min-h-[44px] !rounded-full px-6"
          >
            {t('home.viewAll')}
            <Arrow className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ================= Category grid (9 real categories) ================= */}
      <CategoryGrid
        categories={categories}
        categoryCounts={categoryCounts}
        loading={loading}
        activeCategory={activeCategory}
        onSelect={selectCategory}
      />

      {/* ================= Trusted stores ================= */}
      <StoreStrip stores={stores} />
    </div>
  );
}
