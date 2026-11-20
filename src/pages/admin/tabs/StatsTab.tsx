import { Activity, BadgeCheck, CheckCircle2, Clock, CreditCard, Eye, EyeOff, Flag, Inbox, MessageSquare, ShieldCheck, ShieldOff, Star, Store as StoreIcon, TrendingUp, Users, Wallet, X } from 'lucide-react';
import { AdminPageHeader, AdminSection, AdminSkeleton, AdminStatCard, formatAdminMoney } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import { StatusDonut, CategoryBars, GrowthChart, WilayaBars } from '../AdminCharts';
import type { AdminController } from '../useAdminController';

export default function StatsTab({ admin }: { admin: AdminController }) {
  const { t } = useUi();
  const { activeMeta, analytics, analyticsDays, changeAnalyticsRange, ensureTab, isTabLoading, showSkeleton, summary } = admin;
  const data = summary;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.stats')}
        subtitle={t('admin.tab.statsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('stats', true)}
        refreshing={isTabLoading}
      />
      {showSkeleton || !data ? (
        <AdminSkeleton cards={8} rows={3} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <AdminStatCard label={t('status.approved')} value={data.approved} icon={CheckCircle2} tone="green" />
            <AdminStatCard label={t('status.pending')} value={data.pending} icon={Clock} tone="amber" />
            <AdminStatCard label={t('status.rejected')} value={data.rejected} icon={X} tone="red" />
            <AdminStatCard label={t('status.expired')} value={data.expired} icon={Clock} tone="slate" />
            <AdminStatCard label={t('admin.featured')} value={data.featured} icon={Star} tone="gold" />
            <AdminStatCard label={t('dashboard.views')} value={data.views.toLocaleString('fr-DZ')} icon={Eye} tone="blue" />
            <AdminStatCard label={t('dashboard.clicks')} value={data.phone_clicks.toLocaleString('fr-DZ')} icon={Activity} tone="purple" />
            <AdminStatCard label={t('admin.comments')} value={data.comments} icon={MessageSquare} tone="slate" />
            <AdminStatCard label={t('admin.hiddenComments')} value={data.hidden_comments} icon={EyeOff} tone="red" />
            <AdminStatCard label={t('admin.sellerReviews')} value={data.seller_reviews} icon={Star} tone="amber" />
            <AdminStatCard label={t('msg.title')} value={data.conversations} icon={MessageSquare} tone="blue" />
            <AdminStatCard label={t('admin.unreadMessages')} value={data.unread_messages} icon={Inbox} tone="purple" />
            <AdminStatCard label={t('admin.users')} value={data.users} icon={Users} tone="blue" />
            <AdminStatCard label={t('admin.verifiedUsers')} value={data.verified_users} icon={BadgeCheck} tone="green" />
            <AdminStatCard label={t('admin.bannedUsers')} value={data.banned_users} icon={ShieldOff} tone="red" />
            <AdminStatCard label={t('admin.admins')} value={data.admins} icon={ShieldCheck} tone="gold" />
            <AdminStatCard label={t('admin.stores')} value={data.stores} icon={StoreIcon} tone="purple" />
            <AdminStatCard label={t('admin.verifiedStores')} value={data.verified_stores} icon={BadgeCheck} tone="green" />
            <AdminStatCard label={t('admin.paidRevenue')} value={formatAdminMoney(data.paid_revenue)} icon={Wallet} tone="green" />
            <AdminStatCard label={t('admin.pendingPayments')} value={data.pending_payments} icon={CreditCard} tone="amber" />
            <AdminStatCard label={t('admin.activePromotions')} value={data.active_promotions} icon={TrendingUp} tone="green" />
            <AdminStatCard label={t('admin.pendingPromotions')} value={data.pending_promotions} icon={Clock} tone="amber" />
            <AdminStatCard label={t('admin.reports')} value={data.reports} icon={Flag} tone="red" />
            <AdminStatCard label={t('stores.reviews')} value={data.reviews} icon={Star} tone="gold" />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <AdminSection title={t('admin.statusDistribution')} subtitle={t('admin.statusDistributionHint')}>
              {<StatusDonut data={data} />}
            </AdminSection>
            <AdminSection title={t('admin.topCategories')} subtitle={t('admin.topCategoriesHint')}>
              {<CategoryBars data={data} />}
            </AdminSection>
          </div>

          <AdminSection
            title={t('admin.analyticsGrowth')}
            subtitle={t('admin.analyticsGrowthHint')}
            actions={(
              <div className="flex items-center gap-1.5">
                {[7, 30, 90].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => void changeAnalyticsRange(days)}
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${
                      analyticsDays === days
                        ? 'bg-[var(--admin-accent)]/15 text-[var(--admin-accent)]'
                        : 'text-[var(--admin-muted)] hover:bg-[var(--admin-panel-3)] hover:text-[var(--admin-text)]'
                    }`}
                  >
                    {t(days === 7 ? 'admin.last7' : days === 30 ? 'admin.last30' : 'admin.last90')}
                  </button>
                ))}
              </div>
            )}
          >
            {analytics ? <GrowthChart data={analytics} /> : <AdminSkeleton rows={2} cards={0} />}
            {analytics && (
              <div className="mt-4 grid gap-3 border-t border-[var(--admin-border)] pt-4 text-center sm:grid-cols-3">
                <div>
                  <p className="text-lg font-extrabold text-[var(--admin-text)]">{analytics.period_users.toLocaleString('fr-DZ')}</p>
                  <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodUsers')}</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[var(--admin-text)]">{analytics.period_listings.toLocaleString('fr-DZ')}</p>
                  <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodListings')}</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[var(--admin-text)]">{formatAdminMoney(analytics.period_revenue)}</p>
                  <p className="text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.analyticsPeriodRevenue')}</p>
                </div>
              </div>
            )}
          </AdminSection>

          <AdminSection title={t('admin.analyticsWilayas')} subtitle={t('admin.analyticsWilayasHint')}>
            {analytics ? <WilayaBars data={analytics} /> : <AdminSkeleton rows={2} cards={0} />}
          </AdminSection>
        </>
      )}
    </div>
  );
}
