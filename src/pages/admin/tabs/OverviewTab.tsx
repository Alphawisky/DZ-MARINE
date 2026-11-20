import { Activity, ArrowUpRight, CreditCard, Flag, History, Inbox, Lock, Ship, Store as StoreIcon, TrendingUp, Users, Wallet } from 'lucide-react';
import { AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, AdminStatCard, formatAdminDate, formatAdminMoney } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import { Link } from 'react-router-dom';
import type { AdminTab } from '@/lib/adminTabs';
import { GrowthChart } from '../AdminCharts';
import type { AdminController } from '../useAdminController';

export default function OverviewTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, allowedTabs, analytics, ensureTab, goToTab, isTabLoading, logs, profile, showSkeleton, summary } = admin;
  const data = summary;
  const welcomeName = profile?.full_name || (lang === 'ar' ? 'مدير المنصة' : 'Platform Admin');
  const quickActions = [
    { label: t('admin.reviewListings'), icon: Ship, target: 'listings' as AdminTab, tone: 'blue' },
    { label: t('admin.manageReports'), icon: Flag, target: 'reports' as AdminTab, tone: 'red' },
    { label: t('admin.managePayments'), icon: CreditCard, target: 'payments' as AdminTab, tone: 'amber' },
    { label: t('admin.manageUsers'), icon: Users, target: 'users' as AdminTab, tone: 'blue' },
    { label: t('admin.viewStats'), icon: TrendingUp, target: 'stats' as AdminTab, tone: 'green' },
    { label: t('admin.settings'), icon: Lock, target: 'settings' as AdminTab, tone: 'slate' },
  ].filter((item) => allowedTabs.includes(item.target));

  return (
    <div className="admin-overview-reference space-y-4">
      <section className="admin-welcome-banner relative isolate flex min-h-[116px] items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[var(--admin-border)] px-5 py-4 shadow-[var(--admin-shadow)]">
        <div className="relative z-10 min-w-0 max-w-[78%]">
          <p className="text-lg font-extrabold text-white sm:text-xl">
            {lang === 'ar' ? <>مرحباً بك، {welcomeName} 👋</> : lang === 'fr' ? <>Bienvenue, {welcomeName} 👋</> : <>Welcome, {welcomeName} 👋</>}
          </p>
          <p className="mt-1 text-xs font-medium text-white/80 sm:text-sm">
            {lang === 'ar' ? 'مركز إدارة منصة DZ MARINE' : lang === 'fr' ? 'Centre de gestion DZ MARINE' : 'DZ MARINE platform control center'}
          </p>
          <span className="mt-2 inline-flex rounded-full bg-amber-300 px-3 py-1 text-[10px] font-extrabold text-slate-900">
            {lang === 'ar' ? 'مالك المنصة' : lang === 'fr' ? 'Propriétaire' : 'Platform owner'}
          </span>
        </div>
        <div className="relative z-10 hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/10 text-white sm:flex">
          <Ship className="h-9 w-9" />
        </div>
      </section>

      <AdminPageHeader
        title={t('admin.overview')}
        subtitle={t('admin.tab.overviewDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('overview', true)}
        refreshing={isTabLoading}
        actions={(
          <Link to="/" className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 text-[11px] font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-text)]">
            <ArrowUpRight className="h-3.5 w-3.5" /> {t('admin.viewPlatform')}
          </Link>
        )}
      />

      {showSkeleton || !data ? (
        <AdminSkeleton cards={4} rows={3} />
      ) : (
        <>
          <div className="admin-overview-stats grid grid-cols-2 gap-3">
            <AdminStatCard label={t('admin.users')} value={data.users} hint={`${data.verified_users} ${t('admin.verified')}`} icon={Users} tone="blue" onClick={() => goToTab('users')} />
            <AdminStatCard label={t('admin.totalListings')} value={data.listings_total} hint={`${data.approved} ${t('status.approved')}`} icon={Ship} tone="blue" onClick={() => goToTab('listings')} />
            <AdminStatCard label={t('admin.stores')} value={data.stores} hint={`${data.verified_stores} ${t('admin.verified')}`} icon={StoreIcon} tone="purple" onClick={() => goToTab('stores')} />
            <AdminStatCard label={t('admin.paidRevenue')} value={formatAdminMoney(data.paid_revenue)} hint={`${data.pending_payments} ${t('payment.pending')}`} icon={Wallet} tone="amber" onClick={() => goToTab('payments')} />
          </div>

          <AdminSection
            title={t('admin.analyticsGrowth')}
            subtitle={t('admin.analyticsGrowthHint')}
            bodyClassName="p-3 sm:p-4"
            actions={(
              <button type="button" onClick={() => goToTab('stats')} className="text-[10px] font-extrabold text-[var(--admin-accent)] hover:underline">
                {t('admin.viewStats')}
              </button>
            )}
          >
            {analytics ? <GrowthChart data={analytics} /> : <p className="py-8 text-center text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>}
          </AdminSection>

          <AdminSection title={t('admin.quickActions')} subtitle={t('admin.quickActionsHint')} bodyClassName="p-3 sm:p-4">
            <div className="grid grid-cols-3 gap-2">
              {quickActions.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.target}
                    type="button"
                    onClick={() => goToTab(item.target)}
                    className="admin-quick-action group flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-2 text-center transition hover:-translate-y-0.5 hover:border-[var(--admin-accent)]"
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-xl admin-quick-icon-${item.tone}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[10px] font-extrabold leading-4 text-[var(--admin-text)]">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </AdminSection>

          <AdminSection title={t('admin.recentActivity')} subtitle={t('admin.recentActivityHint')} bodyClassName="p-0">
            {logs.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState icon={Inbox} title={t('admin.noActivity')} description={t('admin.noActivityHint')} />
              </div>
            ) : (
              <div className="divide-y divide-[var(--admin-border)]">
                {logs.slice(0, 6).map((log) => (
                  <div key={log.id} className="flex items-center gap-2.5 px-3 py-3 sm:px-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-panel-2)] text-[var(--admin-accent)]">
                      <Activity className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-[var(--admin-text)]">
                        <span className="font-mono text-[10px] text-[var(--admin-muted)]">{log.action}</span>
                        <span className="mx-1 text-[var(--admin-faint)]">·</span>
                        {log.entity}
                      </p>
                      <p className="mt-0.5 truncate text-[9px] text-[var(--admin-muted)]">
                        {log.profiles?.full_name ?? '—'} — {formatAdminDate(log.created_at, lang, true)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="border-t border-[var(--admin-border)] p-3">
              <button type="button" onClick={() => goToTab('audit')} className="inline-flex items-center gap-2 rounded-lg bg-[var(--admin-primary)] px-3 py-2 text-[10px] font-extrabold text-[var(--admin-primary-contrast)] transition hover:opacity-90">
                <History className="h-3.5 w-3.5" /> {t('admin.audit')}
              </button>
            </div>
          </AdminSection>
        </>
      )}
    </div>
  );
}
