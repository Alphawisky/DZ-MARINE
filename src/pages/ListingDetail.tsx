import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Facebook,
  Flag,
  Heart,
  ImageOff,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Pencil,
  PhoneCall,
  Send,
  Share2,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Tag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { localizeName, useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import { wilayaLabel, type Listing } from '@/lib/types';
import ListingCard from '@/components/ListingCard';
import BackArrow from '@/components/BackArrow';
import { attachStores } from '@/lib/listingStores';
import { useFavorites } from '@/lib/useFavorites';
import ReportModal from '@/components/ReportModal';
import Comments from '@/components/Comments';
import SellerRating from '@/components/SellerRating';
import MessageSellerButton from '@/components/MessageSellerButton';
import { absoluteUrl, productJsonLd, usePageMeta } from '@/lib/seo';

export default function ListingDetail() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { favIds, toggle } = useFavorites();
  const [listing, setListing] = useState<Listing | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [activeImg, setActiveImg] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneError, setPhoneError] = useState(false);
  const [more, setMore] = useState<Listing[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const shareUrl = absoluteUrl(`/listings/${id ?? ''}`);
  const isFav = id ? favIds.has(id) : false;

  usePageMeta({
    title: listing ? `${listing.title} — DZ Marine` : `${t('listing.details')} — DZ Marine`,
    description: (listing?.description ?? '').trim().slice(0, 160) || t('meta.listings'),
    image: images[0] ?? null,
    type: 'product',
    canonical: id ? `/listings/${id}` : undefined,
    noindex: !!listing && listing.status !== 'approved',
    jsonLd:
      listing && listing.status === 'approved'
        ? productJsonLd({
            name: listing.title,
            description: listing.description,
            images,
            url: shareUrl,
            price: listing.price,
            condition: listing.condition,
            sku: listing.listing_number,
            sellerName: listing.stores?.name ?? listing.profiles?.full_name,
          })
        : null,
  });

  useEffect(() => {
    (async () => {
      // Reset all listing-specific state so a previous listing never leaks
      // into the next one when navigating between details pages.
      setLoading(true);
      setListing(null);
      setImages([]);
      setActiveImg(0);
      setShowPhone(false);
      setPhone(null);
      setPhoneError(false);
      setMore([]);
      setPublishing(false);
      setActionNotice(null);

      const { data } = await supabase
        .from('listings')
        .select('*, listing_images(*), categories(*), profiles!listings_user_id_fkey(id, full_name, avatar_url, wilaya, is_verified), stores(id, name, slug, is_verified, logo_url, rating_avg, rating_count)')
        .eq('id', id!)
        .maybeSingle();
      if (!data) {
        setLoading(false);
        return;
      }
      const [listingData] = await attachStores([data as Listing]);
      setListing(listingData);
      setImages(
        (data.listing_images ?? [])
          .slice()
          .sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order)
          .map((i: { url: string }) => i.url)
      );
      // View counting is routed through the Edge Function so anonymous
      // visitors cannot choose their own deduplication key.
      if (data.status === 'approved') {
        try {
          await supabase.functions.invoke('record-listing-view', {
            body: { listing_id: id! },
          });
        } catch {
          // View counting must never block listing details.
        }
      }
      let moreQuery = supabase
        .from('listings')
        .select('*, listing_images(*), categories(*)')
        .eq('status', 'approved')
        .neq('id', id!)
        .limit(4);
      moreQuery = data.store_id
        ? moreQuery.eq('store_id', data.store_id)
        : moreQuery.eq('user_id', data.user_id);
      const { data: moreData } = await moreQuery;
      const moreRows = await attachStores((moreData ?? []) as Listing[]);
      setMore(moreRows);
      setLoading(false);
    })();
  }, [id]);

  async function handleShowPhone() {
    if (!profile) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setPhoneLoading(true);
    setPhoneError(false);
    // Security-definer RPC: returns the chosen contact only for approved
    // listings, without exposing the whole user_contacts table.
    const { data, error } = await supabase.rpc('get_listing_phone', { p_listing_id: id! });
    setPhoneLoading(false);
    if (error || !data) {
      setPhoneError(true);
      return;
    }
    setPhone(data as string);
    setShowPhone(true);
    await supabase.rpc('increment_phone_clicks', { p_listing_id: id! });
  }

  async function toggleFav() {
    if (!profile) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    await toggle(id!);
  }

  async function publishListing() {
    if (!listing) return;
    setPublishing(true);
    setActionNotice(null);
    const { error } = await supabase.rpc('publish_listing', { p_listing_id: listing.id });
    setPublishing(false);
    if (error) {
      setActionNotice({
        ok: false,
        text: error.message.includes('not a draft') ? t('listing.awaitingReview') : (error.message || t('common.error')),
      });
      return;
    }
    setListing({ ...listing, status: 'pending' });
    setActionNotice({ ok: true, text: t('listing.published') });
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be blocked */
    }
  }

  async function shareListing() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: listing?.title ?? 'DZ Marine',
          text: listing?.title ?? 'DZ Marine',
          url: shareUrl,
        });
        return;
      } catch {
        /* user cancelled the native share sheet */
      }
    }
    await copyShareLink();
  }

  if (loading) {
    return (
      <div className="container-page py-5 sm:py-8" aria-busy="true">
        <div className="h-8 w-24 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            <div className="-mx-4 aspect-[4/3] animate-pulse bg-slate-200/75 dark:bg-white/5 sm:mx-0 sm:aspect-[16/10] sm:rounded-3xl" />
            <div className="h-44 animate-pulse rounded-3xl bg-slate-200/60 dark:bg-white/5" />
          </div>
          <div className="h-80 animate-pulse rounded-3xl bg-slate-200/60 dark:bg-white/5" />
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="container-page py-16">
        <div className="card mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
            <ImageOff className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-extrabold text-slate-800 dark:text-slate-100">{t('listings.noResults')}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('listings.noResultsHint')}</p>
          <Link to="/listings" className="btn-primary mt-5">{t('listings.title')}</Link>
        </div>
      </div>
    );
  }

  const featuredActive =
    listing.is_featured &&
    (!listing.featured_end || new Date(listing.featured_end) > new Date());
  const isOwner = !!profile && profile.id === listing.user_id;
  const isAdminPreview = !!profile && !isOwner && isAdminTeamMember(profile);
  const previewMode = !!profile
    && (isOwner || isAdminPreview)
    && listing.status !== 'approved';
  const sellerVerified = listing.stores ? listing.stores.is_verified : !!listing.profiles?.is_verified;
  const categoryName = localizeName(listing.categories, lang);
  const conditionLabel = listing.condition === 'new' ? t('listings.new') : t('listings.used');
  const dateLocale = lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr' : 'en';
  const postedDate = new Date(listing.created_at).toLocaleDateString(dateLocale);
  const locationText = `${wilayaLabel(listing.wilaya, lang)}${listing.commune ? ` — ${listing.commune}` : ''}`;
  const priceText = listing.price != null
    ? `${Number(listing.price).toLocaleString()} ${t('common.dzd')}`
    : t('create.free');

  return (
    <div className="container-page py-5 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <BackArrow showLabel />
        <nav className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:flex" aria-label="Breadcrumb">
          <Link className="transition hover:text-ocean-700 dark:hover:text-aqua-300" to="/">{t('nav.home')}</Link>
          <span aria-hidden="true">/</span>
          <Link className="transition hover:text-ocean-700 dark:hover:text-aqua-300" to="/listings">{t('nav.listings')}</Link>
          {categoryName && (
            <>
              <span aria-hidden="true">/</span>
              <span className="max-w-[180px] truncate text-slate-500 dark:text-slate-400">{categoryName}</span>
            </>
          )}
        </nav>
      </div>

      {previewMode && (
        <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-500/30 dark:bg-sky-500/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-sky-800 dark:text-sky-200">
                <ShieldCheck className="h-5 w-5" /> {t('listing.previewMode')}
              </p>
              <p className="mt-1 text-xs leading-5 text-sky-700 dark:text-sky-300">
                {isAdminPreview ? t('listing.adminPreviewNote') : t('listing.previewNote')}
              </p>
            </div>
            {isOwner && (
              <div className="flex flex-wrap gap-2">
                {(listing.status === 'draft' || listing.status === 'rejected') && (
                  <button type="button" onClick={publishListing} disabled={publishing} className="btn-primary min-h-[44px]">
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {publishing ? t('listing.publishing') : t('listing.publish')}
                  </button>
                )}
                <Link to={`/listings/${listing.id}/edit`} className="btn-secondary min-h-[44px]">
                  <Pencil className="h-4 w-4" /> {t('listing.editListing')}
                </Link>
              </div>
            )}
          </div>
          {listing.status === 'pending' && (
            <p className="mt-3 rounded-xl bg-amber-100/70 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              {t('listing.awaitingReview')}
            </p>
          )}
          {actionNotice && (
            <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
              actionNotice.ok
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400'
            }`}>
              {actionNotice.text}
            </p>
          )}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {/* Full-bleed gallery on phones, framed card from sm up. */}
          <section aria-label={t('v2.detail.photos')} className="-mx-4 sm:mx-0">
            <div className="overflow-hidden bg-white dark:bg-[#0b1118] sm:rounded-3xl sm:border sm:border-slate-200/90 sm:shadow-pub">
              <div className="relative aspect-[4/3] bg-foam-100 dark:bg-white/5 sm:aspect-[16/10]">
                {images.length > 0 ? (
                  <img
                    src={images[activeImg]}
                    alt={listing.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-slate-400 dark:text-slate-500">
                    <StoreIcon className="h-12 w-12" strokeWidth={1.2} />
                    <span className="text-xs font-medium">{t('v2.detail.noImages')}</span>
                  </div>
                )}

                <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-ocean-950/30 to-transparent" />

                <div className="absolute top-3 flex flex-wrap items-center gap-2 ltr:left-3 rtl:right-3">
                  {featuredActive && (
                    <span className="badge-featured shadow-sm">
                      <Star className="h-3 w-3 fill-current" /> {t('listing.featuredBadge')}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur dark:bg-ocean-950/85 dark:text-slate-100">
                    <PackageCheck className="h-3 w-3 text-ocean-500 dark:text-aqua-400" />
                    {conditionLabel}
                  </span>
                </div>

                <div className="absolute top-3 flex items-center gap-2 ltr:right-3 rtl:left-3">
                  <span className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur dark:bg-ocean-950/85 dark:text-slate-100">
                    <Eye className="h-3 w-3 text-ocean-500 dark:text-aqua-400" /> {listing.views} {t('listing.views')}
                  </span>
                  {!previewMode && (
                    <button
                      type="button"
                      onClick={toggleFav}
                      aria-pressed={isFav}
                      aria-label={t('listing.fav')}
                      title={t('listing.fav')}
                      className={`flex h-11 w-11 items-center justify-center rounded-full shadow-md transition hover:scale-105 active:scale-95 ${
                        isFav
                          ? 'bg-rose-500 text-white dark:bg-rose-500'
                          : 'bg-white/95 text-slate-600 backdrop-blur hover:text-rose-500 dark:bg-ocean-950/85 dark:text-slate-200 dark:hover:text-rose-400'
                      }`}
                    >
                      <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveImg((activeImg - 1 + images.length) % images.length)}
                      className="absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md transition hover:scale-105 hover:bg-white dark:bg-ocean-950/85 dark:text-slate-100 ltr:left-3 rtl:right-3"
                      aria-label={t('v2.detail.prevPhoto')}
                    >
                      <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveImg((activeImg + 1) % images.length)}
                      className="absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md transition hover:scale-105 hover:bg-white dark:bg-ocean-950/85 dark:text-slate-100 ltr:right-3 rtl:left-3"
                      aria-label={t('v2.detail.nextPhoto')}
                    >
                      <ChevronRight className="h-5 w-5 rtl:rotate-180" />
                    </button>
                    <span className="absolute bottom-3 inline-flex items-center rounded-full bg-ocean-950/70 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur ltr:right-3 rtl:left-3">
                      {activeImg + 1} / {images.length}
                    </span>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="no-scrollbar flex snap-x gap-2 overflow-x-auto p-3">
                  {images.map((img, index) => (
                    <button
                      key={`${img}-${index}`}
                      type="button"
                      onClick={() => setActiveImg(index)}
                      aria-current={index === activeImg}
                      className={`h-16 w-20 shrink-0 snap-start overflow-hidden rounded-xl border-2 transition sm:h-20 sm:w-24 ${
                        index === activeImg
                          ? 'border-ocean-500 ring-2 ring-ocean-500/15 dark:border-aqua-500'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                      aria-label={`${t('v2.detail.photo')} ${index + 1}`}
                    >
                      <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              {categoryName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-ocean-50 px-2.5 py-1 text-[10px] font-bold text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
                  <Tag className="h-3 w-3" /> {categoryName}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-white/5 dark:text-slate-300">
                <PackageCheck className="h-3 w-3" /> {conditionLabel}
              </span>
              {sellerVerified && (
                <span className="badge-approved">
                  <BadgeCheck className="h-3 w-3" /> {t('v2.detail.verifiedSeller')}
                </span>
              )}
              <span className="text-[10px] font-medium text-slate-400">
                {t('listing.number')}: <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">{listing.listing_number}</span>
              </span>
            </div>

            <h1 className="mt-3 text-xl font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-2xl xl:text-[28px]">
              {listing.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" />
                {locationText}
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" />
                {t('listing.postedOn')} {postedDate}
              </span>
              <span className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-ocean-500 dark:text-aqua-400" />
                {listing.views} {t('listing.views')}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-white/5 lg:hidden">
              <p className="text-2xl font-black leading-none text-ocean-800 dark:text-aqua-300">{priceText}</p>
              {listing.negotiable && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  {t('listing.negotiable')}
                </span>
              )}
            </div>

            <div className="mt-5 border-t border-slate-100 pt-5 dark:border-white/5">
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">{t('listing.description')}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
                {listing.description}
              </p>
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
                <Tag className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">{t('listing.specs')}</h2>
            </div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listings.category')}</dt>
                <dd className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{categoryName || '—'}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listings.condition')}</dt>
                <dd className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{conditionLabel}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listings.wilaya')}</dt>
                <dd className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{locationText}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listing.number')}</dt>
                <dd className="mt-1 font-mono text-xs font-bold text-slate-700 dark:text-slate-200">{listing.listing_number}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listing.views')}</dt>
                <dd className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{listing.views}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-foam-50/70 px-3.5 py-3 dark:border-white/5 dark:bg-white/[0.03]">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('listing.postedOn')}</dt>
                <dd className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{postedDate}</dd>
              </div>
            </dl>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="card overflow-hidden lg:sticky lg:top-5">
            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-3xl font-black leading-none tracking-tight text-ocean-800 dark:text-aqua-300">
                    {priceText}
                  </p>
                  {listing.negotiable && (
                    <span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                      {t('listing.negotiable')}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-foam-100 px-2.5 py-1 text-[10px] font-bold text-slate-500 dark:bg-white/5 dark:text-slate-300">
                  <Eye className="h-3 w-3" /> {listing.views}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <MapPin className="h-4 w-4 shrink-0 text-ocean-500 dark:text-aqua-400" />
                {locationText}
              </div>

              {previewMode ? (
                <div className="mt-5 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 text-xs leading-6 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                  {listing.status === 'pending' ? t('listing.awaitingReview') : t('listing.previewHint')}
                </div>
              ) : (
                <>
                  <h2 className="mt-5 border-t border-slate-100 pt-5 text-sm font-extrabold text-slate-800 dark:border-white/5 dark:text-slate-100">
                    {t('v2.detail.contact')}
                  </h2>
                  <div className="mt-3 space-y-3">
                    {!profile ? (
                      <Link
                        to="/login"
                        state={{ from: location.pathname }}
                        className="btn-primary min-h-[44px] w-full !py-3"
                      >
                        <PhoneCall className="h-4 w-4" />
                        {t('listing.loginToContact')}
                      </Link>
                    ) : showPhone && phone ? (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                          {t('listing.phoneReady')}
                        </p>
                        <a
                          href={`tel:${phone.replace(/\s+/g, '')}`}
                          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
                          dir="ltr"
                        >
                          <PhoneCall className="h-4 w-4 fill-current" />
                          {phone}
                        </a>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleShowPhone}
                        disabled={phoneLoading}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
                      >
                        <PhoneCall className="h-4 w-4" />
                        {phoneLoading ? t('common.loading') : t('listing.showPhone')}
                      </button>
                    )}
                    {phoneError && (
                      <p className="text-center text-xs text-red-500">{t('common.error')}</p>
                    )}

                    <MessageSellerButton listingId={id!} sellerId={listing.user_id} />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={toggleFav}
                        aria-pressed={isFav}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition dark:border-white/10 dark:bg-white/5 ${
                          isFav
                            ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
                        {t('listing.fav')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportOpen(true)}
                        disabled={!profile}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-amber-500/30 dark:hover:bg-amber-500/10 dark:hover:text-amber-300"
                      >
                        <Flag className="h-4 w-4" /> {t('listing.report')}
                      </button>
                    </div>

                    <p className="flex items-start gap-1.5 rounded-xl bg-foam-100 px-3 py-2.5 text-[10px] leading-5 text-slate-500 dark:bg-white/5 dark:text-slate-400">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      {t('listing.safetyTip')}
                    </p>
                  </div>

                  {listing.status === 'approved' && (
                    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/5">
                      <div className="flex items-end justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{t('share.title')}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">{t('share.subtitle')}</p>
                        </div>
                        <Share2 className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`${listing.title} ${shareUrl}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-100 hover:shadow-sm dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                        >
                          <MessageCircle className="h-4 w-4" /> {t('share.whatsapp')}
                        </a>
                        <a
                          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-bold text-blue-700 transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-100 hover:shadow-sm dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/15"
                        >
                          <Facebook className="h-4 w-4" /> {t('share.facebook')}
                        </a>
                        <button
                          type="button"
                          onClick={copyShareLink}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:-translate-y-0.5 hover:border-ocean-300 hover:bg-ocean-50 hover:text-ocean-800 hover:shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10"
                          title={t('share.copy')}
                        >
                          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Link2 className="h-4 w-4" />}
                          {copied ? t('share.copied') : t('share.copy')}
                        </button>
                        <button
                          type="button"
                          onClick={shareListing}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-ocean-700 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-ocean-800 hover:shadow-pub dark:bg-aqua-500 dark:text-ocean-950 dark:hover:bg-aqua-400"
                          title={t('share.native')}
                        >
                          <Share2 className="h-4 w-4" /> {t('share.native')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              <StoreIcon className="h-3.5 w-3.5" /> {t('listing.seller')}
            </h2>
            {listing.stores ? (
              <Link to={`/stores/${listing.stores.slug}`} className="group mt-3 flex items-center gap-3">
                {listing.stores.logo_url ? (
                  <img src={listing.stores.logo_url} alt="" className="h-12 w-12 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-white/10" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-100 text-ocean-700 dark:bg-aqua-500/15 dark:text-aqua-300">
                    <StoreIcon className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-1 text-sm font-bold text-slate-800 transition group-hover:text-ocean-800 dark:text-slate-100 dark:group-hover:text-aqua-200">
                    <span className="truncate">{listing.stores.name}</span>
                    {listing.stores.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-500">
                    <Star className="h-3 w-3 fill-current" />
                    {listing.stores.rating_avg} ({listing.stores.rating_count})
                  </p>
                </div>
                <span className="text-[10px] font-bold text-ocean-600 dark:text-aqua-300">{t('stores.visit')}</span>
              </Link>
            ) : (
              <div className="mt-3 flex items-center gap-3">
                {listing.profiles?.avatar_url ? (
                  <img src={listing.profiles.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ocean-100 text-base font-bold text-ocean-700 dark:bg-aqua-500/15 dark:text-aqua-300">
                    {(listing.profiles?.full_name ?? 'U').charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                    <span className="truncate">{listing.profiles?.full_name}</span>
                    {listing.profiles?.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{wilayaLabel(listing.profiles?.wilaya ?? listing.wilaya, lang)}</p>
                </div>
              </div>
            )}
            {sellerVerified && (
              <p className="mt-3">
                <span className="badge-approved">
                  <BadgeCheck className="h-3 w-3" /> {t('v2.detail.verifiedSeller')}
                </span>
              </p>
            )}
          </div>

          {/* Seller rating is hidden while previewing an unpublished listing. */}
          {!previewMode && <SellerRating sellerId={listing.user_id} />}
        </aside>
      </div>

      {/* Comments are hidden while the owner previews an unpublished listing. */}
      {!previewMode && (
        <div className="mt-8 max-w-3xl">
          <Comments listingId={id!} />
        </div>
      )}

      {more.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="pub-eyebrow">{t('home.latest')}</p>
              <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('listing.more')}</h2>
            </div>
            <Link to="/listings" className="btn-ghost min-h-[44px] !px-3 text-xs">
              {t('nav.listings')}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {more.map((l) => (
              <ListingCard key={l.id} listing={l} isFavorite={favIds.has(l.id)} onToggleFavorite={toggle} />
            ))}
          </div>
        </section>
      )}

      {/* Sticky call bar on phones: the main action stays reachable while scrolling. */}
      {!previewMode && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 shadow-[0_-8px_30px_-12px_rgb(11_42_64/0.25)] backdrop-blur dark:border-white/10 dark:bg-[#0b1118]/95 lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            {!profile ? (
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="btn-primary min-h-[44px] min-w-0 flex-1 !py-3"
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span className="truncate">{t('listing.loginToContact')}</span>
              </Link>
            ) : showPhone && phone ? (
              <a
                href={`tel:${phone.replace(/\s+/g, '')}`}
                dir="ltr"
                className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
              >
                <PhoneCall className="h-4 w-4 shrink-0 fill-current" />
                <span className="truncate">{phone}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleShowPhone}
                disabled={phoneLoading}
                className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span className="truncate">{phoneLoading ? t('common.loading') : t('listing.showPhone')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleFav}
              aria-pressed={isFav}
              aria-label={t('listing.fav')}
              title={t('listing.fav')}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
                isFav
                  ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
              }`}
            >
              <Heart className={`h-5 w-5 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={shareListing}
              aria-label={t('share.title')}
              title={t('share.title')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:text-ocean-700 active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-aqua-300"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
      {/* Spacer so the sticky bar never covers the similar listings. */}
      {!previewMode && <div className="h-20 lg:hidden" aria-hidden="true" />}

      {reportOpen && (
        <ReportModal listingId={id!} onClose={() => setReportOpen(false)} />
      )}
    </div>
  );
}
