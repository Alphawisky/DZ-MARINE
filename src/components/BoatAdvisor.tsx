import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import { wilayaLabel, type Category, type Listing } from '@/lib/types';
import { attachStores } from '@/lib/listingStores';
import { categoryIcon } from '@/lib/categoryIcons';

/** Coastal wilayas only — the advisor is about where the boat will sail. */
const COASTAL_WILAYAS = [
  'Alger', 'Annaba', 'Oran', 'Béjaïa', 'Jijel', 'Skikda', 'Mostaganem',
  'Tlemcen', 'Aïn Témouchent', 'Tipaza', 'Boumerdès', 'Tizi Ouzou',
  'Chlef', 'El Tarf',
];

type BudgetKey = 'any' | 'under500k' | 'mid' | 'high' | 'over5m';

const BUDGETS: { key: BudgetKey; min: string; max: string; labelKey: string }[] = [
  { key: 'any', min: '', max: '', labelKey: 'v2.advisor.anyBudget' },
  { key: 'under500k', min: '', max: '500000', labelKey: 'v2.advisor.budgetUnder500k' },
  { key: 'mid', min: '500000', max: '2000000', labelKey: 'v2.advisor.budget500k2m' },
  { key: 'high', min: '2000000', max: '5000000', labelKey: 'v2.advisor.budget2m5m' },
  { key: 'over5m', min: '5000000', max: '', labelKey: 'v2.advisor.budgetOver5m' },
];

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * 3-step boat advisor: usage (category) → budget (price range) →
 * coastal region (wilaya), then up to 3 matching approved listings
 * from a real Supabase query, with a link to /listings carrying the
 * same filters. No year/specs step (phase 4).
 */
