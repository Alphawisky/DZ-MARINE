import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Facebook,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  MessageSquare,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  UserMinus,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { wilayaLabel, type Listing, type Store, type StoreReview } from '@/lib/types';
import ListingCard, { ListingCardSkeleton } from '@/components/ListingCard';
import BackArrow from '@/components/BackArrow';
import { expirePromotions } from '@/lib/listingMaintenance';
import { absoluteUrl, storeJsonLd, usePageMeta } from '@/lib/seo';

function Stars({ value, className = 'h-4 w-4' }: { value: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${className} ${star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-200 dark:text-slate-700'}`}
        />
      ))}
    </span>
  );
}

/** WhatsApp click-to-chat link; normalizes local DZ numbers (0X… → 213X…). */
function waHref(raw: string): string {
  if (/^https?:\/\//i.test(raw)) return raw;
  const digits = raw.replace(/\D/g, '');
  const intl = digits.startsWith('0') && digits.length === 10 ? `213${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

export default function StorePage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [store, setStore] = useState<Store | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [reviews, setReviews] = useState<StoreReview[]>([]);
  const [following, setFollowing] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [myRating, setMyRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);

  usePageMeta({
    title: store ? `${store.name} — DZ Marine` : `${t('stores.title')} — DZ Marine`,
    description: store?.description || t('meta.stores'),
    image: store?.logo_url ?? null,
    type: 'profile',
    canonical: slug ? `/stores/${slug}` : '/stores',
    jsonLd: store
      ? storeJsonLd({
          name: store.name,
          description: store.description,
          url: absoluteUrl(`/stores/${store.slug}`),
          logo: store.logo_url,
          rating: store.rating_avg,
          ratingCount: store.rating_count,
        })
      : null,
  });

  useEffect(() => {
    (async () => {
      setFollowing(false);
      try {
        // Never block the store page on the maintenance RPC. It still runs in
        // the background, but a slow network cannot leave the page on a skeleton.
        void expirePromotions();
        const { data: s } = await supabase.from('stores').select('*').eq('slug', slug!).maybeSingle();
        if (!s) return;
        setStore(s);
        const [listRes, revRes] = await Promise.all([
          supabase
            .from('listings')
            .select('*, listing_images(*), categories(*)')
            .eq('store_id', s.id)
            .eq('status', 'approved')
            .order('is_featured', { ascending: false })
            .order('refreshed_at', { ascending: false })
            .limit(12),
          supabase
            .from('store_reviews')
            // Privacy: reviewer identities stay anonymous everywhere except
            // the listing seller card and private messages.
            .select('*')
            .eq('store_id', s.id)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);
        const rows = ((listRes.data ?? []) as Listing[]).map((listing) => ({ ...listing, stores: s as Store }));
        setListings(rows);
        setReviews(revRes.data ?? []);
        if (profile) {
          const { data: f } = await supabase
            .from('store_followers')
            .select('store_id')
            .eq('store_id', s.id)
            .eq('user_id', profile.id)
            .maybeSingle();
          setFollowing(!!f);
        }
      } catch {
        setStore(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [slug, profile]);

  async function toggleFollow() {
    if (!profile || !store) return;
    if (following) {
      await supabase.from('store_followers').delete().eq('store_id', store.id).eq('user_id', profile.id);
      setFollowing(false);
      setStore({ ...store, followers_count: Math.max(0, store.followers_count - 1) });
    } else {
      await supabase.from('store_followers').insert({ store_id: store.id });
      setFollowing(true);
      setStore({ ...store, followers_count: store.followers_count + 1 });
    }
  }

  async function submitReview() {
    if (!profile || !store) return;
    const { error } = await supabase
      .from('store_reviews')
      .insert({ store_id: store.id, rating: myRating, comment: comment || null });
    if (!error) {
      setShowReviewForm(false);
      setComment('');
      const { data: revRes } = await supabase
        .from('store_reviews')
        .select('*')
        .eq('store_id', store.id)
        .order('created_at', { ascending: false })
        .limit(20);
      setReviews(revRes ?? []);
    }
  }

  if (loading) {
    return (
      <div className="pb-12" aria-busy="true">
        <div className="h-52 animate-pulse bg-slate-200/80 dark:bg-white/5 sm:h-64" />
        <div className="container-page -mt-14 sm:-mt-16">
          <div className="card p-5 shadow-pub-lg sm:p-7">
            <div className="flex gap-5">
              <div className="-mt-16 h-24 w-24 shrink-0 animate-pulse rounded-[1.4rem] bg-slate-200 ring-4 ring-white dark:bg-white/10 dark:ring-[#0b1118] sm:h-28 sm:w-28" />
              <div className="flex-1 space-y-3 pt-2">
                <div className="h-6 w-1/2 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-3 w-1/3 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-14 w-full max-w-md animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
              </div>
            </div>
          </div>
        </div>
        <div className="container-page mt-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => <ListingCardSkeleton key={index} />)}
          </div>
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="container-page py-16">
        <div className="card mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
            <StoreIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-extrabold text-slate-800 dark:text-slate-100">{t('listings.noResults')}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('stores.noListingsHint')}</p>
          <Link to="/stores" className="btn-primary mt-5 min-h-[44px]">{t('stores.title')}</Link>
        </div>
      </div>
    );
  }

  const socialEntries = Object.entries(store.socials ?? {});
  const hasContact = Boolean(store.phone || store.whatsapp || store.website || socialEntries.length);
  const hasAbout = Boolean(store.description);
  const hasRail = hasContact || hasAbout;
  const isOwner = profile?.id === store.owner_id;
  const roundedRating = Math.round(store.rating_avg);
  const memberYear = new Date(store.created_at).getFullYear();

  // Star distribution over the fetched (most recent) reviews — 5→1.
  const distTotal = reviews.length;
  const dist = [5, 4, 3, 2, 1].map((n) => ({
    n,
    count: reviews.filter((r) => r.rating === n).length,
    pct: distTotal ? Math.round((reviews.filter((r) => r.rating === n).length / distTotal) * 100) : 0,
  }));

  const contactTile =
    'flex min-h-[56px] items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:shadow-pub dark:border-white/10 dark:bg-white/5 dark:text-slate-200';

  const jumpChips: { href: string; label: string; show: boolean }[] = [
    { href: '#store-listings', label: t('stores.listings'), show: true },
    { href: '#store-reviews', label: t('stores.reviews'), show: true },
    { href: '#store-contact', label: t('stores.contact'), show: hasContact },
  ];

  return (
    <div className="page-fade pb-14">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative h-52 overflow-hidden bg-gradient-to-br from-ocean-800 via-ocean-950 to-aqua-950 sm:h-64">
        <div className="absolute inset-0">
          {store.cover_url ? (
            <img src={store.cover_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />
              <div className="absolute -top-24 h-72 w-72 rounded-full bg-aqua-400/20 blur-3xl ltr:-right-16 rtl:-left-16" />
              <div className="absolute -bottom-28 h-72 w-72 rounded-full bg-ocean-400/15 blur-3xl ltr:-left-16 rtl:-right-16" />
              <StoreIcon className="absolute bottom-4 h-36 w-36 text-white/[0.07] ltr:left-1/2 rtl:right-1/2" strokeWidth={0.7} />
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/85 via-ocean-950/25 to-ocean-950/10" />
        </div>
        <div className="container-page relative flex h-full items-start justify-between pt-4">
          <BackArrow showLabel className="!bg-white/95 !text-ocean-900 shadow-sm backdrop-blur hover:!bg-white dark:!bg-ocean-950/85 dark:!text-white" />
          {isOwner && (
            <Link
              to="/my-store"
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold text-ocean-900 shadow-sm backdrop-blur transition hover:bg-white dark:bg-ocean-950/85 dark:text-white dark:hover:bg-ocean-950"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('stores.addListing')}
            </Link>
          )}
        </div>
      </section>

      {/* ── Identity card ────────────────────────────────────────────────── */}
      <div className="container-page -mt-14 sm:-mt-16">
        <div className="card p-5 shadow-pub-lg sm:p-7">
          <div className="flex flex-col gap-5 sm:gap-6 lg:flex-row lg:items-start">
            {store.logo_url ? (
              <img
                src={store.logo_url}
                alt=""
                className="relative z-10 -mt-16 h-24 w-24 shrink-0 rounded-[1.4rem] object-cover shadow-pub-lg ring-4 ring-white dark:ring-[#0b1118] sm:-mt-20 sm:h-28 sm:w-28"
              />
            ) : (
              <span className="relative z-10 -mt-16 flex h-24 w-24 shrink-0 items-center justify-center rounded-[1.4rem] bg-gradient-to-br from-ocean-600 to-aqua-600 text-white shadow-pub-lg ring-4 ring-white dark:ring-[#0b1118] sm:-mt-20 sm:h-28 sm:w-28">
                <StoreIcon className="h-11 w-11" />
              </span>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <h1 className="min-w-0 break-words text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-[1.7rem] sm:leading-tight">
                  {store.name}
                </h1>
                {store.is_verified && (
                  <span title={t('stores.verified')} className="flex items-center">
                    <BadgeCheck className="h-6 w-6 fill-emerald-500/15 text-emerald-500" />
                  </span>
                )}
                {store.is_featured && (
                  <span className="badge-featured">
                    <Star className="h-3 w-3 fill-current" />
                    {t('listing.featuredBadge')}
                  </span>
                )}
              </div>

              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5 text-ocean-400 dark:text-aqua-500" />
                <span>{wilayaLabel(store.wilaya, lang)}</span>
                {store.commune && <span className="text-slate-300 dark:text-slate-600">·</span>}
                {store.commune && <span>{store.commune}</span>}
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span>
                  {t('v2.stores.memberSince')} {memberYear}
                </span>
              </p>

              {/* Stats strip — 3 equal columns on every screen */}
              <div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/80 dark:divide-white/5 dark:border-white/5 dark:bg-white/[0.04] rtl:divide-x-reverse">
                <div className="flex flex-col items-center gap-1 px-2 py-3 sm:flex-row sm:justify-center sm:gap-2.5">
                  <span className="text-xl font-black leading-none text-slate-900 dark:text-white sm:text-2xl">
                    {store.rating_count > 0 ? store.rating_avg.toFixed(1) : '—'}
                  </span>
                  <div className="text-center sm:text-start">
                    <Stars value={roundedRating} className="h-3 w-3" />
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      {t('stores.rating')} ({store.rating_count})
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 px-2 py-3 sm:flex-row sm:justify-center sm:gap-2">
                  <Users className="h-4 w-4 text-ocean-400 dark:text-aqua-500" />
                  <div className="text-center sm:text-start">
                    <p className="text-lg font-black leading-none text-slate-900 dark:text-white sm:text-xl">{store.followers_count}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.followers')}</p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 px-2 py-3 sm:flex-row sm:justify-center sm:gap-2">
                  <Package className="h-4 w-4 text-ocean-400 dark:text-aqua-500" />
                  <div className="text-center sm:text-start">
                    <p className="text-lg font-black leading-none text-slate-900 dark:text-white sm:text-xl">{listings.length}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.listingsShort')}</p>
                  </div>
                </div>
              </div>

              {/* Actions — full-width primary action on phones */}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={toggleFollow}
                  disabled={!profile || isOwner}
                  className={`${following ? 'btn-secondary' : 'btn-primary'} min-h-[44px] w-full !px-4 sm:w-auto`}
                  title={!profile ? t('auth.login') : undefined}
                >
                  {following ? <UserMinus className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {following ? t('stores.unfollow') : t('stores.follow')}
                </button>
                {store.phone && (
                  <a href={`tel:${store.phone}`} className="btn-secondary min-h-[44px] w-full sm:w-auto">
                    <Phone className="h-4 w-4" />
                    {t('shell.phone')}
                  </a>
                )}
                {store.whatsapp && (
                  <a href={waHref(store.whatsapp)} target="_blank" rel="noreferrer noopener" className="btn-secondary min-h-[44px] w-full sm:w-auto">
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                )}
                {isOwner && (
                  <>
                    <Link to="/create-listing" className="btn-secondary min-h-[44px] w-full sm:w-auto">
                      <Plus className="h-4 w-4" />
                      {t('stores.addListing')}
                    </Link>
                    <Link to="/my-store" className="btn-secondary min-h-[44px] w-full sm:w-auto">{t('stores.editStore')}</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section jump chips */}
        <nav className="mt-4 flex gap-2 overflow-x-auto pb-0.5 no-scrollbar" aria-label={store.name}>
          {jumpChips.filter((chip) => chip.show).map((chip) => (
            <a
              key={chip.href}
              href={chip.href}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-slate-200/90 bg-white px-4 text-sm font-bold text-slate-600 shadow-pub transition hover:border-ocean-200 hover:text-ocean-800 dark:border-white/10 dark:bg-[#0b1118] dark:text-slate-200 dark:hover:border-white/20 dark:hover:text-white"
            >
              {chip.label}
            </a>
          ))}
        </nav>
      </div>

      {/* ── Body: main + side rail ───────────────────────────────────────── */}
      <div className={`container-page mt-6 sm:mt-8 ${hasRail ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]' : ''}`}>
        <div className="min-w-0">
          {/* Listings */}
          <section id="store-listings" className="scroll-mt-24">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="pub-eyebrow">{t('home.stores')}</p>
                <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.listings')}</h2>
              </div>
              <span className="pub-chip">
                {listings.length} {t('listings.results')}
              </span>
            </div>
            {listings.length === 0 ? (
              <div className="card flex flex-col items-center px-6 py-10 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
                  <StoreIcon className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('stores.noListingsHint')}</p>
                <Link to="/listings" className="btn-secondary mt-4 min-h-[44px]">{t('listings.title')}</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
              </div>
            )}
          </section>

          {/* Reviews */}
          <section id="store-reviews" className="mt-10 scroll-mt-24">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.reviews')}</h2>
              {profile && !isOwner && (
                <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setShowReviewForm((value) => !value)}>
                  <Star className="h-4 w-4" />
                  {t('stores.writeReview')}
                </button>
              )}
            </div>

            {showReviewForm && (
              <div className="card mb-4 space-y-3 p-5 animate-fade-in">
                <div>
                  <span className="label" id="store-review-rating-label">{t('stores.yourRating')}</span>
                  <div className="flex gap-1" role="group" aria-labelledby="store-review-rating-label">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setMyRating(n)} aria-label={`${n} / 5`} aria-pressed={myRating === n} className="flex h-11 w-11 items-center justify-center rounded-xl transition hover:bg-amber-50 dark:hover:bg-amber-400/10">
                        <Star className={`h-7 w-7 transition hover:scale-110 ${n <= myRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="store-review-comment">{t('stores.comment')}</label>
                  <textarea
                    id="store-review-comment"
                    className="input min-h-20"
                    maxLength={1000}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                </div>
                <button type="button" className="btn-primary min-h-[44px] w-full sm:w-auto" onClick={submitReview}>{t('stores.submitReview')}</button>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
              {/* Rating summary */}
              <div className="card h-fit p-5">
                <p className="pub-eyebrow">{t('review.avg')}</p>
                <div className="mt-2 flex items-end gap-2">
                  <span className="text-5xl font-black leading-none text-slate-900 dark:text-white">
                    {store.rating_count > 0 ? store.rating_avg.toFixed(1) : '—'}
                  </span>
                  <span className="pb-1 text-xs font-semibold text-slate-400">/ 5</span>
                </div>
                <div className="mt-2.5"><Stars value={roundedRating} /></div>
                <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {store.rating_count} {t('stores.reviews')}
                </p>
                {distTotal > 0 && (
                  <div className="mt-4 space-y-1.5">
                    {dist.map(({ n, count, pct }) => (
                      <div key={n} className="flex items-center gap-2">
                        <span className="w-3 text-[10px] font-bold text-slate-400">{n}</span>
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                          <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-5 text-end text-[10px] font-bold text-slate-400">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Review list */}
              <div className="space-y-3">
                {reviews.length === 0 ? (
                  <div className="card flex flex-col items-center px-6 py-10 text-center">
                    <MessageSquare className="h-7 w-7 text-ocean-300 dark:text-aqua-500/60" />
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('stores.noReviews')}</p>
                  </div>
                ) : (
                  reviews.map((review) => (
                    <div key={review.id} className="card p-4 transition hover:shadow-pub">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                            <UserRound className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-500 dark:text-slate-400">
                              {t('common.anonymousUser')}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {new Date(review.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <Stars value={review.rating} className="h-3.5 w-3.5" />
                      </div>
                      {review.comment && (
                        <p className="mt-2.5 text-sm leading-6 text-slate-600 dark:text-slate-300">{review.comment}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Side rail: about + contact */}
        {hasRail && (
          <aside id="store-contact" className="min-w-0 scroll-mt-24 space-y-5 lg:sticky lg:top-24 lg:self-start">
            {hasAbout && (
              <div className="card p-5">
                <h3 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <span className="h-4 w-1 rounded-full bg-gradient-to-b from-ocean-500 to-aqua-500" />
                  {t('stores.about')}
                </h3>
                <p className="mt-3 break-words whitespace-pre-line text-sm leading-7 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                  {store.description}
                </p>
              </div>
            )}

            {hasContact && (
              <div className="card p-5">
                <h3 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <span className="h-4 w-1 rounded-full bg-gradient-to-b from-ocean-500 to-aqua-500" />
                  {t('stores.contact')}
                </h3>
                <div className="mt-3 space-y-2">
                  {store.phone && (
                    <a href={`tel:${store.phone}`} className={`${contactTile} hover:border-emerald-300 hover:text-emerald-700 dark:hover:border-emerald-500/30 dark:hover:text-emerald-300`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        <Phone className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('shell.phone')}</span>
                        <span className="block truncate" dir="ltr">{store.phone}</span>
                      </span>
                    </a>
                  )}
                  {store.whatsapp && (
                    <a href={waHref(store.whatsapp)} target="_blank" rel="noreferrer noopener" className={`${contactTile} hover:border-emerald-300 hover:text-emerald-700 dark:hover:border-emerald-500/30 dark:hover:text-emerald-300`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        <MessageCircle className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">WhatsApp</span>
                        <span className="block truncate" dir="ltr">{store.whatsapp}</span>
                      </span>
                    </a>
                  )}
                  {store.website && (
                    <a href={store.website} target="_blank" rel="noreferrer noopener" className={`${contactTile} hover:border-ocean-300 hover:text-ocean-800 dark:hover:border-aqua-500/30 dark:hover:text-aqua-300`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-400">
                        <Globe className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.website')}</span>
                        <span className="block truncate">{store.website.replace(/^https?:\/\//, '')}</span>
                      </span>
                    </a>
                  )}
                  {socialEntries.map(([key, url]) => (
                    <a key={key} href={url} target="_blank" rel="noreferrer noopener" className={`${contactTile} hover:border-ocean-300 hover:text-ocean-800 dark:hover:border-aqua-500/30 dark:hover:text-aqua-300`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-400">
                        {key === 'facebook' ? <Facebook className="h-4 w-4" /> : key === 'instagram' ? <Instagram className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.socials')}</span>
                        <span className="block truncate capitalize">{key}</span>
                      </span>
                    </a>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-foam-100 px-3 py-2.5 text-[11px] font-bold leading-5 text-ocean-800 dark:bg-white/5 dark:text-aqua-300">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                  {t('shell.trusted')}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
