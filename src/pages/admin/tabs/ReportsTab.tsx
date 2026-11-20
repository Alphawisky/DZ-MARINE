import { Flag, Search, Trash2 } from 'lucide-react';
import { AdminEmptyState, AdminPageHeader, AdminSkeleton, formatAdminDate } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { AdminController } from '../useAdminController';

export default function ReportsTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, ensureTab, isTabLoading, openListingPreview, reportSearch, reports, resolveReport, setReportSearch, showSkeleton } = admin;
  const needle = reportSearch.trim().toLowerCase();
  const filteredReports = reports.filter((report) => (
    !needle
    || (report.listings?.title ?? '').toLowerCase().includes(needle)
    || (report.listings?.listing_number ?? '').toLowerCase().includes(needle)
    || (report.profiles?.full_name ?? '').toLowerCase().includes(needle)
    || report.reason.toLowerCase().includes(needle)
    || (report.description ?? '').toLowerCase().includes(needle)
  ));
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.reports')}
        subtitle={t('admin.tab.reportsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('reports', true)}
        refreshing={isTabLoading}
        actions={(
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
            <input
              value={reportSearch}
              onChange={(event) => setReportSearch(event.target.value)}
              placeholder={t('admin.searchReports')}
              className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
            />
          </div>
        )}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={5} />
      ) : filteredReports.length === 0 ? (
        <AdminEmptyState icon={Flag} title={t('admin.noReports')} description={t('admin.noReportsHint')} />
      ) : (
        <div className="space-y-2.5">
          {filteredReports.map((report) => (
            <div key={report.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/10 text-red-500 ring-1 ring-red-500/20 dark:text-red-300">
                <Flag className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[var(--admin-text)]">
                  {t(`report.${report.reason}`)}
                  <span className="mx-1.5 text-[var(--admin-faint)]">·</span>
                  <span className="font-mono text-[10px] font-normal text-[var(--admin-muted)]">{report.listings?.listing_number}</span>
                </p>
                <button type="button" onClick={() => void openListingPreview(report.listing_id)} className="mt-1 block max-w-full truncate text-start text-sm font-semibold text-[var(--admin-accent)] hover:underline">
                  {report.listings?.title}
                </button>
                {report.description && <p className="mt-1 text-xs leading-5 text-[var(--admin-muted)]">{report.description}</p>}
                <p className="mt-1 text-[10px] text-[var(--admin-faint)]">{report.profiles?.full_name ?? '—'} — {formatAdminDate(report.created_at, lang)}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button type="button" onClick={() => void resolveReport(report, 'delete')} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                  <Trash2 className="h-3 w-3" /> {t('admin.resolve')}
                </button>
                <button type="button" onClick={() => void resolveReport(report, 'dismiss')} className="btn-secondary !px-3 !py-2 text-[10px]">{t('admin.dismiss')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