export default function BoatAdvisor({ open, onClose }: Props) {
  const { t, lang } = useUi();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState('');
  const [budget, setBudget] = useState<BudgetKey>('any');
  const [wilaya, setWilaya] = useState('');
  const [results, setResults] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase.from('categories').select('*').eq('is_active', true).order('sort_order')
      .then(({ data }) => setCategories(data ?? []));
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const selectedBudget = BUDGETS.find((b) => b.key === budget) ?? BUDGETS[0];

  function reset() {
    setStep(0);
    setCategory('');
    setBudget('any');
    setWilaya('');
    setResults([]);
    setSearched(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function search() {
    setLoading(true);
    setSearched(true);
    let req = supabase
      .from('listings')
      .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)')
      .eq('status', 'approved');
    if (category) {
      const cat = categories.find((c) => c.slug === category);
      if (cat) req = req.eq('category_id', cat.id);
    }
    if (selectedBudget.min) req = req.gte('price', Number(selectedBudget.min));
    if (selectedBudget.max) req = req.lte('price', Number(selectedBudget.max));
    if (wilaya) req = req.eq('wilaya', wilaya);
    req = req.order('is_featured', { ascending: false }).order('refreshed_at', { ascending: false });
    const { data } = await req.limit(3);
    setResults(await attachStores((data ?? []) as Listing[]));
    setLoading(false);
    setStep(3);
  }

  function goToMarket() {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (selectedBudget.min) params.set('min', selectedBudget.min);
    if (selectedBudget.max) params.set('max', selectedBudget.max);
    if (wilaya) params.set('wilaya', wilaya);
    handleClose();
    navigate(params.size > 0 ? `/listings?${params.toString()}` : '/listings');
  }

  const stepTitles = [
    t('v2.advisor.stepUsage'),
    t('v2.advisor.stepBudget'),
    t('v2.advisor.stepRegion'),
    t('v2.advisor.resultsTitle'),
  ];

  return (
    <div className="fixed inset-0 z-[80]">
      <div
        className="absolute inset-0 animate-fade-in bg-ocean-950/55 backdrop-blur-[2px]"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('v2.advisor.title')}
        className="pub-drawer-in absolute inset-x-0 bottom-0 flex max-h-[92vh] flex-col overflow-y-auto rounded-t-[1.75rem] border border-slate-200 bg-white p-4 pb-5 shadow-2xl sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(92vw,620px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem] sm:p-6 dark:border-white/10 dark:bg-[#0b1118]"
      >
        <div className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-slate-200 sm:hidden dark:bg-white/10" />
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-base font-extrabold text-slate-800 dark:text-slate-100">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="truncate">{t('v2.advisor.title')}</span>
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="pub-icon-btn h-11 w-11 shrink-0"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('v2.advisor.subtitle')}</p>

        {/* Stepper */}
        <div className="mt-4 flex items-center gap-2" aria-label={`${t('v2.advisor.step')} ${Math.min(step + 1, 3)} / 3`}>
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-1 items-center gap-2 last:flex-none">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition ${
                  step > index || (step === 3 && index === 2)
                    ? 'bg-ocean-700 text-white dark:bg-aqua-500 dark:text-ocean-950'
                    : step === index
                      ? 'bg-ocean-100 text-ocean-800 ring-2 ring-ocean-300 dark:bg-aqua-500/15 dark:text-aqua-200 dark:ring-aqua-500/40'
                      : 'bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-slate-500'
                }`}
              >
                {step > index || step === 3 ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              {index < 2 && (
                <span className={`h-0.5 flex-1 rounded-full ${step > index ? 'bg-ocean-700 dark:bg-aqua-500' : 'bg-slate-100 dark:bg-white/10'}`} />
              )}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs font-bold text-ocean-700 dark:text-aqua-300">{stepTitles[step]}</p>

        <div className="mt-4">
          {step === 0 && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('v2.advisor.stepUsage')}>
              <button
                type="button"
                onClick={() => setCategory('')}
                aria-checked={!category}
                role="radio"
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2.5 text-start text-xs font-bold transition ${
                  !category
                    ? 'border-ocean-300 bg-ocean-50 text-ocean-800 dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span className="truncate">{t('v2.advisor.anyCategory')}</span>
              </button>
              {categories.map((item) => {
                const Icon = categoryIcon(item.slug);
                const active = category === item.slug;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.slug)}
                    aria-checked={active}
                    role="radio"
                    className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2.5 text-start text-xs font-bold transition ${
                      active
                        ? 'border-ocean-300 bg-ocean-50 text-ocean-800 dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                    <span className="truncate">{localizeName(item, lang)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('v2.advisor.stepBudget')}>
              {BUDGETS.map((option) => {
                const active = budget === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setBudget(option.key)}
                    aria-checked={active}
                    role="radio"
                    className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-start text-xs font-bold transition ${
                      active
                        ? 'border-ocean-300 bg-ocean-50 text-ocean-800 dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <Wallet className="h-4 w-4 shrink-0" />
                    <span className="flex-1">{t(option.labelKey)}</span>
                    {active && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('v2.advisor.stepRegion')}>
              <button
                type="button"
                onClick={() => setWilaya('')}
                aria-checked={!wilaya}
                role="radio"
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  !wilaya
                    ? 'border-ocean-300 bg-ocean-50 text-ocean-800 dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                {t('v2.advisor.anyRegion')}
              </button>
              {COASTAL_WILAYAS.map((item) => {
                const active = wilaya === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setWilaya(item)}
                    aria-checked={active}
                    role="radio"
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                      active
                        ? 'border-ocean-300 bg-ocean-50 text-ocean-800 dark:border-aqua-500/30 dark:bg-aqua-500/10 dark:text-aqua-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{wilayaLabel(item, lang)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 3 && (
            <div>
              {loading ? (
                <div className="space-y-2" aria-live="polite">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="skeleton h-16 !rounded-xl" />
                  ))}
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/90 bg-foam-50 p-6 text-center dark:border-white/10 dark:bg-white/5">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{t('v2.advisor.noResults')}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('listings.noResultsHint')}</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {results.map((listing) => (
                    <li key={listing.id}>
                      <Link
                        to={`/listings/${listing.id}`}
                        onClick={handleClose}
                        className="card card-hover flex items-center gap-3 !rounded-2xl p-2.5"
                      >
                        {listing.listing_images?.[0]?.url ? (
                          <img src={listing.listing_images[0].url} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ocean-50 to-aqua-50 dark:from-[#0a1620] dark:to-[#07201f]">
                            <Compass className="h-5 w-5 text-ocean-300 dark:text-aqua-500/50" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 block text-[13px] font-bold text-slate-800 dark:text-slate-100">{listing.title}</span>
                          <span className="mt-0.5 block text-xs font-extrabold text-ocean-800 dark:text-aqua-200">
                            {listing.price != null ? Number(listing.price).toLocaleString() : t('create.free')} {listing.price != null ? t('common.dzd') : ''}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{wilayaLabel(listing.wilaya, lang)}</span>
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 rtl:-scale-x-100 dark:text-slate-600" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {searched && !loading && (
                <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                  {t('v2.advisor.resultsTitle')} — {results.length} / 3
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          {step < 3 ? (
            <>
              {step > 0 && (
                <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary min-h-11 flex-1">
                  <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" /> {t('common.back')}
                </button>
              )}
              {step < 2 ? (
                <button type="button" onClick={() => setStep(step + 1)} className="btn-primary min-h-11 flex-1">
                  {t('listings.next')}
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </button>
              ) : (
                <button type="button" onClick={search} disabled={loading} className="btn-primary min-h-11 flex-1">
                  <Search className="h-4 w-4" /> {t('v2.advisor.showResults')}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={reset} className="btn-secondary min-h-11 flex-1">
                <RotateCcw className="h-4 w-4" /> {t('v2.advisor.restart')}
              </button>
              <button type="button" onClick={goToMarket} className="btn-primary min-h-11 flex-[2]">
                <Search className="h-4 w-4" /> {t('v2.advisor.viewAll')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
