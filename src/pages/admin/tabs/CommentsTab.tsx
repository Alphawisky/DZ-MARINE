import { Eye, EyeOff, MessageSquare, Search, Trash2 } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSkeleton, formatAdminDate } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import type { AdminController } from '../useAdminController';

export default function CommentsTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, allComments, commentSearch, deleteComment, ensureTab, isTabLoading, openListingPreview, setCommentSearch, showSkeleton, toggleCommentHidden } = admin;
  const needle = commentSearch.trim().toLowerCase();
  const filteredComments = allComments.filter((comment) => (
    !needle
    || comment.body.toLowerCase().includes(needle)
    || (comment.profiles?.full_name ?? '').toLowerCase().includes(needle)
    || (comment.listings?.title ?? '').toLowerCase().includes(needle)
  ));
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.comments')}
        subtitle={t('admin.tab.commentsDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('comments', true)}
        refreshing={isTabLoading}
        actions={(
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
            <input
              value={commentSearch}
              onChange={(event) => setCommentSearch(event.target.value)}
              placeholder={t('admin.searchComments')}
              className="h-10 w-56 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
            />
          </div>
        )}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={6} />
      ) : filteredComments.length === 0 ? (
        <AdminEmptyState icon={MessageSquare} title={t('admin.noComments')} description={t('admin.noCommentsHint')} />
      ) : (
        <div className="space-y-2.5">
          {filteredComments.map((comment) => (
            <div key={comment.id} className={`rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] ${comment.is_hidden ? 'opacity-60' : ''}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[var(--admin-text)]">
                    {comment.profiles?.full_name ?? '—'}
                    {comment.is_hidden && <AdminBadge tone="red"><EyeOff className="h-2.5 w-2.5" /> {t('admin.hidden')}</AdminBadge>}
                    <span className="text-[10px] font-normal text-[var(--admin-muted)]">{formatAdminDate(comment.created_at, lang, true)}</span>
                  </p>
                  <p className="mt-1.5 break-words text-sm leading-6 text-[var(--admin-text)]">{comment.body}</p>
                  {comment.listings && (
                    <button type="button" onClick={() => void openListingPreview(comment.listing_id)} className="mt-1 inline-block max-w-full truncate text-start text-[10px] font-semibold text-[var(--admin-accent)] hover:underline">
                      {comment.listings.title}
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => void toggleCommentHidden(comment)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    {comment.is_hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    {comment.is_hidden ? t('admin.showComment') : t('admin.hideComment')}
                  </button>
                  <button type="button" onClick={() => void deleteComment(comment.id)} className="inline-flex items-center gap-1 rounded-xl border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[10px] font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-300">
                    <Trash2 className="h-3 w-3" /> {t('admin.delete')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
