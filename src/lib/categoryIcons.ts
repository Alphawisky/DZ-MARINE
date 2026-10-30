import {
  Anchor,
  CalendarDays,
  Cog,
  Fish,
  Hammer,
  RadioTower,
  Sailboat,
  Waves,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/**
 * Real, recognisable line icons for every seeded category. The mapping is
 * keyed by the category slug so newly added rows still get a sensible fallback.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  boats: Sailboat,
  engines: Cog,
  equipment: Anchor,
  'spare-parts': Wrench,
  'fishing-gear': Fish,
  diving: Waves,
  electronics: RadioTower,
  services: Hammer,
  rentals: CalendarDays,
};

export type CategoryTone = {
  gradient: string;
  soft: string;
};

/** Static Tailwind classes keep the production purge predictable. */
export const CATEGORY_TONES: Record<string, CategoryTone> = {
  boats: {
    gradient: 'from-sky-500 to-blue-700',
    soft: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  },
  engines: {
    gradient: 'from-amber-500 to-orange-700',
    soft: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  },
  equipment: {
    gradient: 'from-teal-500 to-emerald-700',
    soft: 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300',
  },
  'spare-parts': {
    gradient: 'from-slate-500 to-slate-800',
    soft: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300',
  },
  'fishing-gear': {
    gradient: 'from-cyan-500 to-teal-700',
    soft: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300',
  },
  diving: {
    gradient: 'from-blue-500 to-indigo-700',
    soft: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  },
  electronics: {
    gradient: 'from-violet-500 to-purple-700',
    soft: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300',
  },
  services: {
    gradient: 'from-rose-500 to-red-700',
    soft: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
  },
  rentals: {
    gradient: 'from-brass-400 to-amber-700',
    soft: 'border-brass-200 bg-brass-50 text-brass-800 dark:border-brass-500/30 dark:bg-brass-500/10 dark:text-brass-300',
  },
};

const FALLBACK_ICON = Anchor;
const FALLBACK_TONE: CategoryTone = {
  gradient: 'from-navy-500 to-navy-800',
  soft: 'border-navy-200 bg-navy-50 text-navy-700 dark:border-navy-500/30 dark:bg-navy-500/10 dark:text-navy-300',
};

export function categoryIcon(slug?: string | null) {
  return (slug && CATEGORY_ICONS[slug]) || FALLBACK_ICON;
}

export function categoryTone(slug?: string | null) {
  return (slug && CATEGORY_TONES[slug]) || FALLBACK_TONE;
}
