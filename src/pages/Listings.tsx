import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Search,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import { WILAYAS, wilayaLabel, type Category, type Listing } from '@/lib/types';
import { useFavorites } from '@/lib/useFavorites';
import { attachStores } from '@/lib/listingStores';
import ListingCard, { ListingCardSkeleton } from '@/components/ListingCard';
import BackArrow from '@/components/BackArrow';
import { expirePromotions } from '@/lib/listingMaintenance';
import { usePageMeta } from '@/lib/seo';
import { categoryIcon, categoryTone } from '@/lib/categoryIcons';

const PAGE_SIZE = 20;

export default function Listings() {
  const { t, lang } = useUi();
  usePageMeta({
    title: `${t('listings.title')} — DZ Marine`,
    description: t('meta.listings'),
    canonical: '/listings',
  });
  const { favIds, toggle } = useFavorites();
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const requestId = useRef(0);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const q = searchParams.get('q') ?? '';
  const category = searchParams.get('category') ?? '';
  const wilaya = searchParams.get('wilaya') ?? '';
  const condition = searchParams.get('condition') ?? '';
  const minPrice = searchParams.get('min') ?? '';
  const maxPrice = searchParams.get('max') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';

  const query = useMemo(() => ({ q, category, wilaya, condition, minPrice, maxPrice, sort }), [q, category, wilaya, condition, minPrice, maxPrice, sort]);

  useEffect(() => {
    supabase.from('categories').select('*').eq('is_active', true).order('sort_order')
      .then(({ data }) => setCategories(data ?? []));
  }, []);

  useEffect(() => {
    if (!showFilters) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowFilters(false);
    };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onBreakpoint = () => {
      if (desktop.matches) setShowFilters(false);
    };
    document.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onBreakpoint);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onBreakpoint);
    };
  }, [showFilters]);

  const fetchListings = useCallback(async (p: number) => {
    const id = ++requestId.current;
    setLoading(true);
    await expirePromotions();
    const now = new Date().toISOString();
    let req = supabase
      .from('listings')
      .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)', { count: 'exact' })
      .eq('status', 'approved')
      .gte('expires_at', now);

    if (query.q) req = req.ilike('title', `%${query.q}%`);
    if (query.category) {
      const cat = categories.find((c) => c.slug === query.category);
      if (cat) req = req.eq('category_id', cat.id);
    }
    if (query.wilaya) req = req.eq('wilaya', query.wilaya);
    if (query.condition) req = req.eq('condition', query.condition);
    if (query.minPrice) req = req.gte('price', Number(query.minPrice));
    if (query.maxPrice) req = req.lte('price', Number(query.maxPrice));

    req = req.order('is_featured', { ascending: false });
    if (query.sort === 'priceAsc') req = req.order('price', { ascending: true, nullsFirst: false });
    else if (query.sort === 'priceDesc') req = req.order('price', { ascending: false });
    else if (query.sort === 'mostViewed') req = req.order('views', { ascending: false });
    else req = req.order('refreshed_at', { ascending: false });

    const from = (p - 1) * PAGE_SIZE;
    const { data, count } = await req.range(from, from + PAGE_SIZE - 1);
    // Ignore responses from outdated filters so the newest request always wins.
    if (id !== requestId.current) return;
    const rows = await attachStores((data ?? []) as Listing[]);
    if (id !== requestId.current) return;
    setListings(rows);
    setCount(count ?? 0);
    setLoading(false);
  }, [query, categories]);

  useEffect(() => {
    fetchListings(page);
  }, [fetchListings, page]);

  function updateParam(key: string, value: string, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage) setPage(1);
    setSearchParams(next);
  }

  function clearAll() {
    setPage(1);
    setSearchParams(new URLSearchParams());
  }

  function clearPrice() {
    const next = new URLSearchParams(searchParams);
    next.delete('min');
    next.delete('max');
    setPage(1);
    setSearchParams(next);
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const hasFilters = Boolean(q || category || wilaya || condition || minPrice || maxPrice);
  const activeFilterCount = [q, category, wilaya, condition, minPrice || maxPrice].filter(Boolean).length;

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (q) activeChips.push({ key: 'q', label: `“${q}”`, clear: () => updateParam('q', '') });
  if (category) {
    const selectedCategory = categories.find((item) => item.slug === category);
    activeChips.push({
      key: 'category',
      label: selectedCategory ? localizeName(selectedCategory, lang) : category,
      clear: () => updateParam('category', ''),
    });
  }
  if (wilaya) activeChips.push({ key: 'wilaya', label: wilaya, clear: () => updateParam('wilaya', '') });
  if (condition) {
    activeChips.push({
      key: 'condition',
      label: condition === 'new' ? t('listings.new') : t('listings.used'),
      clear: () => updateParam('condition', ''),
    });
  }
  if (minPrice || maxPrice) {
    activeChips.push({
      key: 'price',
      label: `${minPrice || '0'} – ${maxPrice || '∞'} ${t('common.dzd')}`,
      clear: clearPrice,
    });
  }

  const pageItems: (number | 'gap')[] = [];
  if (totalPages <= 7) {
    for (let index = 1; index <= totalPages; index += 1) pageItems.push(index);
  } else {
    const pages = new Set<number>([1, totalPages, page, page - 1, page + 1]);
    if (page <= 3) [2, 3, 4].forEach((value) => pages.add(value));
    if (page >= totalPages - 2) [totalPages - 1, totalPages - 2, totalPages - 3].forEach((value) => pages.add(value));
    const ordered = [...pages].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
    ordered.forEach((value, index) => {
      if (index > 0 && value - ordered[index - 1] > 1) pageItems.push('gap');
      pageItems.push(value);
    });
  }

  function goToPage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }

  function renderFilterHeader(showClose = false) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-800 dark:text-slate-100">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ocean-50 text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          {t('listings.filters')}
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-ocean-700 px-1.5 py-0.5 text-[9px] font-bold text-white dark:bg-aqua-500 dark:text-ocean-950">
              {activeFilterCount}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-1">
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="rounded-lg px-2 py-1 text-[10px] font-bold text-ocean-700 transition hover:bg-ocean-50 hover:text-ocean-900 dark:text-aqua-300 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200"
            >
              {t('listings.reset')}
            </button>
          )}
          {showClose && (
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="pub-icon-btn h-8 w-8"
              aria-label={t('common.close')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const filterBody = (
    <div className="space-y-5">
      <div>
        <p className="label !mb-2 flex items-center gap-1.5">
          <LayoutGrid className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" /> {t('listings.category')}
        </p>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => updateParam('category', '')}
            aria-pressed={!category}
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-start text-[11.5px] font-semibold transition ${
              !category
                ? 'border-ocean-300 bg-ocean-50 text-ocean-800 shadow-sm dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                : 'border-transparent text-slate-600 hover:bg-foam-100 dark:text-slate-300 dark:hover:bg-white/5'
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400">
              <LayoutGrid className="h-3.5 w-3.5" />
            </span>
            <span className="truncate">{t('home.allCategories')}</span>
          </button>
          {categories.map((item) => {
            const Icon = categoryIcon(item.slug);
            const tone = categoryTone(item.slug);
            const active = category === item.slug;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateParam('category', item.slug)}
                aria-pressed={active}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-start text-[11.5px] font-semibold transition ${
                  active
                    ? `${tone.soft} shadow-sm`
                    : 'border-transparent text-slate-600 hover:bg-foam-100 dark:text-slate-300 dark:hover:bg-white/5'
                }`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${tone.soft}`}>
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span className="truncate">{localizeName(item, lang)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <label className="block">
        <span className="label !mb-2 flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" /> {t('listings.wilaya')}
        </span>
        <span className="relative block">
          <select
            value={wilaya}
            onChange={(event) => updateParam('wilaya', event.target.value)}
            className="input appearance-none ltr:pr-8 rtl:pl-8"
          >
            <option value="">{t('listings.allWilayas')}</option>
            {WILAYAS.map((item) => (
              <option key={item} value={item}>{wilayaLabel(item, lang)}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 ltr:right-3 rtl:left-3" />
        </span>
      </label>

      <div>
        <p className="label !mb-2 flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" /> {t('listings.condition')}
        </p>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-foam-100 p-1 dark:bg-white/5">
          {[
            { value: '', label: t('listings.all') },
            { value: 'new', label: t('listings.new') },
            { value: 'used', label: t('listings.used') },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => updateParam('condition', option.value)}
              aria-pressed={condition === option.value}
              className={`rounded-lg px-1 py-1.5 text-[11px] font-bold transition ${
                condition === option.value
                  ? 'bg-white text-ocean-800 shadow-pub dark:bg-white/10 dark:text-white'
                  : 'text-slate-500 hover:text-ocean-700 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="label !mb-2">{t('listings.price')}</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="relative block">
            <span className="mb-1 block text-[10px] font-medium text-slate-400 dark:text-slate-500">{t('listings.minPrice')}</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              className="input h-10 !rounded-xl text-xs ltr:pr-9 rtl:pl-9"
              defaultValue={minPrice}
              key={`min-${minPrice}`}
              onBlur={(event) => updateParam('min', event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
              placeholder="0"
            />
            <span className="pointer-events-none absolute bottom-2.5 text-[9px] font-semibold text-slate-400 ltr:right-2.5 rtl:left-2.5">
              {t('common.dzd')}
            </span>
          </label>
          <label className="relative block">
            <span className="mb-1 block text-[10px] font-medium text-slate-400 dark:text-slate-500">{t('listings.maxPrice')}</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              className="input h-10 !rounded-xl text-xs ltr:pr-9 rtl:pl-9"
              defaultValue={maxPrice}
              key={`max-${maxPrice}`}
              onBlur={(event) => updateParam('max', event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
              placeholder="∞"
            />
            <span className="pointer-events-none absolute bottom-2.5 text-[9px] font-semibold text-slate-400 ltr:right-2.5 rtl:left-2.5">
              {t('common.dzd')}
            </span>
          </label>
        </div>
      </div>

      <button
        type="button"
        onClick={clearAll}
        disabled={!hasFilters && sort === 'newest'}
        className="btn-secondary w-full !py-2 text-xs disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" /> {t('listings.clear')}
      </button>
    </div>
  );

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          <Link to="/" className="transition hover:text-ocean-700 dark:hover:text-aqua-300">{t('nav.home')}</Link>
          <ChevronRight className="h-3 w-3 shrink-0 rtl:rotate-180" />
          <span className="truncate font-semibold text-slate-600 dark:text-slate-300">{t('listings.title')}</span>
        </nav>
        <BackArrow />
      </div>

      <div className="relative mt-4 overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-gradient-to-br from-white via-foam-50 to-ocean-50/70 p-5 shadow-pub dark:border-white/10 dark:from-[#0a1119] dark:via-[#081019] dark:to-[#08201f] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 h-56 w-56 rounded-full border border-ocean-200/60 ltr:-right-10 rtl:-left-10 dark:border-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 h-56 w-56 rounded-full bg-aqua-200/20 blur-2xl ltr:left-1/3 rtl:right-1/3 dark:bg-aqua-500/5"
        />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="pub-eyebrow flex items-center gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5" /> {t('nav.listings')}
            </p>
            <h1 className="mt-1.5 text-[28px] font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[34px]">
              {t('listings.title')}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-6 text-slate-500 dark:text-slate-400 sm:text-sm">
              {t('listings.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="pub-chip">
              <ShieldCheck className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-400" /> {t('shell.verifiedListings')}
            </span>
            <span className="pub-chip">
              <MapPin className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" /> {WILAYAS.length} {t('listings.wilaya')}
            </span>
          </div>
        </div>

        <form
          role="search"
          className="relative mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            const input = (event.currentTarget.elements.namedItem('q') as HTMLInputElement).value;
            updateParam('q', input.trim());
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ocean-400 ltr:left-3.5 rtl:right-3.5" />
            <input
              name="q"
              key={q}
              defaultValue={q}
              placeholder={t('home.searchPlaceholder')}
              aria-label={t('home.searchPlaceholder')}
              className="input h-12 !rounded-2xl shadow-pub ltr:pl-10 rtl:pr-10"
            />
          </div>
          <button type="submit" className="btn-primary h-12 !rounded-2xl px-6 sm:w-auto">
            <Search className="h-4 w-4 sm:hidden" />
            {t('shell.search')}
          </button>
        </form>
      </div>

      <div className="mt-5 flex gap-5 sm:mt-6">
        <aside className="hidden w-[268px] shrink-0 lg:block">
          <div className="sticky top-[128px] rounded-2xl border border-slate-200/90 bg-white p-4 shadow-pub dark:border-white/10 dark:bg-[#0b1118]">
            {renderFilterHeader()}
            <div className="mt-4">{filterBody}</div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">{t('nav.listings')}</h2>
              <span
                aria-live="polite"
                className="inline-flex shrink-0 items-center rounded-full bg-ocean-50 px-2 py-0.5 text-[10px] font-bold text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300"
              >
                {count} {t('listings.results')}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="relative block">
                <ArrowUpDown className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
                <select
                  value={sort}
                  onChange={(event) => updateParam('sort', event.target.value)}
                  aria-label={t('listings.sort')}
                  className="input h-10 w-auto max-w-[170px] appearance-none !rounded-xl py-0 text-xs font-semibold ltr:pl-8 ltr:pr-7 rtl:pr-8 rtl:pl-7"
                >
                  <option value="newest">{t('listings.newest')}</option>
                  <option value="priceAsc">{t('listings.priceAsc')}</option>
                  <option value="priceDesc">{t('listings.priceDesc')}</option>
                  <option value="mostViewed">{t('listings.mostViewed')}</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400 ltr:right-2.5 rtl:left-2.5" />
              </label>
              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className="btn-secondary relative h-10 !rounded-xl px-3 text-xs lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span className="hidden min-[380px]:inline">{t('listings.filters')}</span>
                {activeFilterCount > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-ocean-700 px-1 text-[9px] font-bold text-white dark:bg-aqua-500 dark:text-ocean-950">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                <Filter className="h-3 w-3" /> {t('listings.activeFilters')}
              </span>
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.clear}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-ocean-200 bg-ocean-50 px-2.5 py-1 text-[10px] font-semibold text-ocean-800 transition hover:border-ocean-300 hover:bg-ocean-100 dark:border-aqua-500/25 dark:bg-aqua-500/10 dark:text-aqua-200 dark:hover:bg-aqua-500/15"
                >
                  <span className="truncate">{chip.label}</span>
                  <X className="h-3 w-3 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div ref={resultsRef} className="mt-4 scroll-mt-32">
            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => <ListingCardSkeleton key={index} />)}
              </div>
            ) : listings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center shadow-pub dark:border-white/10 dark:bg-[#0b1118] sm:p-14">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-400 dark:bg-white/5 dark:text-aqua-400">
                  <SearchX className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">{t('listings.noResults')}</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">{t('listings.noResultsHint')}</p>
                {hasFilters && (
                  <button type="button" onClick={clearAll} className="btn-secondary mx-auto mt-4">
                    <RotateCcw className="h-4 w-4" /> {t('listings.clear')}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} isFavorite={favIds.has(listing.id)} onToggleFavorite={toggle} />
                ))}
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <nav aria-label={t('listings.page')} className="mt-7 flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => goToPage(page - 1)}
                disabled={page <= 1}
                aria-label={t('listings.previous')}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-pub transition hover:border-ocean-200 hover:text-ocean-800 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                <span className="hidden sm:inline">{t('listings.previous')}</span>
              </button>

              <div className="hidden items-center gap-1 sm:flex">
                {pageItems.map((item, index) => item === 'gap' ? (
                  <span key={`gap-${index}`} className="px-1 text-xs text-slate-400">…</span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => goToPage(item)}
                    aria-current={item === page ? 'page' : undefined}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold transition ${
                      item === page
                        ? 'bg-ocean-700 text-white shadow-pub dark:bg-aqua-500 dark:text-ocean-950'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-ocean-200 hover:text-ocean-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <span className="px-1.5 text-[11px] font-semibold text-slate-500 sm:hidden dark:text-slate-400">
                {t('listings.page')} {page} {t('listings.of')} {totalPages}
              </span>

              <button
                type="button"
                onClick={() => goToPage(page + 1)}
                disabled={page >= totalPages}
                aria-label={t('listings.next')}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-pub transition hover:border-ocean-200 hover:text-ocean-800 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <span className="hidden sm:inline">{t('listings.next')}</span>
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </nav>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-ocean-950/55 backdrop-blur-[2px]"
            onClick={() => setShowFilters(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('listings.filters')}
            className="pub-drawer-in absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[1.75rem] border border-slate-200 bg-white p-4 pb-5 shadow-2xl dark:border-white/10 dark:bg-[#0b1118]"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-slate-200 dark:bg-white/10" />
            {renderFilterHeader(true)}
            <div className="mt-4">{filterBody}</div>
            <button type="button" onClick={() => setShowFilters(false)} className="btn-primary mt-5 w-full">
              {t('listings.applyFilters')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
