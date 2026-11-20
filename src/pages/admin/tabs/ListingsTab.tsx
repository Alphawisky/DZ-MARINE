import { Calendar, Check, CheckCircle2, Eye, MapPin, Search, Ship, Star, Trash2, X } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, formatAdminDate, formatAdminMoney } from '@/components/admin/AdminUI';
import { useUi, localizeName } from '@/lib/i18n';
import { wilayaLabel } from '@/lib/types';
import { statusTone } from '../adminShared';
import type { AdminController } from '../useAdminController';

export default function ListingsTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, allListings, deleteListing, ensureTab, featDays, isTabLoading, listingSearch, listingStatus, moderate, openListingPreview, pendingListings, setFeatDays, setListingSearch, setListingStatus, setReviewInitialReject, setReviewListing, showSkeleton, toggleFeatured } = admin;
  const filteredAll = allListings.filter((listing) => {
    const needle = listingSearch.trim().toLowerCase();
    const matchesSearch = !needle
      || listing.title.toLowerCase().includes(needle)
      || listing.listing_number.toLowerCase().includes(needle)
      || (listing.profiles?.full_name ?? '').toLowerCase().includes(needle);
    const matchesStatus = listingStatus === 'all' || listing.status === listingStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.listings')}
        subtitle={t('admin.tab.listingsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('listings', true)}
        refreshing={isTabLoading}
        actions={(
          <label className="flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 text-[11px] font-bold text-[var(--admin-muted)]">
            {t('admin.duration')}
            <input
              type="number"
              min={1}
              max={90}
              value={featDays}
              onChange={(event) => setFeatDays(Number(event.target.value))}
              className="w-14 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-1.5 py-1 text-center text-xs font-extrabold text-[var(--admin-text)] outline-none"
            />
            {t('admin.daysShort')}
          </label>
        )}
      />

      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={5} />
      ) : (
        <>
          <AdminSection
            title={`${t('status.pending')} (${pendingListings.length})`}
            subtitle={t('admin.pendingReviewHint')}
            actions={<AdminBadge tone={pendingListings.length > 0 ? 'amber' : 'green'}>{pendingListings.length > 0 ? t('admin.waitingForAction') : t('admin.allClear')}</AdminBadge>}
            bodyClassName="p-4"
          >
            {pendingListings.length === 0 ? (
              <AdminEmptyState icon={CheckCircle2} title={t('admin.noPendingListings')} description={t('admin.noPendingListingsHint')} />
            ) : (
              <div className="space-y-3">
                {pendingListings.map((listing) => (
                  <div key={listing.id} className="flex flex-col gap-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5 sm:flex-row sm:items-center">
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-[var(--admin-panel-3)]">
                      {listing.listing_images?.[0] ? (
                        <img src={listing.listing_images[0].url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--admin-faint)]"><Ship className="h-6 w-6" /></div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => { setReviewInitialReject(false); setReviewListing(listing); }} className="text-start text-sm font-extrabold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                        {listing.title}
                      </button>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--admin-muted)]">
                        <span className="font-mono text-[10px]">{listing.listing_number}</span>
                        <span>·</span>
                        <span>{listing.profiles?.full_name ?? '—'}</span>
                        <span>·</span>
                        <span>{localizeName(listing.categories, lang) || '—'}</span>
                        <span>·</span>
                        <span>{formatAdminMoney(listing.price, t('common.dzd'))}</span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--admin-faint)]">
                        <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {wilayaLabel(listing.wilaya, lang)}</span>
                        <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatAdminDate(listing.created_at, lang)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => { setReviewInitialReject(false); setReviewListing(listing); }} className="btn-secondary !px-3 !py-2 text-xs">
                        <Eye className="h-3.5 w-3.5" /> {t('admin.review')}
                      </button>
                      <button type="button" onClick={() => void moderate(listing.id, 'approved')} className="btn-primary !px-3 !py-2 text-xs">
                        <Check className="h-3.5 w-3.5" /> {t('admin.approve')}
                      </button>
                      <button type="button" onClick={() => { setReviewInitialReject(true); setReviewListing(listing); }} className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-500 transition hover:bg-red-500/15 dark:text-red-300">
                        <X className="h-3.5 w-3.5" /> {t('admin.reject')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminSection>

          <AdminSection
            title={`${t('admin.allListings')} (${allListings.length})`}
            subtitle={t('admin.allListingsHint')}
            bodyClassName="p-0"
            actions={(
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
                  <input
                    value={listingSearch}
                    onChange={(event) => setListingSearch(event.target.value)}
                    placeholder={t('admin.searchListings')}
                    className="h-9 w-48 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
                  />
                </div>
                <select
                  value={listingStatus}
                  onChange={(event) => setListingStatus(event.target.value as typeof listingStatus)}
                  className="h-9 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
                  aria-label={t('admin.filterStatus')}
                >
                  <option value="all">{t('admin.allStatuses')}</option>
                  {(['approved', 'rejected', 'expired', 'draft'] as const).map((status) => (
                    <option key={status} value={status}>{t(`status.${status}`)}</option>
                  ))}
                </select>
              </div>
            )}
          >
            {filteredAll.length === 0 ? (
              <div className="p-5">
                <AdminEmptyState icon={Ship} title={t('admin.noListings')} description={t('admin.noListingsHint')} />
              </div>
            ) : (
              <div className="divide-y divide-[var(--admin-border)]">
                {filteredAll.map((listing) => (
                  <div key={listing.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => void openListingPreview(listing.id)} className="truncate text-start text-sm font-bold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                          {listing.title}
                        </button>
                        <AdminBadge tone={statusTone(listing.status)}>{t(`status.${listing.status}`)}</AdminBadge>
                        {listing.is_featured && <AdminBadge tone="gold"><Star className="h-2.5 w-2.5" /> {t('admin.featured')}</AdminBadge>}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--admin-muted)]">
                        <span className="font-mono">{listing.listing_number}</span>
                        <span>·</span>
                        <span>{listing.profiles?.full_name ?? '—'}</span>
                        <span>·</span>
                        <span>{formatAdminMoney(listing.price, t('common.dzd'))}</span>
                        <span>·</span>
                        <span>{listing.views} {t('dashboard.views')}</span>
                        <span>·</span>
                        <span>{formatAdminDate(listing.created_at, lang)}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <button type="button" onClick={() => void toggleFeatured(listing, !listing.is_featured)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                        <Star className={`h-3 w-3 ${listing.is_featured ? 'fill-current text-amber-500' : ''}`} />
                        {listing.is_featured ? t('admin.unfeatured') : t('admin.featured')}
                      </button>
                      <button type="button" onClick={() => void openListingPreview(listing.id)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                        <Eye className="h-3 w-3" /> {t('admin.view')}
                      </button>
                      <button type="button" onClick={() => void deleteListing(listing.id)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                        <Trash2 className="h-3 w-3" /> {t('admin.delete')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminSection>
        </>
      )}
    </div>
  );
}
