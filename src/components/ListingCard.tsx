import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Camera, Eye, Heart, MapPin, Scale, Ship, Star, Store as StoreIcon } from 'lucide-react';
import { wilayaLabel, type Listing } from '@/lib/types';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { useCompare } from '@/lib/useCompare';

type Props = {
  listing: Listing;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
  variant?: 'default' | 'spotlight';
};

export function ListingCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
    >
      <div className="skeleton aspect-[4/3] !rounded-none" />
      <div className="space-y-2 p-3">
        <div className="skeleton h-2 w-1/3 !rounded-full" />
        <div className="skeleton h-3 w-5/6 !rounded-full" />
        <div className="skeleton h-3 w-2/3 !rounded-full" />
        <div className="skeleton h-4 w-1/2 !rounded-full" />
        <div className="skeleton mt-2 h-2.5 w-3/4 !rounded-full" />
      </div>
    </div>
  );
}

export default function ListingCard({ listing, isFavorite, onToggleFavorite, variant = 'default' }: Props) {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { isCompared, toggle: toggleCompare, isFull } = useCompare();
  const spotlight = variant === 'spotlight';
  const image = listing.listing_images?.[0]?.url;
  const imageCount = listing.listing_images?.length ?? 0;
  const featuredActive = listing.is_featured
    && (!listing.featured_end || new Date(listing.featured_end) > new Date());
  const compared = isCompared(listing.id);
  const compareDisabled = !compared && isFull;
  const catName = listing.categories
    ? lang === 'ar' ? listing.categories.name_ar : lang === 'fr' ? listing.categories.name_fr : listing.categories.name_en
    : '';

  function handleFavorite() {
    if (!profile) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    onToggleFavorite?.(listing.id);
  }

  return (
    <article className={`group relative h-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-pub transition duration-300 hover:-translate-y-1 hover:border-ocean-200 hover:shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] dark:hover:border-aqua-500/30 ${spotlight ? 'sm:grid sm:grid-cols-[1.05fr_0.95fr]' : 'flex flex-col'}`}>
      <Link
        to={`/listings/${listing.id}`}
        className="absolute inset-0 z-10"
        aria-label={listing.title}
      />

      <div className={`relative overflow-hidden bg-gradient-to-br from-foam-100 to-ocean-50 dark:from-[#0a1119] dark:to-[#071019] ${spotlight ? 'aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[320px]' : 'aspect-[4/3]'}`}>
        {image ? (
          <img
            src={image}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-ocean-50 via-foam-100 to-aqua-50 dark:from-[#0a1620] dark:via-[#081119] dark:to-[#07201f]">
            <Ship className="h-9 w-9 text-ocean-300 dark:text-aqua-500/50" strokeWidth={1.4} />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ocean-950/45 via-transparent to-transparent opacity-80" />

        {featuredActive && (
          <span className="absolute top-2 z-10 inline-flex items-center gap-1 rounded-full bg-sand-300/95 px-2 py-0.5 text-[10px] font-bold text-sand-950 shadow-sm ring-1 ring-white/60 backdrop-blur ltr:left-2 rtl:right-2 dark:bg-sand-400/90 dark:text-sand-950">
            <Star className="h-2.5 w-2.5 fill-current" />
            {t('listing.featuredBadge')}
          </span>
        )}

        <button
          type="button"
          onClick={handleFavorite}
          aria-label={`${t('listing.fav')}: ${listing.title}`}
          aria-pressed={Boolean(isFavorite)}
          title={t('listing.fav')}
          className={`absolute top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/60 shadow-sm backdrop-blur transition duration-200 hover:scale-110 active:scale-95 ltr:right-2 rtl:left-2 ${
            isFavorite
              ? 'bg-white text-rose-500 dark:border-white/20 dark:bg-ocean-950/90'
              : 'bg-white/90 text-slate-500 hover:text-rose-500 dark:border-white/15 dark:bg-ocean-950/75 dark:text-slate-300 dark:hover:text-rose-400'
          }`}
        >
          <Heart className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
        </button>

        <span className="absolute bottom-2 inline-flex items-center rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur ltr:left-2 rtl:right-2 dark:bg-ocean-950/80 dark:text-slate-100">
          {listing.condition === 'new' ? t('listings.new') : t('listings.used')}
        </span>

        {imageCount > 1 && (
          <span className="absolute bottom-2 inline-flex items-center gap-0.5 rounded-full bg-ocean-950/60 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur ltr:right-2 rtl:left-2">
            <Camera className="h-2.5 w-2.5" /> {imageCount}
          </span>
        )}
      </div>

      <div className={`flex flex-1 flex-col ${spotlight ? 'p-5 sm:justify-center sm:p-7' : 'p-3'}`}>
        {catName && (
          <p className={`line-clamp-1 font-bold uppercase tracking-[0.08em] text-ocean-600 dark:text-aqua-300 ${spotlight ? 'text-[11px]' : 'text-[10px]'}`}>
            {catName}
          </p>
        )}
        <h3 className={`${catName ? 'mt-1' : ''} line-clamp-2 font-bold leading-[1.4] text-slate-800 transition duration-200 group-hover:text-ocean-800 dark:text-slate-100 dark:group-hover:text-aqua-200 ${spotlight ? 'text-lg sm:text-[22px]' : 'text-[13px]'}`}>
          {listing.title}
        </h3>

        {spotlight && listing.description && (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
            {listing.description}
          </p>
        )}

        <div className={`flex flex-wrap items-baseline gap-x-1 ${spotlight ? 'mt-3' : 'mt-2'}`}>
          <p className={`font-extrabold leading-none text-ocean-800 dark:text-aqua-200 ${spotlight ? 'text-2xl' : 'text-[15px]'}`}>
            {listing.price != null ? Number(listing.price).toLocaleString() : t('create.free')}
          </p>
          {listing.price != null && (
            <span className={`font-bold text-slate-400 dark:text-slate-500 ${spotlight ? 'text-[11px]' : 'text-[9px]'}`}>{t('common.dzd')}</span>
          )}
        </div>

        {spotlight && (
          <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-ocean-700 px-4 py-2 text-xs font-bold text-white shadow-pub transition group-hover:bg-ocean-800 dark:bg-aqua-500 dark:text-ocean-950 dark:group-hover:bg-aqua-400">
            {t('listing.details')}
            <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </span>
        )}

        <div className={`mt-auto ${spotlight ? 'pt-4' : 'pt-2.5'}`}>
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
            <span className="flex min-w-0 items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0 text-ocean-400 dark:text-aqua-500" />
              <span className="truncate">{wilayaLabel(listing.wilaya, lang)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-0.5">
              <Eye className="h-3 w-3" /> {listing.views}
            </span>
          </div>

          <div className={`flex min-h-[17px] items-center gap-1 border-t border-slate-100 dark:border-white/5 ${spotlight ? 'mt-2.5 pt-2.5' : 'mt-1.5 pt-1.5'} text-[10px]`}>
            {listing.stores?.slug ? (
              <Link
                to={`/stores/${listing.stores.slug}`}
                className="relative z-20 flex min-w-0 flex-1 items-center gap-1 font-semibold text-ocean-700 transition hover:text-ocean-900 dark:text-aqua-300 dark:hover:text-aqua-200"
                title={t('stores.visit')}
              >
                <StoreIcon className="h-3 w-3 shrink-0" />
                <span className="truncate">{listing.stores.name}</span>
                {listing.stores.is_verified && <BadgeCheck className="h-3 w-3 shrink-0 text-emerald-500" />}
              </Link>
            ) : listing.stores?.is_verified ? (
              <span className="flex min-w-0 flex-1 items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                <BadgeCheck className="h-3 w-3 shrink-0" />
                <span className="truncate">{t('stores.verified')}</span>
              </span>
            ) : listing.negotiable ? (
              <span className="flex-1 truncate font-medium text-sand-700 dark:text-sand-300">{t('listings.negotiable')}</span>
            ) : (
              <span className="flex-1 truncate font-medium text-slate-400 dark:text-slate-500">#{listing.listing_number}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => toggleCompare(listing.id)}
            disabled={compareDisabled}
            aria-pressed={compared}
            title={compared ? t('v2.compare.remove') : compareDisabled ? t('v2.compare.full') : t('v2.compare.add')}
            className={`relative z-20 mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
              compared
                ? 'border-ocean-300 bg-ocean-700 text-white shadow-pub dark:border-aqua-500/40 dark:bg-aqua-500 dark:text-ocean-950'
                : 'border-slate-200 bg-white text-slate-600 hover:border-ocean-300 hover:bg-ocean-50 hover:text-ocean-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200'
            }`}
          >
            <Scale className="h-4 w-4 shrink-0" />
            {compared ? t('v2.compare.remove') : t('v2.compare.add')}
          </button>
        </div>
      </div>
    </article>
  );
}
