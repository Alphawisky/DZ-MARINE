import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronRight, Eye, MapPin, Star, Store as StoreIcon } from 'lucide-react';
import { useUi } from '@/lib/i18n';
import type { Store } from '@/lib/types';
import { wilayaLabel } from '@/lib/types';
import SectionHead from './SectionHead';

type Props = {
  stores: Store[];
};

/** Trusted-stores strip: only stores returned by the real stores query. */
export default function StoreStrip({ stores }: Props) {
  const { t, lang } = useUi();
  if (stores.length === 0) return null;

  const gridClass =
    stores.length === 1
      ? 'mx-auto max-w-md'
      : stores.length === 2
        ? 'mx-auto grid max-w-3xl gap-3 sm:grid-cols-2 sm:gap-4'
        : stores.length === 3
          ? 'mx-auto grid max-w-5xl gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3'
          : 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4';

  return (
    <section className="border-t border-slate-200/60 bg-white/70 py-9 dark:border-white/5 dark:bg-white/[0.02] sm:py-12">
      <div className="container-page">
        <SectionHead eyebrow={t('home.storesHint')} title={t('home.stores')} to="/stores" />
        <div className={gridClass}>
          {stores.map((store, index) => (
            <Link
              key={store.id}
              to={`/stores/${store.slug}`}
              className="group flex h-full animate-slide-up flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-pub transition duration-300 hover:-translate-y-1 hover:border-ocean-200 hover:shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] dark:hover:border-aqua-500/30"
              style={{ animationDelay: `${index * 55}ms` }}
            >
              <div className="flex items-start gap-3">
                {store.logo_url ? (
                  <img
                    src={store.logo_url}
                    alt={store.name}
                    loading="lazy"
                    className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/10"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ocean-600 to-ocean-950 text-white shadow-sm">
                    <StoreIcon className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <span className="truncate">{store.name}</span>
                    {store.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-500">
                    <Star className="h-3 w-3 fill-current" />
                    {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                    <MapPin className="h-3 w-3" /> {wilayaLabel(store.wilaya, lang)}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-ocean-600 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 dark:text-slate-600" />
              </div>
              {store.description && (
                <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{store.description}</p>
              )}
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10.5px] dark:border-white/5">
                <span className="flex items-center gap-1 font-medium text-slate-400 dark:text-slate-500">
                  <Eye className="h-3.5 w-3.5" /> {store.followers_count} {t('stores.followers')}
                </span>
                <span className="font-semibold text-ocean-700 dark:text-aqua-300">{t('nav.stores')}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
