import { BadgeCheck, Eye, MapPin, Search, ShieldCheck, Star, Store as StoreIcon } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSkeleton } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import { Link } from 'react-router-dom';
import { wilayaLabel } from '@/lib/types';
import type { AdminController } from '../useAdminController';

export default function StoresTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, ensureTab, featureStore, isTabLoading, setStoreSearch, showSkeleton, storeSearch, stores, toggleVerify } = admin;
  const needle = storeSearch.trim().toLowerCase();
  const filteredStores = stores.filter((store) => !needle || store.name.toLowerCase().includes(needle) || store.wilaya.toLowerCase().includes(needle));
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.stores')}
        subtitle={t('admin.tab.storesDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('stores', true)}
        refreshing={isTabLoading}
        actions={(
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
            <input
              value={storeSearch}
              onChange={(event) => setStoreSearch(event.target.value)}
              placeholder={t('admin.searchStores')}
              className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
            />
          </div>
        )}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={6} />
      ) : filteredStores.length === 0 ? (
        <AdminEmptyState icon={StoreIcon} title={t('admin.noStores')} description={t('admin.noStoresHint')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredStores.map((store) => (
            <div key={store.id} className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 shadow-[var(--admin-shadow)]">
              <div className="flex items-start gap-3">
                {store.logo_url ? (
                  <img src={store.logo_url} alt="" className="h-12 w-12 rounded-xl object-cover ring-1 ring-[var(--admin-border)]" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--admin-panel-3)] text-[var(--admin-accent)]"><StoreIcon className="h-5 w-5" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Link to={`/stores/${store.slug}`} className="truncate text-sm font-extrabold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">{store.name}</Link>
                    {store.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-[var(--admin-muted)]"><MapPin className="h-3 w-3" /> {wilayaLabel(store.wilaya, lang)}</p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-amber-500"><Star className="h-3 w-3 fill-current" /> {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {store.is_featured && <AdminBadge tone="gold">{t('admin.featured')}</AdminBadge>}
                  <AdminBadge tone={store.is_verified ? 'green' : 'slate'}>{store.is_verified ? t('admin.verified') : t('admin.unverified')}</AdminBadge>
                </div>
              </div>
              {store.description && <p className="mt-3 line-clamp-2 text-xs leading-5 text-[var(--admin-muted)]">{store.description}</p>}
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--admin-border)] pt-3">
                <button type="button" onClick={() => void toggleVerify(store)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                  <ShieldCheck className="h-3 w-3" /> {store.is_verified ? t('admin.unverify') : t('admin.verify')}
                </button>
                <button type="button" onClick={() => void featureStore(store, !store.is_featured)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                  <Star className={`h-3 w-3 ${store.is_featured ? 'fill-current text-amber-500' : ''}`} /> {store.is_featured ? t('admin.unfeatured') : t('admin.featured')}
                </button>
                <Link to={`/stores/${store.slug}`} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                  <Eye className="h-3 w-3" /> {t('admin.view')}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
