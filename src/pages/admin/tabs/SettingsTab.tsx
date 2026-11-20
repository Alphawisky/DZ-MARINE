import { Check, ShieldCheck } from 'lucide-react';
import { AdminPageHeader, AdminSection, AdminSkeleton, AdminSpinner, AdminToggle } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { AdminController } from '../useAdminController';

export default function SettingsTab({ admin }: { admin: AdminController }) {
  const { t } = useUi();
  const { activeMeta, ensureTab, isTabLoading, monetization, promotionSettings, savePromotionSettings, savingPromotionSettings, setPromotionSettings, showSkeleton, summary, toggleMonetization } = admin;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.settings')}
        subtitle={t('admin.tab.settingsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('settings', true)}
        refreshing={isTabLoading}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={4} rows={3} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <AdminSection title={t('monetize.plans')} subtitle={t('admin.monetizationHint')}>
            <div className="space-y-2.5">
              {[
                { key: 'subscriptions', label: t('monetize.plans') },
                { key: 'featured_listings', label: `${t('admin.featured')} — ${t('listings.title')}` },
                { key: 'featured_stores', label: `${t('admin.featured')} — ${t('admin.stores')}` },
                { key: 'payments', label: t('admin.payments') },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 py-3">
                  <span className="text-xs font-bold text-[var(--admin-text)]">{row.label}</span>
                  <AdminToggle checked={Boolean(monetization[row.key])} onChange={() => void toggleMonetization(row.key)} label={row.label} />
                </div>
              ))}
            </div>
          </AdminSection>

          <AdminSection title={t('admin.promotionSettings')} subtitle={t('admin.promotionSettingsHint')}>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 py-3">
              <span className="text-xs font-bold text-[var(--admin-text)]">{t('admin.promotionEnabled')}</span>
              <AdminToggle checked={promotionSettings.enabled} onChange={() => setPromotionSettings({ ...promotionSettings, enabled: !promotionSettings.enabled })} label={t('admin.promotionEnabled')} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">{t('admin.promotionPrice')}</label>
                <input className="input" type="number" min={0} step="0.01" value={promotionSettings.price} onChange={(event) => setPromotionSettings({ ...promotionSettings, price: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.promotionCurrency')}</label>
                <input className="input" value={promotionSettings.currency} onChange={(event) => setPromotionSettings({ ...promotionSettings, currency: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.promotionDuration')}</label>
                <input className="input" type="number" min={1} value={promotionSettings.duration_days} onChange={(event) => setPromotionSettings({ ...promotionSettings, duration_days: event.target.value })} />
              </div>
            </div>
            <button type="button" onClick={() => void savePromotionSettings()} disabled={savingPromotionSettings} className="btn-primary mt-4">
              {savingPromotionSettings ? <AdminSpinner /> : <Check className="h-4 w-4" />}
              {t('admin.savePromotion')}
            </button>
            <p className="mt-3 text-[10px] leading-5 text-[var(--admin-muted)]">{t('listing.promotionPaymentHint')}</p>
          </AdminSection>

          <AdminSection title={t('admin.systemInfo')} subtitle={t('admin.systemInfoHint')} className="xl:col-span-2">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.users')}</p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.users ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.totalListings')}</p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.listings_total ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.stores')}</p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.stores ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{t('admin.admins')}</p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--admin-text)]">{summary?.admins ?? '—'}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> {t('admin.ownerProtectionActive')}
            </div>
          </AdminSection>
        </div>
      )}
    </div>
  );
}
