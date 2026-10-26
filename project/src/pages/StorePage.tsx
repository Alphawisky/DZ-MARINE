import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Facebook,
  Globe,
  Instagram,
  MapPin,
  MessageSquare,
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
import type { Listing, Store, StoreReview } from '@/lib/types';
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

export default function StorePage() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useUi();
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
        const now = new Date().toISOString();
        const [listRes, revRes] = await Promise.all([
          supabase
            .from('listings')
            .select('*, listing_images(*), categories(*)')
            .eq('store_id', s.id)
            .eq('status', 'approved')
            .gte('expires_at', now)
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
        <div className="h-48 animate-pulse bg-slate-200/80 dark:bg-white/5 sm:h-60" />
        <div className="container-page -mt-12">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-pub dark:border-white/10 dark:bg-[#0b1118] sm:p-6">
            <div className="flex gap-4">
              <div className="-mt-14 h-24 w-24 shrink-0 animate-pulse rounded-3xl border-4 border-white bg-slate-200 dark:border-[#0b1118] dark:bg-white/10" />
              <div className="flex-1 space-y-3 pt-2">
                <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-5 w-1/2 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
              </div>
            </div>
            <div className="mt-5 h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
          </div>
        </div>
        <div className="container-page mt-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <ListingCardSkeleton key={index} />)}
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
          <Link to="/stores" className="btn-primary mt-5">{t('stores.title')}</Link>
        </div>
      </div>
    );
  }

  const socialEntries = Object.entries(store.socials ?? {});
  const hasContact = Boolean(store.phone || store.website || socialEntries.length);
  const isOwner = profile?.id === store.owner_id;
  const roundedRating = Math.round(store.rating_avg);

  return (
    <div className="pb-12">
      <section className="relative h-44 overflow-hidden bg-gradient-to-br from-ocean-800 via-ocean-950 to-aqua-950 sm:h-56">
        <div className="absolute inset-0">
          {store.cover_url ? (
            <img src={store.cover_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/10" />
              <div className="absolute -left-10 -top-24 h-56 w-56 rounded-full bg-aqua-400/15 blur-3xl" />
              <StoreIcon className="absolute bottom-5 left-1/2 h-32 w-32 -translate-x-1/2 text-white/10" strokeWidth={0.8} />
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/90 via-ocean-950/30 to-ocean-950/20" />
        </div>
        <div className="container-page relative flex h-full items-start pt-4">
          <BackArrow showLabel className="!bg-white/95 !text-ocean-900 shadow-sm backdrop-blur hover:!bg-white dark:!bg-ocean-950/85 dark:!text-white" />
        </div>
      </section>

      <div className="container-page -mt-12 sm:-mt-16">
        <div className="relative rounded-3xl border border-slate-200/90 bg-white p-5 shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] sm:p-6">
          <div className={hasContact ? 'grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start' : 'min-w-0'}>
            <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
            {store.logo_url ? (
              <img
                src={store.logo_url}
                alt=""
                className="relative z-10 -mt-14 h-24 w-24 shrink-0 rounded-3xl border-4 border-white bg-white object-cover shadow-pub-lg dark:border-[#0b1118] dark:bg-[#0b1118]"
              />
            ) : (
              <span className="relative z-10 -mt-14 flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl border-4 border-white bg-ocean-700 text-white shadow-pub-lg dark:border-[#0b1118]">
                <StoreIcon className="h-10 w-10" />
              </span>
            )}

            <div className="min-w-0 flex-1 sm:pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {store.is_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {t('stores.verified')}
                  </span>
                )}
                {store.is_featured && (
                  <span className="badge-featured">
                    <Star className="h-3 w-3 fill-current" />
                    {t('listing.featuredBadge')}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-3">
                <h1 className="min-w-0 break-words text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                  {store.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleFollow}
                    disabled={!profile || isOwner}
                    className={`${following ? 'btn-secondary' : 'btn-primary'} !px-3.5 !py-2 disabled:cursor-not-allowed disabled:opacity-50`}
                    title={!profile ? t('auth.login') : undefined}
                  >
                    {following ? <UserMinus className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                    {following ? t('stores.unfollow') : t('stores.follow')}
                  </button>
                  {isOwner && (
                    <>
                      <Link to="/create-listing" className="btn-primary !px-3.5 !py-2">
                        <Plus className="h-4 w-4" />
                        {t('stores.addListing')}
                      </Link>
                      <Link to="/my-store" className="btn-secondary !py-2">{t('stores.editStore')}</Link>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1" title={store.rating_count > 0 ? undefined : t('stores.noReviews')}>
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-ocean-400 dark:text-aqua-500" />
                  {store.wilaya}
                  {store.commune ? ` — ${store.commune}` : ''}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-ocean-400 dark:text-aqua-500" />
                  {store.followers_count} {t('stores.followers')}
                </span>
              </div>

              {store.description && (
                <p className="mt-4 max-w-3xl break-words text-sm leading-7 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                  {store.description}
                </p>
              )}
            </div>
          </div>

          {hasContact && (
            <div className="rounded-2xl border border-slate-100 bg-foam-50/70 p-4 dark:border-white/5 dark:bg-white/[0.03]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.contact')}</p>
              <div className="mt-3 space-y-2">
                {store.phone && (
                  <a
                    href={`tel:${store.phone}`}
                    className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-emerald-500/30 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                  >
                    <Phone className="h-4 w-4 shrink-0 text-emerald-500" />
                    <span className="truncate" dir="ltr">{store.phone}</span>
                  </a>
                )}
                {store.website && (
                  <a
                    href={store.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-300"
                  >
                    <Globe className="h-4 w-4 shrink-0 text-ocean-500 dark:text-aqua-400" />
                    <span className="truncate">{store.website.replace(/^https?:\/\//, '')}</span>
                  </a>
                )}
                {socialEntries.map(([key, url]) => (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs font-semibold capitalize text-slate-700 transition hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-300"
                  >
                    {key === 'facebook' ? <Facebook className="h-4 w-4" /> : key === 'instagram' ? <Instagram className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                    <span className="truncate">{key}</span>
                  </a>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-[11px] font-semibold text-ocean-700 dark:bg-white/5 dark:text-aqua-300">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                {t('shell.trusted')}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      <div className="container-page mt-8">
        <div className="min-w-0">
          <section>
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
                <Link to="/listings" className="btn-secondary mt-4">{t('listings.title')}</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
              </div>
            )}
          </section>

          <section className="mt-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.reviews')}</h2>
              </div>
              {profile && !isOwner && (
                <button className="btn-secondary" onClick={() => setShowReviewForm((value) => !value)}>
                  <Star className="h-4 w-4" />
                  {t('stores.writeReview')}
                </button>
              )}
            </div>

            {showReviewForm && (
              <div className="card mb-4 space-y-3 p-5 animate-fade-in">
                <div>
                  <label className="label">{t('stores.yourRating')}</label>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setMyRating(n)} aria-label={`${n} stars`}>
                        <Star className={`h-7 w-7 transition ${n <= myRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`} />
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
                <button className="btn-primary" onClick={submitReview}>{t('stores.submitReview')}</button>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div className="card h-fit p-5">
                <p className="pub-eyebrow">{t('review.avg')}</p>
                <div className="mt-2 flex items-end gap-2">
                  <span className="text-4xl font-black leading-none text-slate-900 dark:text-white">
                    {store.rating_count > 0 ? store.rating_avg.toFixed(1) : '—'}
                  </span>
                  <span className="pb-0.5 text-xs font-semibold text-slate-400">/ 5</span>
                </div>
                <div className="mt-2"><Stars value={roundedRating} /></div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {store.rating_count} {t('stores.reviews')}
                </p>
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-foam-100 px-3 py-2 text-[11px] leading-5 text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                  {t('shell.trusted')}
                </div>
              </div>

              <div className="space-y-3">
                {reviews.length === 0 ? (
                  <div className="card flex flex-col items-center px-6 py-10 text-center">
                    <MessageSquare className="h-7 w-7 text-ocean-300 dark:text-aqua-500/60" />
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('stores.noReviews')}</p>
                  </div>
                ) : (
                  reviews.map((review) => (
                    <div key={review.id} className="card p-4">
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
                        <Stars value={review.rating} />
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

      </div>
    </div>
  );
}
