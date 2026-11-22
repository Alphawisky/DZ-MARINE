import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, Fish, Sailboat, Wrench, type LucideIcon } from 'lucide-react';
import { useUi, localizeName } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { categoryTone } from '@/lib/categoryIcons';

type Gate = {
  slug: string;
  secondarySlug: string | null;
  icon: LucideIcon;
  titleKey: string;
  descKey: string;
};

/**
 * The four market gateways. Listings only accepts a single `category`
 * filter, so each gateway links to its primary category and, where a
 * gateway spans two real categories, offers the second one as a separate
 * real link below — never a fabricated filter value.
 */
const GATES: Gate[] = [
  {
    slug: 'boats',
    secondarySlug: null,
    icon: Sailboat,
    titleKey: 'v2.home.gateBuyTitle',
    descKey: 'v2.home.gateBuyDesc',
  },
  {
    slug: 'rentals',
    secondarySlug: null,
    icon: CalendarDays,
    titleKey: 'v2.home.gateRentTitle',
    descKey: 'v2.home.gateRentDesc',
  },
  {
    slug: 'spare-parts',
    secondarySlug: 'services',
    icon: Wrench,
    titleKey: 'v2.home.gatePartsTitle',
    descKey: 'v2.home.gatePartsDesc',
  },
  {
    slug: 'fishing-gear',
    secondarySlug: 'diving',
    icon: Fish,
    titleKey: 'v2.home.gateDiveTitle',
    descKey: 'v2.home.gateDiveDesc',
  },
];

type Props = {
  categories: Category[];
  categoryCounts: Record<string, number>;
};

export default function GateCards({ categories, categoryCounts }: Props) {
  const { t, lang } = useUi();
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  function categoryBySlug(slug: string): Category | undefined {
    return categories.find((category) => category.slug === slug);
  }

  function countFor(slug: string): number | null {
    const category = categoryBySlug(slug);
    if (!category) return null;
    return categoryCounts[category.id] ?? 0;
  }

  return (
    <section aria-label={t('v2.home.gatesTitle')} className="container-page -mt-5 sm:-mt-7">
      <div className="relative z-20 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {GATES.map((gate) => {
          const tone = categoryTone(gate.slug);
          const count = countFor(gate.slug);
          const secondary = gate.secondarySlug ? categoryBySlug(gate.secondarySlug) : undefined;
          const Icon = gate.icon;
          return (
            <article
              key={gate.slug}
              className="card card-hover flex min-h-[44px] flex-col overflow-hidden"
            >
              <Link
                to={`/listings?category=${gate.slug}`}
                className="group flex flex-1 flex-col p-4 sm:p-5"
                aria-label={`${t(gate.titleKey)} — ${t('v2.home.gateExplore')}`}
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${tone.gradient} text-white shadow-sm`}
                >
                  <Icon className="h-6 w-6" strokeWidth={1.8} />
                </span>
                <h2 className="mt-3.5 text-[17px] font-black leading-snug text-slate-900 dark:text-white">
                  {t(gate.titleKey)}
                </h2>
                <p className="mt-1.5 flex-1 text-[13px] leading-6 text-slate-500 dark:text-slate-400">
                  {t(gate.descKey)}
                </p>
                <span className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-bold text-ocean-700 dark:text-aqua-300">
                  {t('v2.home.gateExplore')}
                  {count !== null && (
                    <span className="rounded-full bg-foam-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                      {count} {t('home.listingsCount')}
                    </span>
                  )}
                  <Arrow className="h-4 w-4 transition group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                </span>
              </Link>
              {secondary && (
                <div className="border-t border-slate-100 px-4 py-2.5 dark:border-white/5 sm:px-5">
                  <Link
                    to={`/listings?category=${secondary.slug}`}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-ocean-700 dark:text-slate-400 dark:hover:text-aqua-300"
                  >
                    {t('v2.home.gateAlso')} {localizeName(secondary, lang)}
                    <Arrow className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
