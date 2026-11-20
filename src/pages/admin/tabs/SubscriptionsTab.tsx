import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, AdminSpinner, formatAdminDate } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { Subscription } from '@/lib/types';
import { toDateTimeInput } from '../adminShared';
import type { AdminController } from '../useAdminController';

export default function SubscriptionsTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, addSubscription, deleteSubscription, ensureTab, handleSubPlanChange, isTabLoading, plans, savingSub, setSubForm, showSkeleton, subForm, subscriptions, updateSubscription, users } = admin;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.subscriptions')}
        subtitle={t('admin.tab.subscriptionsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('subscriptions', true)}
        refreshing={isTabLoading}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={5} />
      ) : (
        <>
          <AdminSection title={t('admin.subFormTitle')} subtitle={t('admin.subFormHint')}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="label">{t('admin.subUser')}</label>
                <select className="input" value={subForm.user_id} onChange={(event) => setSubForm({ ...subForm, user_id: event.target.value })}>
                  <option value="">{t('admin.select')}</option>
                  {users.map((user) => <option key={user.id} value={user.id}>{user.full_name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('admin.subPlan')}</label>
                <select className="input" value={subForm.plan_id} onChange={(event) => handleSubPlanChange(event.target.value)}>
                  <option value="">{t('admin.select')}</option>
                  {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name_ar} / {plan.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('dashboard.status')}</label>
                <select className="input" value={subForm.status} onChange={(event) => setSubForm({ ...subForm, status: event.target.value as Subscription['status'] })}>
                  {(['pending', 'active', 'expired', 'cancelled'] as const).map((status) => (
                    <option key={status} value={status}>{t(`subscription.${status}`)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('admin.subEnds')}</label>
                <input type="datetime-local" className="input" value={subForm.ends_at} onChange={(event) => setSubForm({ ...subForm, ends_at: event.target.value })} />
              </div>
            </div>
            <button type="button" onClick={() => void addSubscription()} disabled={savingSub} className="btn-primary mt-4">
              {savingSub ? <AdminSpinner /> : <Plus className="h-4 w-4" />}
              {t('admin.addSubscription')}
            </button>
          </AdminSection>

          <AdminSection title={`${t('admin.subscriptions')} (${subscriptions.length})`} subtitle={t('admin.subscriptionsHint')} bodyClassName="p-4">
            {subscriptions.length === 0 ? (
              <AdminEmptyState icon={RefreshCw} title={t('admin.noSubscriptions')} description={t('admin.noSubscriptionsHint')} />
            ) : (
              <div className="space-y-2.5">
                {subscriptions.map((sub) => (
                  <div key={sub.id} className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3.5">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[var(--admin-text)]">{sub.profiles?.full_name ?? '—'}</p>
                        <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                          {sub.stores?.name ? `${t('admin.subStore')}: ${sub.stores.name} — ` : ''}
                          {formatAdminDate(sub.starts_at, lang)} → {formatAdminDate(sub.ends_at, lang)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--admin-faint)]">{formatAdminDate(sub.created_at, lang, true)}</p>
                      </div>
                      <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                        <span className="mb-1 block">{t('admin.subPlan')}</span>
                        <select className="input !py-1.5 text-xs" value={sub.plan_id} onChange={(event) => void updateSubscription(sub, { plan_id: event.target.value })}>
                          {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name_ar} / {plan.name}</option>)}
                        </select>
                      </label>
                      <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                        <span className="mb-1 block">{t('dashboard.status')}</span>
                        <select className="input !py-1.5 text-xs" value={sub.status} onChange={(event) => void updateSubscription(sub, { status: event.target.value as Subscription['status'] })}>
                          {(['pending', 'active', 'expired', 'cancelled'] as const).map((status) => (
                            <option key={status} value={status}>{t(`subscription.${status}`)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] font-bold text-[var(--admin-muted)]">
                        <span className="mb-1 block">{t('admin.subEnds')}</span>
                        <input
                          key={sub.ends_at}
                          type="datetime-local"
                          className="input !py-1.5 text-xs"
                          defaultValue={toDateTimeInput(sub.ends_at)}
                          onBlur={(event) => {
                            if (!event.target.value) return;
                            const next = new Date(event.target.value);
                            if (!Number.isNaN(next.getTime())) void updateSubscription(sub, { ends_at: next.toISOString() });
                          }}
                        />
                      </label>
                      <button type="button" onClick={() => void deleteSubscription(sub)} className="btn-secondary !p-2 text-red-500 dark:text-red-300" aria-label={t('admin.subDeleteConfirm')}>
                        <Trash2 className="h-4 w-4" />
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
