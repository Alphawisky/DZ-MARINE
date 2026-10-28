import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar, CreditCard, Eye, Loader2, MapPin, Pencil, Phone, RefreshCw,
  Send, ShieldCheck, Star, Tag, Trash2, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { wilayaLabel, type Listing, ListingPromotion, ListingPromotionConfig } from '@/lib/types';
import BackArrow from '@/components/BackArrow';
import PaymentProofUploader from '@/components/PaymentProofUploader';

type Props = {
  listing: Listing;
  promotion?: ListingPromotion | null;
  contactPhone?: string | null;
  promoConfig: ListingPromotionConfig | null;
  onClose: () => void;
  onChanged: () => void;
};

type Notice = { ok: boolean; text: string };

function localeFor(lang: string) {
  return lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-DZ';
}

function remainingLabel(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export default function ListingPreviewModal({
  listing, promotion, contactPhone, promoConfig, onClose, onChanged,
}: Props) {
  const { t, lang } = useUi();
  const [activeImage, setActiveImage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [showPromotion, setShowPromotion] = useState(false);
  const [requestedPaymentId, setRequestedPaymentId] = useState<string | null>(null);
  const [method, setMethod] = useState<'ccp' | 'baridimob' | 'cash' | 'bank_transfer'>('ccp');
  const [reference, setReference] = useState('');
  const [now, setNow] = useState(Date.now());

  const images = useMemo(
    () => (listing.listing_images ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((image) => image.url),
    [listing.listing_images],
  );

  const featuredActive = listing.is_featured
    && (!listing.featured_end || new Date(listing.featured_end).getTime() > now);
  const isApproved = listing.status === 'approved';
  const isExpired = new Date(listing.expires_at).getTime() <= now;
  const cooldownMs = featuredActive ? 60 * 60 * 1000 : 6 * 60 * 60 * 1000;
  const nextRefresh = new Date(listing.refreshed_at).getTime() + cooldownMs;
  const canRefresh = isApproved && !isExpired && now >= nextRefresh;
  const promotionIsOpen = Boolean(requestedPaymentId)
    || promotion?.status === 'pending'
    || promotion?.status === 'active';

  useEffect(() => {
    setActiveImage(0);
    setNotice(null);
    setShowPromotion(false);
    setRequestedPaymentId(null);
    setMethod('ccp');
    setReference('');
  }, [listing.id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  function friendlyError(message: string) {
    if (message.includes('Refresh cooldown') || message.includes('too early')) return t('listing.refreshCooldownError');
    if (message.includes('Only active listings can be refreshed')) return t('listing.promotionOnlyApproved');
    if (message.includes('promotion already exists') || message.includes('already featured')) return t('listing.promotionExists');
    if (message.includes('Only active listings can be promoted')) return t('listing.promotionOnlyApproved');
    if (message.includes('promotions are disabled') || message.includes('promotion payments are disabled')) return t('listing.promotionDisabled');
    if (message.includes('price is not configured')) return t('listing.promotionPriceMissing');
    if (message.includes('Store subscription required')) return t('monetize.storeRequired');
    return message || t('common.error');
  }

  async function publish() {
    setBusy('publish');
    setNotice(null);
    const { error } = await supabase.rpc('publish_listing', { p_listing_id: listing.id });
    setBusy(null);
    if (error) {
      setNotice({ ok: false, text: friendlyError(error.message) });
      return;
    }
    setNotice({ ok: true, text: t('listing.published') });
    onChanged();
  }

  async function refresh() {
    setBusy('refresh');
    setNotice(null);
    const { error } = await supabase.rpc('refresh_listing', { p_listing_id: listing.id });
    setBusy(null);
    if (error) {
      setNotice({ ok: false, text: friendlyError(error.message) });
      return;
    }
    setNotice({ ok: true, text: t('listing.refreshed') });
    onChanged();
  }

  async function remove() {
    if (!window.confirm(t('common.confirmDelete'))) return;
    setBusy('delete');
    setNotice(null);
    const { error } = await supabase.from('listings').delete().eq('id', listing.id);
    setBusy(null);
    if (error) {
      setNotice({ ok: false, text: friendlyError(error.message) });
      return;
    }
    onClose();
    onChanged();
  }

  async function requestPromotion() {
    if (!promoConfig?.enabled) {
      setNotice({ ok: false, text: t('listing.promotionDisabled') });
      return;
    }
    if (promoConfig.price <= 0) {
      setNotice({ ok: false, text: t('listing.promotionPriceMissing') });
      return;
    }
    setBusy('promote');
    setNotice(null);
    const { data, error } = await supabase.rpc('create_listing_promotion', {
      p_listing_id: listing.id,
      p_method: method,
      p_reference: reference.trim() || null,
    });
    setBusy(null);
    if (error) {
      setNotice({ ok: false, text: friendlyError(error.message) });
      return;
    }
    const paymentId = (data as { payment_id?: string } | null)?.payment_id ?? null;
    setRequestedPaymentId(paymentId);
    setShowPromotion(false);
    setNotice({ ok: true, text: t('listing.promotionRequested') });
    onChanged();
  }

  const categoryName = listing.categories
    ? (lang === 'ar' ? listing.categories.name_ar : lang === 'fr' ? listing.categories.name_fr : listing.categories.name_en)
    : '—';

  return (
    <div className="pub-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 animate-fade-in sm:p-6" role="dialog" aria-modal="true">
      <div className="pub-modal-in max-h-[93vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-navy-950">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-navy-800 dark:bg-navy-950/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <BackArrow onClick={onClose} />
            <span className="badge bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">{t('listing.preview')}</span>
            <span className={`badge-${listing.status}`}>{t(`status.${listing.status}`)}</span>
            {featuredActive && <span className="badge-featured"><Star className="h-3 w-3 fill-current" /> {t('listing.featuredBadge')}</span>}
          </div>
          <button type="button" onClick={onClose} className="btn-secondary !p-2" aria-label={t('common.close')}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {notice && (
            <div className={`mb-4 rounded-xl px-4 py-3 text-sm ${
              notice.ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
            }`}>
              {notice.text}
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
            <div className="space-y-4">
              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-navy-800">
                <div className="relative aspect-video bg-slate-100 dark:bg-slate-800">
                  {images.length > 0 ? (
                    <img src={images[activeImage]} alt={listing.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-300 dark:text-slate-600">
                      <Eye className="h-10 w-10" />
                    </div>
                  )}
                  {featuredActive && (
                    <span className="badge-featured absolute top-3 ltr:left-3 rtl:right-3">
                      <Star className="h-3 w-3 fill-current" /> {t('listing.featuredBadge')}
                    </span>
                  )}
                </div>
                {images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto p-2.5">
                    {images.map((image, index) => (
                      <button
                        key={image}
                        type="button"
                        onClick={() => setActiveImage(index)}
                        className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                          index === activeImage ? 'border-navy-500' : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={image} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">{listing.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{listing.listing_number}</span>
                  <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {new Date(listing.created_at).toLocaleDateString(localeFor(lang))}</span>
                  <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {wilayaLabel(listing.wilaya, lang)}{listing.commune ? ` — ${listing.commune}` : ''}</span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {listing.description || '—'}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="flex items-start gap-2 font-semibold">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  {t('listing.previewNote')}
                </p>
                <p className="mt-1.5 text-xs opacity-80">{t('listing.previewHint')}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="card p-5">
                <p className="text-2xl font-extrabold text-navy-700 dark:text-navy-400">
                  {listing.price != null ? `${Number(listing.price).toLocaleString()} ${t('common.dzd')}` : t('create.free')}
                </p>
                {listing.negotiable && <p className="mt-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">{t('listing.negotiable')}</p>}

                <dl className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-3"><dt>{t('listings.condition')}</dt><dd className="font-semibold">{listing.condition === 'new' ? t('listings.new') : t('listings.used')}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt>{t('listings.category')}</dt><dd className="font-semibold">{categoryName}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt>{t('listing.lastRefresh')}</dt><dd className="font-semibold">{new Date(listing.refreshed_at).toLocaleString(localeFor(lang))}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt>{t('listing.activeUntil')}</dt><dd className="font-semibold">{new Date(listing.expires_at).toLocaleDateString(localeFor(lang))}</dd></div>
                  {featuredActive && listing.featured_end && (
                    <div className="flex items-center justify-between gap-3 text-amber-600 dark:text-amber-300">
                      <dt>{t('listing.promotionUntil')}</dt><dd className="font-semibold">{new Date(listing.featured_end).toLocaleDateString(localeFor(lang))}</dd>
                    </div>
                  )}
                  {contactPhone && (
                    <div className="flex items-center justify-between gap-3"><dt>{t('listing.phone')}</dt><dd className="font-semibold" dir="ltr">{contactPhone}</dd></div>
                  )}
                </dl>

                <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-navy-800 dark:text-slate-400">
                  <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {listing.views} {t('dashboard.views')}</span>
                  <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {listing.phone_clicks} {t('dashboard.clicks')}</span>
                </div>
              </div>

              {listing.status === 'rejected' && listing.rejection_reason && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  {listing.rejection_reason}
                </div>
              )}

              {promotionIsOpen && (
                <div className={`rounded-xl border p-4 text-sm ${
                  promotion?.status === 'active'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
                    : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200'
                }`}>
                  <p className="flex items-center gap-2 font-semibold">
                    <Star className="h-4 w-4" />
                    {promotion?.status === 'active' ? t('listing.promotionActive') : t('listing.promotionPending')}
                  </p>
                  {promotion?.status === 'active' && promotion.ends_at && (
                    <p className="mt-1 text-xs">{t('listing.promotionUntil')} {new Date(promotion.ends_at).toLocaleDateString(localeFor(lang))}</p>
                  )}
                  {promotion?.status !== 'active' && (requestedPaymentId || promotion?.payment_id) && (
                    <div className="mt-3">
                      <PaymentProofUploader
                        paymentId={(requestedPaymentId ?? promotion?.payment_id)!}
                        onUploaded={onChanged}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {(listing.status === 'draft' || listing.status === 'rejected') && (
                  <button type="button" onClick={publish} disabled={busy !== null} className="btn-primary w-full">
                    {busy === 'publish' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {busy === 'publish' ? t('listing.publishing') : t('listing.publish')}
                  </button>
                )}

                {listing.status === 'pending' && (
                  <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                    {t('listing.awaitingReview')}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/listings/${listing.id}?preview=1`}
                    className="btn-secondary"
                  >
                    <Eye className="h-4 w-4" /> {t('listing.fullPreview')}
                  </Link>
                  <Link to={`/listings/${listing.id}/edit`} className="btn-secondary">
                    <Pencil className="h-4 w-4" /> {t('listing.editListing')}
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={refresh}
                  disabled={!canRefresh || busy !== null}
                  className="btn-secondary w-full disabled:cursor-not-allowed disabled:opacity-50"
                  title={canRefresh ? t('listing.refresh') : `${t('listing.refreshAfter')} ${remainingLabel(nextRefresh - now)}`}
                >
                  {busy === 'refresh' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  {canRefresh ? t('listing.refresh') : `${t('listing.refreshAfter')} ${remainingLabel(nextRefresh - now)}`}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  {featuredActive ? t('listing.refreshHintFeatured') : t('listing.refreshHintNormal')}
                </p>

                {isApproved && !promotionIsOpen && (
                  <button
                    type="button"
                    onClick={() => setShowPromotion((value) => !value)}
                    disabled={!promoConfig || !promoConfig.enabled || promoConfig.price <= 0 || busy !== null}
                    className="btn-secondary w-full text-amber-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-amber-300"
                  >
                    <Star className="h-4 w-4" /> {t('listing.promote')}
                  </button>
                )}
                {!isApproved && (
                  <p className="text-center text-[11px] text-slate-400">{t('listing.promotionOnlyApproved')}</p>
                )}

                {showPromotion && promoConfig && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <p className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-200">
                      <Star className="h-4 w-4" /> {t('listing.promoteTitle')}
                    </p>
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t('listing.promoteDesc')}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-amber-800 dark:text-amber-200">
                      <div className="rounded-lg bg-white/70 p-2 dark:bg-navy-950/30">
                        <span className="block text-[10px] opacity-70">{t('listing.promotePrice')}</span>
                        <b>{Number(promoConfig.price).toLocaleString()} {promoConfig.currency}</b>
                      </div>
                      <div className="rounded-lg bg-white/70 p-2 dark:bg-navy-950/30">
                        <span className="block text-[10px] opacity-70">{t('listing.promoteDuration')}</span>
                        <b>{promoConfig.duration_days} {t('listing.days')}</b>
                      </div>
                    </div>
                    <label className="label mt-3 !text-amber-900 dark:!text-amber-200">{t('listing.paymentMethod')}</label>
                    <select className="input" value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
                      {(['ccp', 'baridimob', 'cash', 'bank_transfer'] as const).map((item) => (
                        <option key={item} value={item}>{t(`payment.${item}`)}</option>
                      ))}
                    </select>
                    <input
                      className="input mt-2"
                      placeholder={t('listing.paymentReference')}
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                    />
                    <button type="button" onClick={requestPromotion} disabled={busy !== null} className="btn-primary mt-3 w-full">
                      {busy === 'promote' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                      {t('listing.requestPromotion')}
                    </button>
                    <p className="mt-2 text-center text-[10px] text-amber-700 dark:text-amber-300">{t('listing.promotionPaymentHint')}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={remove}
                  disabled={busy !== null}
                  className="btn-secondary w-full text-red-500 hover:!bg-red-50 dark:hover:!bg-red-500/10"
                >
                  {busy === 'delete' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  {t('dashboard.delete')}
                </button>
              </div>

              {listing.status === 'approved' && (
                <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-navy-900/60 dark:text-slate-400">
                  <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {t('listing.publishHint')}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
