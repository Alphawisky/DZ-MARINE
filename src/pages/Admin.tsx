import { AlertCircle, Ban, CheckCircle2, X } from 'lucide-react';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import AdminListingReviewModal from '@/components/AdminListingReviewModal';
import { AdminPageShell } from '@/components/admin/AdminUI';
import { useAdminController } from './admin/useAdminController';
import OverviewTab from './admin/tabs/OverviewTab';
import StatsTab from './admin/tabs/StatsTab';
import ListingsTab from './admin/tabs/ListingsTab';
import StoresTab from './admin/tabs/StoresTab';
import UsersTab from './admin/tabs/UsersTab';
import PaymentsTab from './admin/tabs/PaymentsTab';
import PlansTab from './admin/tabs/PlansTab';
import SubscriptionsTab from './admin/tabs/SubscriptionsTab';
import CommentsTab from './admin/tabs/CommentsTab';
import ReportsTab from './admin/tabs/ReportsTab';
import DirectoryTab from './admin/tabs/DirectoryTab';
import SettingsTab from './admin/tabs/SettingsTab';
import TeamTab from './admin/tabs/TeamTab';
import AuditTab from './admin/tabs/AuditTab';

export default function Admin() {
  const admin = useAdminController();
  const {
    t,
    profile,
    tab,
    isOwner,
    reviewListing,
    setReviewListing,
    reviewInitialReject,
    setReviewInitialReject,
    applyListingModeration,
    refreshSummary,
    banTarget,
    setBanTarget,
    banReasonInput,
    setBanReasonInput,
    toggleUserBan,
    toast,
    setToast,
  } = admin;

  if (!profile || !isAdminTeamMember(profile)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm font-semibold text-[var(--admin-muted)]">{t('admin.noAccess')}</p>
      </div>
    );
  }

  return (
    <AdminPageShell>
      {tab === 'overview' && <OverviewTab admin={admin} />}
      {tab === 'stats' && <StatsTab admin={admin} />}
      {tab === 'listings' && <ListingsTab admin={admin} />}
      {tab === 'stores' && <StoresTab admin={admin} />}
      {tab === 'users' && <UsersTab admin={admin} />}
      {tab === 'payments' && <PaymentsTab admin={admin} />}
      {tab === 'plans' && <PlansTab admin={admin} />}
      {tab === 'subscriptions' && <SubscriptionsTab admin={admin} />}
      {tab === 'comments' && <CommentsTab admin={admin} />}
      {tab === 'reports' && <ReportsTab admin={admin} />}
      {tab === 'directory' && <DirectoryTab admin={admin} />}
      {tab === 'settings' && <SettingsTab admin={admin} />}
      {tab === 'team' && isOwner && <TeamTab admin={admin} />}
      {tab === 'audit' && isOwner && <AuditTab admin={admin} />}

      {reviewListing && (
        <AdminListingReviewModal
          listing={reviewListing}
          initialReject={reviewInitialReject}
          onClose={() => { setReviewListing(null); setReviewInitialReject(false); }}
          onModerated={(status, reason) => {
            const id = reviewListing?.id;
            if (!id) return;
            setReviewListing(null);
            setReviewInitialReject(false);
            applyListingModeration(id, status, reason);
            setToast({ type: 'success', message: status === 'approved' ? t('admin.listingApproved') : t('admin.listingRejected') });
            void refreshSummary();
          }}
        />
      )}

      {banTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-500 ring-1 ring-red-500/20 dark:text-red-300">
                <Ban className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[var(--admin-text)]">{t('admin.banTitle')}</h2>
                <p className="mt-1 text-xs leading-5 text-[var(--admin-muted)]">{t('admin.banHint')}</p>
              </div>
            </div>
            <p className="mt-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-text)]">{banTarget.full_name}</p>
            <label className="label mt-4 block">{t('admin.banReason')}</label>
            <textarea
              className="input min-h-24"
              value={banReasonInput}
              onChange={(event) => setBanReasonInput(event.target.value)}
              placeholder={t('admin.banReasonHint')}
              autoFocus
            />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { setBanTarget(null); setBanReasonInput(''); }} className="btn-secondary">{t('common.cancel')}</button>
              <button
                type="button"
                onClick={() => void toggleUserBan(banTarget, banReasonInput.trim())}
                disabled={!banReasonInput.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Ban className="h-4 w-4" /> {t('admin.confirmBan')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-5 z-[100] flex max-w-sm items-center gap-3 rounded-xl border px-4 py-3 text-xs font-bold shadow-2xl animate-admin-toast ltr:right-5 rtl:left-5 ${
          toast.type === 'success'
            ? 'border-emerald-500/30 bg-[var(--admin-panel)] text-emerald-600 dark:text-emerald-300'
            : 'border-red-500/30 bg-[var(--admin-panel)] text-red-600 dark:text-red-300'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="rounded p-0.5 opacity-70 transition hover:opacity-100" aria-label={t('common.close')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </AdminPageShell>
  );
}
