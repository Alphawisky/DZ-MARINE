import { useEffect, useState } from 'react';
import {
  Calendar, Check, ChevronLeft, ChevronRight, Eye, Loader2, MapPin, Phone, ShieldCheck, Store as StoreIcon, User, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { wilayaLabel, type Listing } from '@/lib/types';
import BackArrow from '@/components/BackArrow';

type Props = {
  listing: Listing;
  onClose: () => void;
  onModerated: (status: 'approved' | 'rejected', reason?: string) => void;
  initialReject?: boolean;
};

export default function AdminListingReviewModal({ listing, onClose, onModerated, initialReject = false }: Props) {
  const { t, lang } = useUi();
  const [activeImg, setActiveImg] = useState(0);
  const [reason, setReason] = useState('');
  const [showReject, setShowReject] = useState(initialReject);
  const [saving, setSaving] = useState<'approved' | 'rejected' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);

  const images = (listing.listing_images ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((image) => image.url);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    setShowReject(initialReject);
    setReason('');
    setError(null);
  }, [initialReject, listing.id]);

  useEffect(() => {
    let cancelled = false;
    if (!listing.contact_id) {
      setPhone(null);
      return;
    }
    setPhoneLoading(true);
    supabase
      .from('user_contacts')
      .select('phone')
      .eq('id', listing.contact_id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setPhone(data?.phone ?? null);
        setPhoneLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listing.contact_id]);

  async function moderate(status: 'approved' | 'rejected') {
    if (status === 'rejected' && !reason.trim()) {
      setError(t('admin.reasonRequired'));
      return;
    }
    setSaving(status);
    setError(null);
    const { error: updateError } = await supabase
      .from('listings')
      .update({
        status,
        rejection_reason: status === 'rejected' ? reason.trim() : null,
        ...(status === 'approved' ? { refreshed_at: new Date().toISOString() } : {}),
      })
      .eq('id', listing.id);
    setSaving(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    onModerated(status, status === 'rejected' ? reason.trim() : undefined);
  }

  const categoryName = lang === 'ar'
    ? listing.categories?.name_ar
    : lang === 'fr'
      ? listing.categories?.name_fr
      : listing.categories?.name_en;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={listing.status === 'pending' ? t('admin.reviewListing') : t('admin.previewListing')}
    >
      <div
        className="card flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden !rounded-2xl animate-fade-in"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-navy-800">
          <div className="flex min-w-0 items-start gap-2">
            <BackArrow onClick={onClose} />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-500 dark:text-navy-300">
                <ShieldCheck className="h-4 w-4" />
                {listing.status === 'pending' ? t('admin.reviewListing') : t('admin.previewListing')}
              </p>
              <h2 className="mt-1 truncate text-xl font-bold text-slate-900 dark:text-white">{listing.title}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className={`badge-${listing.status}`}>{t(`status.${listing.status}`)}</span>
                <span>{t('listing.number')}: <b className="font-mono">{listing.listing_number}</b></span>
                <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {listing.views}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-navy-800"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-3">
            <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-100 dark:bg-navy-900">
              {images.length > 0 ? (
                <img src={images[activeImg]} alt={listing.title} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-slate-300 dark:text-slate-600">
                  <StoreIcon className="h-12 w-12" />
                </div>
              )}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImg((activeImg - 1 + images.length) % images.length)}
                    className="absolute top-1/2 ltr:left-2 rtl:right-2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow dark:bg-slate-900/80"
                    aria-label="previous"
                  >
                    <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImg((activeImg + 1) % images.length)}
                    className="absolute top-1/2 ltr:right-2 rtl:left-2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow dark:bg-slate-900/80"
                    aria-label="next"
                  >
                    <ChevronRight className="h-5 w-5 rtl:rotate-180" />
                  </button>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={`${image}-${index}`}
                    onClick={() => setActiveImg(index)}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${
                      index === activeImg ? 'border-navy-500' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={image} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-800 dark:text-slate-100">{t('create.field.desc')}</h3>
              <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
                {listing.description}
              </p>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-xl border border-slate-200 p-4 dark:border-navy-800">
              <p className="text-2xl font-extrabold text-navy-700 dark:text-navy-300">
                {listing.price != null ? `${Number(listing.price).toLocaleString()} ${t('common.dzd')}` : t('create.free')}
              </p>
              {listing.negotiable && (
                <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">{t('listing.negotiable')}</p>
              )}
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-[11px] text-slate-400">{t('admin.location')}</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-200">
                      {wilayaLabel(listing.wilaya, lang)}{listing.commune ? ` — ${listing.commune}` : ''}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <StoreIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-[11px] text-slate-400">{t('admin.category')}</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-200">{categoryName ?? '—'}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-[11px] text-slate-400">{t('admin.condition')}</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-200">{t(`listings.${listing.condition}`)}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-[11px] text-slate-400">{t('listing.postedOn')}</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-200">
                      {new Date(listing.created_at).toLocaleString()}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-navy-800">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <User className="h-4 w-4" /> {t('admin.seller')}
              </h3>
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {listing.stores?.name ?? listing.profiles?.full_name ?? '—'}
              </p>
              {listing.stores && (
                <p className="mt-0.5 text-xs text-slate-400">{t('listing.soldByStore')}</p>
              )}
              <p className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300" dir="ltr">
                <Phone className="h-4 w-4 text-slate-400" />
                {phoneLoading ? t('common.loading') : (phone ?? '—')}
              </p>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs leading-6 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              {t('admin.reviewOnlyNote')}
            </div>

            {listing.status === 'pending' && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-navy-800">
                {showReject && (
                  <div className="mb-3">
                    <label className="label" htmlFor="rejection-reason">
                      {t('admin.rejectionReason')}
                    </label>
                    <textarea
                      id="rejection-reason"
                      className="input min-h-24"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder={t('admin.reasonHint')}
                    />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {!showReject ? (
                    <button
                      type="button"
                      onClick={() => setShowReject(true)}
                      className="btn-danger !py-2"
                    >
                      <X className="h-4 w-4" /> {t('admin.reject')}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => moderate('rejected')}
                        disabled={saving !== null}
                        className="btn-danger !py-2"
                      >
                        {saving === 'rejected' ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                        {t('admin.confirmReject')}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowReject(false); setError(null); }}
                        className="btn-secondary !py-2"
                      >
                        {t('common.cancel')}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => moderate('approved')}
                    disabled={saving !== null}
                    className="btn-primary !py-2"
                  >
                    {saving === 'approved' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {t('admin.approve')}
                  </button>
                </div>
                {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
