import { Check, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, AdminSpinner, AdminToggle, formatAdminMoney } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { AdminController } from '../useAdminController';

export default function PlansTab({ admin }: { admin: AdminController }) {
  const { t } = useUi();
  const { activeMeta, deletePlan, editPlan, ensureTab, isTabLoading, planForm, plans, resetPlanForm, savePlan, savingPlan, setPlanForm, showSkeleton } = admin;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.plans')}
        subtitle={t('admin.tab.plansDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('plans', true)}
        refreshing={isTabLoading}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={4} />
      ) : (
        <>
          <AdminSection
            title={planForm.id ? t('admin.editPlan') : t('admin.addPlan')}
            subtitle={t('admin.planFormHint')}
            actions={(
              <button type="button" onClick={resetPlanForm} className="btn-secondary !px-3 !py-2 text-xs">
                <Plus className="h-3.5 w-3.5" /> {t('admin.addPlan')}
              </button>
            )}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">{t('admin.planName')}</label>
                <input className="input" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planNameAr')}</label>
                <input className="input" dir="rtl" value={planForm.name_ar} onChange={(event) => setPlanForm({ ...planForm, name_ar: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planPrice')}</label>
                <input className="input" type="number" min={0} step="0.01" value={planForm.price} onChange={(event) => setPlanForm({ ...planForm, price: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planCurrency')}</label>
                <input className="input" value={planForm.currency} onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.duration')}</label>
                <input className="input" type="number" min={1} value={planForm.duration_days} onChange={(event) => setPlanForm({ ...planForm, duration_days: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planMaxListings')}</label>
                <input className="input" type="number" min={0} value={planForm.max_listings} onChange={(event) => setPlanForm({ ...planForm, max_listings: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planFeaturedSlots')}</label>
                <input className="input" type="number" min={0} value={planForm.featured_slots} onChange={(event) => setPlanForm({ ...planForm, featured_slots: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.planSort')}</label>
                <input className="input" type="number" value={planForm.sort_order} onChange={(event) => setPlanForm({ ...planForm, sort_order: event.target.value })} />
              </div>
              <div className="flex items-end pb-1">
                <div className="flex w-full items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--admin-text)]">{t('admin.planActive')}</span>
                  <AdminToggle checked={planForm.is_active} onChange={() => setPlanForm({ ...planForm, is_active: !planForm.is_active })} label={t('admin.planActive')} />
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="label">{t('admin.planFeatures')}</label>
                <textarea className="input min-h-24" value={planForm.features} onChange={(event) => setPlanForm({ ...planForm, features: event.target.value })} />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => void savePlan()} disabled={savingPlan} className="btn-primary">
                {savingPlan ? <AdminSpinner /> : <Check className="h-4 w-4" />}
                {t('admin.savePlan')}
              </button>
              {planForm.id && (
                <button type="button" onClick={resetPlanForm} className="btn-secondary">{t('common.cancel')}</button>
              )}
            </div>
          </AdminSection>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.length === 0 ? (
              <div className="md:col-span-2 xl:col-span-3">
                <AdminEmptyState icon={Layers} title={t('admin.noPlans')} description={t('admin.noPlansHint')} />
              </div>
            ) : plans.map((plan) => (
              <div key={plan.id} className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 shadow-[var(--admin-shadow)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[var(--admin-text)]">{plan.name_ar}</p>
                    <p className="truncate text-[10px] text-[var(--admin-muted)]">{plan.name}</p>
                  </div>
                  <AdminBadge tone={plan.is_active ? 'green' : 'red'}>{plan.is_active ? t('admin.planActive') : t('admin.planInactive')}</AdminBadge>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-[var(--admin-accent)]">
                  {formatAdminMoney(plan.price, plan.currency)}
                </p>
                <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                  {plan.duration_days} {t('admin.daysShort')} · {plan.max_listings} {t('admin.listings')} · {plan.featured_slots} {t('admin.featured')}
                </p>
                {(plan.features ?? []).length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-[var(--admin-border)] pt-3">
                    {plan.features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-1.5 text-[10px] text-[var(--admin-muted)]">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /> {feature}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex gap-1.5">
                  <button type="button" onClick={() => editPlan(plan)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    <Pencil className="h-3 w-3" /> {t('admin.editPlan')}
                  </button>
                  <button type="button" onClick={() => void deletePlan(plan)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                    <Trash2 className="h-3 w-3" /> {t('admin.deletePlan')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
