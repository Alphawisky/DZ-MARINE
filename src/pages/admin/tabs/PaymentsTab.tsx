import { Check, CreditCard, Paperclip, RotateCcw, TrendingUp, Wallet } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, formatAdminDate, formatAdminMoney } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { ListingPromotion } from '@/lib/types';
import { statusTone } from '../adminShared';
import type { AdminController } from '../useAdminController';

export default function PaymentsTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, adminPromotions, ensureTab, isTabLoading, openListingPreview, openPaymentProof, paymentFilter, payments, setPaymentFilter, showSkeleton, updatePaymentStatus } = admin;
  const filteredPayments = payments.filter((payment) => paymentFilter === 'all' || payment.status === paymentFilter);
  const promoStatusLabel = (status: ListingPromotion['status']) => (
    status === 'active' ? t('subscription.active')
      : status === 'cancelled' ? t('subscription.cancelled')
      : status === 'expired' ? t('subscription.expired')
      : t('status.pending')
  );
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.payments')}
        subtitle={t('admin.tab.paymentsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('payments', true)}
        refreshing={isTabLoading}
        actions={(
          <select
            value={paymentFilter}
            onChange={(event) => setPaymentFilter(event.target.value as typeof paymentFilter)}
            className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
            aria-label={t('admin.filterPayments')}
          >
            <option value="all">{t('admin.allPayments')}</option>
            {(['pending', 'paid', 'refunded', 'failed'] as const).map((status) => (
              <option key={status} value={status}>{t(`payment.${status}`)}</option>
            ))}
          </select>
        )}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={5} />
      ) : filteredPayments.length === 0 ? (
        <AdminEmptyState icon={CreditCard} title={t('admin.noPayments')} description={t('admin.noPaymentsHint')} />
      ) : (
        <div className="space-y-2.5">
          {filteredPayments.map((payment) => {
            const promotion = adminPromotions.find((item) => item.payment_id === payment.id);
            return (
              <div key={payment.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${
                  payment.status === 'paid' ? 'bg-emerald-500/10 text-emerald-500 ring-emerald-500/20' :
                  payment.status === 'pending' ? 'bg-amber-500/10 text-amber-500 ring-amber-500/20' :
                  'bg-red-500/10 text-red-500 ring-red-500/20'
                }`}>
                  <Wallet className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-extrabold text-[var(--admin-text)]">{payment.profiles?.full_name ?? '—'}</p>
                    <AdminBadge tone={statusTone(payment.status)}>{t(`payment.${payment.status}`)}</AdminBadge>
                    {promotion && <AdminBadge tone="purple">{t('admin.listingPromotion')}</AdminBadge>}
                    {payment.proof_url && <AdminBadge tone="blue">{t('admin.proofAttached')}</AdminBadge>}
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-[var(--admin-accent)]">
                    {formatAdminMoney(payment.amount, payment.currency)}
                    <span className="mx-1.5 text-[var(--admin-faint)]">·</span>
                    <span className="text-[var(--admin-muted)]">{t(`payment.${payment.method}`)}</span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                    {promotion
                      ? `${promotion.listings?.title ?? '—'} (${promoStatusLabel(promotion.status)})`
                      : (payment.subscriptions?.plans?.name_ar || payment.subscriptions?.plans?.name || '—')}
                    {' — '}
                    {formatAdminDate(payment.created_at, lang, true)}
                    {payment.reference ? ` — ${payment.reference}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {payment.proof_url && (
                    <button
                      type="button"
                      onClick={() => void openPaymentProof(payment.proof_url!)}
                      className="btn-secondary !px-3 !py-2 text-[10px]"
                    >
                      <Paperclip className="h-3 w-3" /> {t('admin.viewProof')}
                    </button>
                  )}
                  {payment.status === 'pending' && (
                    <button
                      type="button"
                      disabled={!payment.proof_url}
                      title={!payment.proof_url ? t('admin.proofRequired') : undefined}
                      onClick={() => void updatePaymentStatus(payment, 'paid')}
                      className="btn-primary !px-3 !py-2 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check className="h-3 w-3" /> {t('admin.markPaid')}
                    </button>
                  )}
                  {payment.status === 'paid' && (
                    <button type="button" onClick={() => void updatePaymentStatus(payment, 'refunded')} className="btn-secondary !px-3 !py-2 text-[10px] text-red-500 dark:text-red-300">
                      <RotateCcw className="h-3 w-3" /> {t('admin.markRefunded')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AdminSection title={t('admin.promotions')} subtitle={t('admin.promotionsHint')} bodyClassName="p-4">
        {adminPromotions.length === 0 ? (
          <AdminEmptyState icon={TrendingUp} title={t('admin.noPromotions')} description={t('admin.noPromotionsHint')} />
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {adminPromotions.map((promotion) => (
              <div key={promotion.id} className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => void openListingPreview(promotion.listing_id)} className="truncate text-start text-xs font-bold text-[var(--admin-text)] hover:text-[var(--admin-accent)]">
                    {promotion.listings?.title ?? '—'}
                  </button>
                  <AdminBadge tone={promotion.status === 'active' ? 'green' : promotion.status === 'pending' ? 'amber' : 'slate'}>
                    {promoStatusLabel(promotion.status)}
                  </AdminBadge>
                </div>
                <p className="mt-1.5 text-[10px] text-[var(--admin-muted)]">
                  {formatAdminMoney(promotion.amount, promotion.currency)} · {promotion.duration_days} {t('admin.daysShort')}
                  {promotion.listings?.listing_number ? ` · ${promotion.listings.listing_number}` : ''}
                </p>
                <p className="mt-1 text-[10px] text-[var(--admin-faint)]">
                  {promotion.starts_at ? formatAdminDate(promotion.starts_at, lang) : '—'} → {promotion.ends_at ? formatAdminDate(promotion.ends_at, lang) : '—'}
                </p>
              </div>
            ))}
          </div>
        )}
      </AdminSection>
    </div>
  );
}
