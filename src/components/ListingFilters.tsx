import {
  ChevronDown,
  Filter,
  LayoutGrid,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useUi, localizeName } from '@/lib/i18n';
import { WILAYAS, wilayaLabel, type Category } from '@/lib/types';
import { categoryIcon, categoryTone } from '@/lib/categoryIcons';

export type ListingFilterValues = {
  category: string;
  wilaya: string;
  condition: string;
  minPrice: string;
  maxPrice: string;
  featured: boolean;
};

type Props = {
  categories: Category[];
  values: ListingFilterValues;
  activeCount: number;
  hasFilters: boolean;
  onChange: (patch: Partial<ListingFilterValues>) => void;
  onClear: () => void;
  showClose?: boolean;
  onClose?: () => void;
};

/**
 * Marketplace filters, shared by the desktop sidebar and the mobile
 * bottom sheet on /listings. State lives in the URL (Listings page);
 * this component only renders controls and reports patches.
 */
export default function ListingFilters({
  categories,
  values,
  activeCount,
  hasFilters,
  onChange,
  onClear,
  showClose = false,
  onClose,
}: Props) {
  const { t, lang } = useUi();
  const { category, wilaya, condition, minPrice, maxPrice, featured } = values;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-800 dark:text-slate-100">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ocean-50 text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          {t('listings.filters')}
          {activeCount > 0 && (
            <span className="rounded-full bg-ocean-700 px-1.5 py-0.5 text-[9px] font-bold text-white dark:bg-aqua-500 dark:text-ocean-950">
              {activeCount}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-1">
          {hasFilters && (
            <button
              type="button"
              onClick={onClear}
              className="rounded-lg px-2 py-1 text-[10px] font-bold text-ocean-700 transition hover:bg-ocean-50 hover:text-ocean-900 dark:text-aqua-300 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200"
            >
              {t('listings.reset')}
            </button>
          )}
          {showClose && (
            <button
              type="button"
              onClick={onClose}
              className="pub-icon-btn h-8 w-8"
              aria-label={t('common.close')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-5">
        <div>
          <p className="label !mb-2 flex items-center gap-1.5">
            <LayoutGrid className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" /> {t('listings.category')}
          </p>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onChange({ category: '' })}
              aria-pressed={!category}
              className={`flex min-h-11 items-center gap-2 rounded-xl border px-2.5 py-2 text-start text-[11.5px] font-semibold transition ${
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
                  onClick={() => onChange({ category: item.slug })}
                  aria-pressed={active}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-2.5 py-2 text-start text-[11.5px] font-semibold transition ${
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
              onChange={(event) => onChange({ wilaya: event.target.value })}
              className="input h-11 appearance-none ltr:pr-8 rtl:pl-8"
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
                onClick={() => onChange({ condition: option.value })}
                aria-pressed={condition === option.value}
                className={`min-h-11 rounded-lg px-1 py-1.5 text-[11px] font-bold transition ${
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
                className="input h-11 !rounded-xl text-xs ltr:pr-9 rtl:pl-9"
                defaultValue={minPrice}
                key={`min-${minPrice}`}
                onBlur={(event) => onChange({ minPrice: event.target.value })}
                onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                placeholder="0"
              />
              <span className="pointer-events-none absolute bottom-3 text-[9px] font-semibold text-slate-400 ltr:right-2.5 rtl:left-2.5">
                {t('common.dzd')}
              </span>
            </label>
            <label className="relative block">
              <span className="mb-1 block text-[10px] font-medium text-slate-400 dark:text-slate-500">{t('listings.maxPrice')}</span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                className="input h-11 !rounded-xl text-xs ltr:pr-9 rtl:pl-9"
                defaultValue={maxPrice}
                key={`max-${maxPrice}`}
                onBlur={(event) => onChange({ maxPrice: event.target.value })}
                onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                placeholder="∞"
              />
              <span className="pointer-events-none absolute bottom-3 text-[9px] font-semibold text-slate-400 ltr:right-2.5 rtl:left-2.5">
                {t('common.dzd')}
              </span>
            </label>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChange({ featured: !featured })}
          aria-pressed={featured}
          className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-start text-xs font-bold transition ${
            featured
              ? 'border-sand-400/50 bg-sand-400/15 text-sand-800 dark:border-sand-400/30 dark:bg-sand-400/10 dark:text-sand-200'
              : 'border-slate-200 bg-white text-slate-600 hover:border-sand-400/50 hover:text-sand-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-sand-400/30 dark:hover:text-sand-200'
          }`}
        >
          <Star className={`h-4 w-4 shrink-0 ${featured ? 'fill-current text-sand-500 dark:text-sand-300' : 'text-slate-400 dark:text-slate-500'}`} />
          <span className="flex-1">{t('v2.listings.featuredOnly')}</span>
          <span
            aria-hidden="true"
            className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
              featured ? 'justify-end bg-sand-400 dark:bg-sand-500' : 'justify-start bg-slate-200 dark:bg-white/15'
            }`}
          >
            <span className="h-4 w-4 rounded-full bg-white shadow" />
          </span>
        </button>

        <button
          type="button"
          onClick={onClear}
          disabled={!hasFilters}
          className="btn-secondary min-h-11 w-full !py-2 text-xs disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> {t('listings.clear')}
        </button>
      </div>
    </div>
  );
}
