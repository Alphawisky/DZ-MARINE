import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Scale, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { wilayaLabel, type Listing } from '@/lib/types';
import { useCompare, MAX_COMPARE } from '@/lib/useCompare';
import { attachStores } from '@/lib/listingStores';

/**
 * Floating compare tray for /listings. Selection (max 3 ids) lives in
 * localStorage via useCompare; this component fetches the full rows
 * only while the comparison dialog is open. Only fields that exist
 * today are compared — no year/specs columns (phase 4).
 */
export default function CompareTray() {
  const { t, lang } = useUi();
  const { ids, count, remove, clear } = useCompare();
  const [open, setOpen] = useState(false);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    supabase
      .from('listings')
      .select('*, listing_images(*), categories(*), stores(id, name, slug, is_verified, logo_url)')
      .eq('status', 'approved')
      .in('id', ids)
      .then(async ({ data }) => {
        if (cancelled) return;
        const rows = await attachStores((data ?? []) as Listing[]);
        if (cancelled) return;
        // Keep the user's selection order.
        const byId = new Map(rows.map((row) => [row.id, row]));
        setListings(ids.map((id) => byId.get(id)).filter((row): row is Listing => Boolean(row)));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, ids]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  // Drop the dialog if the last item is removed.
  useEffect(() => {
    if (open && count === 0) setOpen(false);
  }, [open, count]);

  if (count === 0) return null;

  const rows: { label: string; render: (listing: Listing) => string }[] = [
    {
      label: t('listings.price'),
      render: (listing) => (listing.price != null ? `${Number(listing.price).toLocaleString()} ${t('common.dzd')}` : t('create.free')),
    },
    {
      label: t('listings.condition'),
      render: (listing) => (listing.condition === 'new' ? t('listings.new') : t('listings.used')),
    },
    {
      label: t('listings.wilaya'),
      render: (listing) => wilayaLabel(listing.wilaya, lang),
    },
    {
      label: t('listing.views'),
      render: (listing) => String(listing.views),
    },
    {
      label: t('listings.category'),
      render: (listing) => {
        const cat = listing.categories;
        if (!cat) return '—';
        return lang === 'ar' ? cat.name_ar : lang === 'fr' ? cat.name_fr : cat.name_en;
      },
    },
    {
      label: t('listing.seller'),
      render: (listing) => listing.stores?.name ?? `#${listing.listing_number}`,
    },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-primary fixed bottom-5 z-40 min-h-11 !rounded-full !px-5 shadow-pub-lg ltr:right-5 rtl:left-5"
      >
        <Scale className="h-4 w-4" />
        {t('v2.compare.title')}
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white/25 px-1 text-[11px] font-extrabold">
          {count}/{MAX_COMPARE}
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80]">
          <div
            className="absolute inset-0 animate-fade-in bg-ocean-950/55 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('v2.compare.title')}
            className="pub-drawer-in absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[1.75rem] border border-slate-200 bg-white p-4 pb-5 shadow-2xl sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(92vw,760px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.75rem] sm:p-6 dark:border-white/10 dark:bg-[#0b1118]"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-slate-200 sm:hidden dark:bg-white/10" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-800 dark:text-slate-100">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-50 text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
                  <Scale className="h-4 w-4" />
                </span>
                {t('v2.compare.title')}
                <span className="rounded-full bg-ocean-50 px-2 py-0.5 text-[10px] font-bold text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
                  {count}/{MAX_COMPARE}
                </span>
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={clear}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" /> {t('v2.compare.clear')}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="pub-icon-btn h-11 w-11"
                  aria-label={t('common.close')}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {loading ? (
              <div className="mt-5 space-y-2" aria-live="polite">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="skeleton h-12 !rounded-xl" />
                ))}
              </div>
            ) : listings.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('v2.compare.empty')}</p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-white/10">
                <table className="w-full min-w-[560px] border-collapse text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-white/5">
                      <th scope="col" className="w-28 p-3 text-start align-bottom text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {t('v2.compare.title')}
                      </th>
                      {listings.map((listing) => (
                        <th key={listing.id} scope="col" className="min-w-[170px] p-3 text-start align-top">
                          <div className="relative overflow-hidden rounded-xl bg-foam-100 dark:bg-white/5">
                            {listing.listing_images?.[0]?.url ? (
                              <img src={listing.listing_images[0].url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                            ) : (
                              <div className="aspect-[4/3] w-full bg-gradient-to-br from-ocean-50 to-aqua-50 dark:from-[#0a1620] dark:to-[#07201f]" />
                            )}
                            <button
                              type="button"
                              onClick={() => remove(listing.id)}
                              aria-label={`${t('v2.compare.remove')}: ${listing.title}`}
                              className="absolute top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-ocean-950/70 text-white backdrop-blur transition hover:bg-ocean-950 ltr:right-1.5 rtl:left-1.5"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          <Link
                            to={`/listings/${listing.id}`}
                            onClick={() => setOpen(false)}
                            className="mt-2 line-clamp-2 block text-[13px] font-bold leading-snug text-slate-800 transition hover:text-ocean-800 dark:text-slate-100 dark:hover:text-aqua-200"
                          >
                            {listing.title}
                          </Link>
                          <Link
                            to={`/listings/${listing.id}`}
                            onClick={() => setOpen(false)}
                            className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-ocean-700 transition hover:bg-ocean-50 dark:text-aqua-300 dark:hover:bg-aqua-500/10"
                          >
                            <Eye className="h-3.5 w-3.5" /> {t('v2.compare.viewListing')}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.label} className="border-b border-slate-100 last:border-0 dark:border-white/5">
                        <th scope="row" className="p-3 text-start align-top text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {row.label}
                        </th>
                        {listings.map((listing) => (
                          <td key={listing.id} className="p-3 align-top text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                            {row.render(listing)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
