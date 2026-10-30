import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Eye, Phone, PlusCircle, Pencil, RefreshCw, Star, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import ListingPreviewModal from '@/components/ListingPreviewModal';
import { expirePromotions } from '@/lib/listingMaintenance';
import type { Listing, ListingPromotion, ListingPromotionConfig } from '@/lib/types';

const statusCls: Record<string, string> = {
  draft: 'badge-draft',
  pending: 'badge-pending',
  approved: 'badge-approved',
  rejected: 'badge-rejected',
  expired: 'badge-expired',
};

function remainingLabel(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export default function MyListings() {
  const { t } = useUi();
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState<Listing[]>([]);
  const [promotions, setPromotions] = useState<Record<string, ListingPromotion>>({});
  const [contacts, setContacts] = useState<Record<string, string>>({});
  const [promoConfig, setPromoConfig] = useState<ListingPromotionConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewId, setPreviewId] = useState<string | null>(searchParams.get('preview'));
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(Date.now());

  const previewParam = searchParams.get('preview');

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    await expirePromotions();
    const [listRes, promoRes, contactRes, settingsRes] = await Promise.all([
      supabase
        .from('listings')
        .select('*, listing_images(*), categories(*)')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('listing_promotions')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('user_contacts')
        .select('id, phone')
        .eq('user_id', profile.id),
      supabase
        .from('site_settings')
        .select('key, value')
        .in('key', ['listing_promotion', 'monetization']),
    ]);

    setListings((listRes.data ?? []) as Listing[]);

    const promotionMap: Record<string, ListingPromotion> = {};
    for (const promotion of (promoRes.data ?? []) as ListingPromotion[]) {
      if (promotion.status !== 'pending' && promotion.status !== 'active') continue;
      if (promotion.status === 'active' && promotion.ends_at && new Date(promotion.ends_at).getTime() <= Date.now()) continue;
      const existing = promotionMap[promotion.listing_id];
      if (!existing || (promotion.status === 'active' && existing.status === 'pending')) {
        promotionMap[promotion.listing_id] = promotion;
      }
    }
    setPromotions(promotionMap);

    const contactMap: Record<string, string> = {};
    for (const contact of contactRes.data ?? []) contactMap[contact.id] = contact.phone;
    setContacts(contactMap);

    const settings = (settingsRes.data ?? []) as { key: string; value: Record<string, unknown> }[];
    const promotionSetting = settings.find((row) => row.key === 'listing_promotion')?.value;
    const monetization = settings.find((row) => row.key === 'monetization')?.value;
    setPromoConfig({
      enabled: Boolean(promotionSetting?.enabled)
        && monetization?.featured_listings !== false
        && monetization?.payments !== false,
      price: Number(promotionSetting?.price ?? 0),
      currency: String(promotionSetting?.currency ?? 'DZD'),
      duration_days: Number(promotionSetting?.duration_days ?? 7),
    });

    setLoading(false);
  }, [profile]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (previewParam) setPreviewId(previewParam);
  }, [previewParam]);

  function closePreview() {
    setPreviewId(null);
    if (searchParams.has('preview')) {
      const next = new URLSearchParams(searchParams);
      next.delete('preview');
      setSearchParams(next, { replace: true });
    }
  }

  function refreshState(listing: Listing) {
    const featured = listing.is_featured
      && (!listing.featured_end || new Date(listing.featured_end).getTime() > now);
    const cooldown = featured ? 60 * 60 * 1000 : 6 * 60 * 60 * 1000;
    const nextRefresh = new Date(listing.refreshed_at).getTime() + cooldown;
    return {
      featured,
      nextRefresh,
      canRefresh: listing.status === 'approved'
        && new Date(listing.expires_at).getTime() > now
        && now >= nextRefresh,
    };
  }

  async function quickRefresh(listing: Listing) {
    setNotice(null);
    const { error } = await supabase.rpc('refresh_listing', { p_listing_id: listing.id });
    if (error) {
      setNotice({
        ok: false,
        text: error.message.includes('cooldown') ? t('listing.refreshCooldownError') : (error.message || t('common.error')),
      });
      return;
    }
    setNotice({ ok: true, text: t('listing.refreshed') });
    load();
  }

  async function remove(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    const { error } = await supabase.from('listings').delete().eq('id', id);
    if (error) {
      setNotice({ ok: false, text: error.message });
      return;
    }
    if (previewId === id) closePreview();
    setListings((current) => current.filter((listing) => listing.id !== id));
  }

  if (loading) {
    return (
      <div className="space-y-4 py-10">
        <div className="skeleton h-8 w-52" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton h-24 w-full" />
        ))}
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }

  if (listings.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-4 p-12 text-center">
        <p className="text-slate-500 dark:text-slate-400">{t('listings.noResults')}</p>
        <Link to="/create-listing" className="btn-primary">
          <PlusCircle className="h-4 w-4" /> {t('nav.addListing')}
        </Link>
      </div>
    );
  }

  const selected = previewId ? listings.find((listing) => listing.id === previewId) ?? null : null;

  return (
    <div className="space-y-3">
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm ${
          notice.ok
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
            : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
        }`}>
          {notice.text}
        </div>
      )}

      {listings.map((listing) => {
        const promotion = promotions[listing.id];
        const refresh = refreshState(listing);
        return (
          <div
            key={listing.id}
            role="button"
            tabIndex={0}
            onClick={() => setPreviewId(listing.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setPreviewId(listing.id);
              }
            }}
            className="card flex cursor-pointer flex-col gap-4 p-4 transition hover:border-navy-300 hover:shadow-lift focus:outline-none focus:ring-2 focus:ring-navy-500/30 sm:flex-row sm:items-center dark:hover:border-navy-700"
          >
            <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
              {listing.listing_images?.[0] ? (
                <img src={listing.listing_images[0].url} alt="" className="h-full w-full object-cover" />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{listing.title}</span>
                <span className={statusCls[listing.status] ?? 'badge-neutral'}>{t(`status.${listing.status}`)}</span>
                {refresh.featured && (
                  <span className="badge-featured"><Star className="h-3 w-3 fill-current" /> {t('listing.featuredBadge')}</span>
                )}
                {promotion?.status === 'pending' && (
                  <span className="badge-pending">{t('listing.promotionPending')}</span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {listing.views} {t('dashboard.views')}</span>
                <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {listing.phone_clicks} {t('dashboard.clicks')}</span>
                <span className="font-mono">{listing.listing_number}</span>
                {listing.status === 'approved' && (
                  <span className={`flex items-center gap-1 ${refresh.canRefresh ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                    <Clock className="h-3.5 w-3.5" />
                    {refresh.canRefresh
                      ? t('dashboard.refresh')
                      : `${t('listing.refreshAfter')} ${remainingLabel(refresh.nextRefresh - now)}`}
                  </span>
                )}
                {listing.status === 'rejected' && listing.rejection_reason && (
                  <span className="text-red-500">{listing.rejection_reason}</span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 gap-1.5" onClick={(event) => event.stopPropagation()}>
              <button
                type="button"
                onClick={() => setPreviewId(listing.id)}
                title={t('dashboard.preview')}
                className="btn-secondary !p-2.5"
              >
                <Eye className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => quickRefresh(listing)}
                disabled={!refresh.canRefresh}
                title={refresh.canRefresh ? t('dashboard.refresh') : `${t('listing.refreshAfter')} ${remainingLabel(refresh.nextRefresh - now)}`}
                className="btn-secondary !p-2.5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <Link
                to={`/listings/${listing.id}/edit`}
                onClick={(event) => event.stopPropagation()}
                title={t('dashboard.edit')}
                className="btn-secondary !p-2.5"
              >
                <Pencil className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => remove(listing.id)}
                title={t('dashboard.delete')}
                className="btn-secondary !p-2.5 text-red-500 hover:!bg-red-50 dark:hover:!bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}

      {selected && (
        <ListingPreviewModal
          listing={selected}
          promotion={promotions[selected.id]}
          contactPhone={selected.contact_id ? contacts[selected.contact_id] : null}
          promoConfig={promoConfig}
          onClose={closePreview}
          onChanged={load}
        />
      )}
    </div>
  );
}
