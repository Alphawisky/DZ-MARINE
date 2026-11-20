import { Download, History, RefreshCw, Search } from 'lucide-react';
import { AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton, formatAdminDate } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { AdminController } from '../useAdminController';

export default function AuditTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, applyAuditSearch, auditEntity, auditHasMore, auditLogs, auditSearch, exportAuditCsv, isTabLoading, loadAudit, setAuditEntityFilter, setAuditSearch, showSkeleton } = admin;
  const entityFilters = [
    { value: 'all', label: t('admin.auditAllEntities') },
    { value: 'listings', label: t('admin.listings') },
    { value: 'profiles', label: t('admin.users') },
    { value: 'payments', label: t('admin.payments') },
    { value: 'stores', label: t('admin.stores') },
    { value: 'plans', label: t('admin.plans') },
    { value: 'subscriptions', label: t('admin.subscriptions') },
    { value: 'site_settings', label: t('admin.settings') },
    { value: 'admin_members', label: t('admin.team') },
    { value: 'listing_promotions', label: t('admin.featured') },
    { value: 'directory_entries', label: t('admin.directory') },
    { value: 'listing_comments', label: t('admin.comments') },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.audit')}
        subtitle={t('admin.tab.auditDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void loadAudit(true)}
        refreshing={isTabLoading}
        actions={(
          <button
            type="button"
            onClick={exportAuditCsv}
            disabled={auditLogs.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> {t('admin.exportCsv')}
          </button>
        )}
      />

      {showSkeleton ? (
        <AdminSkeleton rows={6} />
      ) : (
        <AdminSection
          title={t('admin.audit')}
          subtitle={t('admin.auditPeriodHint')}
          bodyClassName="p-0"
        >
          <div className="flex flex-col gap-3 border-b border-[var(--admin-border)] p-4 sm:flex-row sm:items-center">
            <select
              value={auditEntity}
              onChange={(event) => setAuditEntityFilter(event.target.value)}
              className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3 text-xs font-bold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
              aria-label={t('admin.auditAllEntities')}
            >
              {entityFilters.map((filter) => (
                <option key={filter.value} value={filter.value}>{filter.label}</option>
              ))}
            </select>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={auditSearch}
                onChange={(event) => setAuditSearch(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') applyAuditSearch(); }}
                placeholder={t('admin.auditSearchHint')}
                className="h-10 w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] text-xs text-[var(--admin-text)] outline-none transition placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-9 ltr:pr-3 rtl:pr-9 rtl:pl-3"
                aria-label={t('admin.auditSearchHint')}
              />
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-5">
              <AdminEmptyState icon={History} title={t('admin.auditEmpty')} description={t('admin.auditEmptyHint')} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-start text-xs">
                <thead>
                  <tr className="border-b border-[var(--admin-border)] text-[10px] uppercase tracking-wider text-[var(--admin-faint)]">
                    <th className="px-4 py-3 text-start font-bold">{t('admin.auditDate')}</th>
                    <th className="px-4 py-3 text-start font-bold">{t('admin.auditBy')}</th>
                    <th className="px-4 py-3 text-start font-bold">{t('admin.auditAction')}</th>
                    <th className="px-4 py-3 text-start font-bold">{t('admin.auditEntity')}</th>
                    <th className="hidden px-4 py-3 text-start font-bold md:table-cell">{t('admin.auditChanged')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-border)]">
                  {auditLogs.map((log) => {
                    const changed = Array.isArray(log.details?.changed)
                      ? (log.details.changed as unknown[]).map(String)
                      : [];
                    return (
                      <tr key={log.id} className="transition hover:bg-[var(--admin-panel-2)]">
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--admin-muted)]">
                          {formatAdminDate(log.created_at, lang, true)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-[var(--admin-text)]">{log.profiles?.full_name ?? '—'}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-lg bg-[var(--admin-panel-3)] px-2 py-1 font-mono text-[10px] font-bold text-[var(--admin-accent)]" dir="ltr">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-[var(--admin-muted)]">{log.entity}</span>
                          {log.entity_id && (
                            <span className="ms-2 font-mono text-[10px] text-[var(--admin-faint)]" dir="ltr">
                              {log.entity_id.slice(0, 8)}…
                            </span>
                          )}
                        </td>
                        <td className="hidden px-4 py-3 md:table-cell">
                          {changed.length > 0 ? (
                            <span className="font-mono text-[10px] text-[var(--admin-muted)]" dir="ltr">
                              {changed.join(', ')}
                            </span>
                          ) : (
                            <span className="text-[var(--admin-faint)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {auditHasMore && (
            <div className="border-t border-[var(--admin-border)] p-4 text-center">
              <button
                type="button"
                onClick={() => void loadAudit(false)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-4 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {t('admin.auditLoadMore')}
              </button>
            </div>
          )}
        </AdminSection>
      )}
    </div>
  );
}
