import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ShieldCheck, Waves } from 'lucide-react';
import { useUi } from '@/lib/i18n';

type Props = {
  countListings: number;
  categoriesCount: number;
  loading: boolean;
};

/**
 * v2 marine hero: dark ocean gradient in both themes, title, real search
 * (navigates to /listings?q=) and only statistics that come from real
 * queries already made on this page. No invented numbers.
 */
export default function HeroSection({ countListings, categoriesCount, loading }: Props) {
  const { t } = useUi();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/listings?q=${encodeURIComponent(q)}` : '/listings');
  }

  return (
    <section className="hero-gradient relative overflow-hidden text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(63,191,186,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(224,169,60,0.12),transparent_50%)]"
      />
      <Waves
        aria-hidden="true"
        className="animate-float-slow pointer-events-none absolute -bottom-16 h-64 w-64 text-white/10 ltr:-left-20 rtl:-right-20"
      />

      <div className="container-page relative py-10 sm:py-16 lg:py-20">
        <div className="max-w-2xl">
          <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-aqua-200 backdrop-blur">
            <ShieldCheck className="h-3.5 w-3.5" /> {t('home.eyebrow')}
          </span>

          <h1 className="mt-4 text-[32px] font-black leading-[1.12] tracking-tight text-white sm:mt-5 sm:text-[48px] sm:leading-[1.08] lg:text-[58px]">
            <span className="block">{t('home.heroTitleTop')}</span>
            <span className="mt-1 block text-aqua-300">{t('home.heroTitleAccent')}</span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-8 text-slate-200/90 sm:text-[15px]">
            {t('home.heroSub')}
          </p>

          <form onSubmit={onSearch} role="search" className="mt-7 sm:mt-8">
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch">
              <label htmlFor="v2-home-search" className="sr-only">
                {t('home.searchPlaceholder')}
              </label>
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ltr:left-3.5 rtl:right-3.5"
                />
                <input
                  id="v2-home-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('home.searchPlaceholder')}
                  autoComplete="off"
                  className="h-11 w-full rounded-xl border border-white/20 bg-white/95 py-2.5 text-sm text-slate-800 shadow-pub outline-none transition placeholder:text-slate-400 focus:border-aqua-300 focus:ring-2 focus:ring-aqua-300/40 ltr:pl-10 ltr:pr-3.5 rtl:pl-3.5 rtl:pr-10 dark:bg-[#070c12] dark:text-slate-100 dark:placeholder-slate-500"
                />
              </div>
              <button type="submit" className="btn-primary min-h-[44px] shrink-0 !rounded-xl !px-6 !py-3">
                <Search className="h-4 w-4" />
                {t('v2.home.searchButton')}
              </button>
            </div>
            <p className="mt-2.5 text-xs leading-5 text-slate-300/80">{t('v2.home.searchHint')}</p>
          </form>

          <dl className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4 border-t border-white/15 pt-5 sm:mt-9 sm:pt-6">
            <div className="flex items-baseline gap-1.5">
              <dt className="sr-only">{t('home.statListings')}</dt>
              <dd className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {loading ? '—' : countListings.toLocaleString()}
              </dd>
              <dd className="text-[11px] font-medium text-slate-300/80">{t('home.statListings')}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="sr-only">{t('home.statCategories')}</dt>
              <dd className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {loading ? '—' : categoriesCount}
              </dd>
              <dd className="text-[11px] font-medium text-slate-300/80">{t('home.statCategories')}</dd>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium leading-5 text-slate-300/80">
              <ShieldCheck className="h-4 w-4 shrink-0 text-aqua-300" />
              <span className="max-w-[220px]">{t('home.trustedBadge')}</span>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
