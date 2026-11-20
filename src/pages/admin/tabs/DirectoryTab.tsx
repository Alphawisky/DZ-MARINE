import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSection, AdminSkeleton } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { DirectoryEntry } from '@/lib/types';
import type { AdminController } from '../useAdminController';

export default function DirectoryTab({ admin }: { admin: AdminController }) {
  const { t } = useUi();
  const { activeMeta, addDirectoryEntry, dirForm, directory, ensureTab, isTabLoading, removeDirectoryEntry, setDirForm, showSkeleton } = admin;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.directory')}
        subtitle={t('admin.tab.directoryDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('directory', true)}
        refreshing={isTabLoading}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={5} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
          <AdminSection title={t('admin.addDirectoryEntry')} subtitle={t('admin.addDirectoryEntryHint')}>
            <form onSubmit={(event) => void addDirectoryEntry(event)} className="space-y-3.5">
              <div>
                <label className="label">{t('admin.dirType')}</label>
                <select className="input" value={dirForm.type} onChange={(event) => setDirForm({ ...dirForm, type: event.target.value as DirectoryEntry['type'] })}>
                  <option value="port">{t('dir.ports')}</option>
                  <option value="directorate">{t('dir.directorates')}</option>
                  <option value="rescue_center">{t('dir.rescue')}</option>
                  <option value="safety">{t('dir.safety')}</option>
                  <option value="document">{t('dir.documents')}</option>
                </select>
              </div>
              <div>
                <label className="label">{t('admin.dirName')} *</label>
                <input className="input" required value={dirForm.name} onChange={(event) => setDirForm({ ...dirForm, name: event.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="label">{t('listings.wilaya')}</label>
                  <input className="input" value={dirForm.wilaya} onChange={(event) => setDirForm({ ...dirForm, wilaya: event.target.value })} />
                </div>
                <div>
                  <label className="label">{t('listing.showPhone')}</label>
                  <input className="input" value={dirForm.phone} onChange={(event) => setDirForm({ ...dirForm, phone: event.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">{t('admin.dirAddress')}</label>
                <input className="input" value={dirForm.address} onChange={(event) => setDirForm({ ...dirForm, address: event.target.value })} />
              </div>
              <div>
                <label className="label">{t('admin.dirContent')}</label>
                <textarea className="input min-h-20" value={dirForm.content} onChange={(event) => setDirForm({ ...dirForm, content: event.target.value })} />
              </div>
              <button type="submit" className="btn-primary w-full">
                <Plus className="h-4 w-4" /> {t('admin.addDirectoryEntry')}
              </button>
            </form>
          </AdminSection>

          <AdminSection title={`${t('admin.directory')} (${directory.length})`} subtitle={t('admin.directoryListHint')} bodyClassName="p-4">
            {directory.length === 0 ? (
              <AdminEmptyState icon={BookOpen} title={t('admin.noDirectoryEntries')} description={t('admin.noDirectoryEntriesHint')} />
            ) : (
              <div className="space-y-2">
                {directory.map((entry) => (
                  <div key={entry.id} className="flex items-center gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] p-3">
                    <AdminBadge tone="slate">{t(`dir.${entry.type === 'rescue_center' ? 'rescue' : entry.type === 'directorate' ? 'directorates' : entry.type === 'document' ? 'documents' : entry.type === 'safety' ? 'safety' : 'ports'}`)}</AdminBadge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[var(--admin-text)]">{entry.name}</p>
                      <p className="truncate text-[10px] text-[var(--admin-muted)]">{entry.wilaya ?? '—'}{entry.phone ? ` · ${entry.phone}` : ''}</p>
                    </div>
                    <button type="button" onClick={() => void removeDirectoryEntry(entry.id)} className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-500/10 dark:text-red-300" aria-label={t('common.confirmDelete')}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </AdminSection>
        </div>
      )}
    </div>
  );
}
