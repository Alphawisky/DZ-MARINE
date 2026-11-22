import { Link } from 'react-router-dom';
import { Check, ChevronRight, LayoutGrid, X } from 'lucide-react';
import { useUi, localizeName } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { categoryIcon, categoryTone } from '@/lib/categoryIcons';

type Props = {
  categories: Category[];
  categoryCounts: Record<string, number>;
  loading: boolean;
  activeCategory: string;
  onSelect: (slug: string) => void;
};

/**
 * The nine real categories from the categories table, in sort_order.
 * Selecting one filters the featured/latest grids below (Home state) and
 * the "view all" link opens /listings with the real category filter.
 */
export default function CategoryGrid({ categories, categoryCounts, loading, activeCategory, onSelect }: Props) {
  const { t, lang } = useUi();

  return (
    <section aria-label={t('home.browseByCategory')} className="container-page py-9 sm:py-12">
      <div className="card p-2 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1.5 pb-2 pt-1">
          <p className="pub-eyebrow flex min-h-[32px] items-center gap-1.5">
            <LayoutGrid className="h-3.5 w-3.5" /> {t('home.browseByCategory')}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {activeCategory && (
              <button
                type="button"
                onClick={() => onSelect('')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 transition hover:border-ocean-200 hover:text-ocean-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20"
              >
                <X className="h-3 w-3" /> {t('home.clearCategory')}
              </button>
            )}
            <Link
              to={activeCategory ? `/listings?category=${activeCategory}` : '/listings'}
              className="inline-flex min-h-[32px] items-center gap-1 px-1 text-[10.5px] font-bold text-ocean-700 transition hover:text-ocean-900 dark:text-aqua-300 dark:hover:text-aqua-200"
            >
              {t('home.viewAll')}
              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 pb-1 sm:grid-cols-5 lg:grid-cols-9">
          {loading && categories.length === 0
            ? Array.from({ length: 9 }).map((_, index) => (
                <div key={index} className="h-[82px] skeleton" />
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
                    onClick={() => onSelect(isActive ? '' : category.slug)}
                    aria-pressed={isActive}
                    className={`group relative flex min-h-[82px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition duration-200 ${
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
    </section>
  );
}
