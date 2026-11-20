import { BadgeCheck, Ban, Search, ShieldCheck, ShieldOff, Users } from 'lucide-react';
import { AdminBadge, AdminEmptyState, AdminPageHeader, AdminSkeleton, formatAdminDate } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import { wilayaLabel } from '@/lib/types';
import type { AdminController } from '../useAdminController';

export default function UsersTab({ admin }: { admin: AdminController }) {
  const { t, lang } = useUi();
  const { activeMeta, banReasons, ensureTab, isTabLoading, profile, setBanTarget, setUserFilter, setUserSearch, showSkeleton, toggleUserBan, toggleUserVerified, userFilter, userSearch, users } = admin;
  const needle = userSearch.trim().toLowerCase();
  const filteredUsers = users.filter((user) => {
    const matchesSearch = !needle
      || user.full_name.toLowerCase().includes(needle)
      || (user.wilaya ?? '').toLowerCase().includes(needle)
      || (user.admin_members?.email ?? '').toLowerCase().includes(needle);
    const matchesFilter = userFilter === 'all'
      || (userFilter === 'verified' && user.is_verified)
      || (userFilter === 'banned' && user.is_banned)
      || (userFilter === 'admins' && user.role === 'admin');
    return matchesSearch && matchesFilter;
  });
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.users')}
        subtitle={t('admin.tab.usersDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('users', true)}
        refreshing={isTabLoading}
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-faint)] ltr:left-3 rtl:right-3" />
              <input
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder={t('admin.searchUsers')}
                className="h-10 w-52 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] text-xs text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-faint)] focus:border-[var(--admin-accent)]/60 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
              />
            </div>
            <select
              value={userFilter}
              onChange={(event) => setUserFilter(event.target.value as typeof userFilter)}
              className="h-10 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg-2)] px-2.5 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]/60"
              aria-label={t('admin.filterUsers')}
            >
              <option value="all">{t('admin.allUsers')}</option>
              <option value="verified">{t('admin.verified')}</option>
              <option value="banned">{t('admin.banned')}</option>
              <option value="admins">{t('admin.admins')}</option>
            </select>
          </div>
        )}
      />
      {showSkeleton ? (
        <AdminSkeleton cards={0} rows={6} />
      ) : filteredUsers.length === 0 ? (
        <AdminEmptyState icon={Users} title={t('admin.noUsers')} description={t('admin.noUsersHint')} />
      ) : (
        <div className="space-y-2.5">
          {filteredUsers.map((user) => (
            <div key={user.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4 shadow-[var(--admin-shadow)] sm:flex-row sm:items-center">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--admin-accent)]/25 to-[var(--admin-panel-3)] text-sm font-extrabold text-[var(--admin-accent)] ring-1 ring-[var(--admin-accent)]/15">
                {user.full_name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-extrabold text-[var(--admin-text)]">{user.full_name}</p>
                  {user.is_verified && <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />}
                  {user.role === 'admin' && <AdminBadge tone="gold"><ShieldCheck className="h-2.5 w-2.5" /> {t('admin.adminBadge')}</AdminBadge>}
                  {user.is_banned && <AdminBadge tone="red"><ShieldOff className="h-2.5 w-2.5" /> {t('admin.banned')}</AdminBadge>}
                </div>
                <p className="mt-1 truncate text-[10px] text-[var(--admin-muted)]" dir="ltr">
                  {user.admin_members?.email ?? '—'}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--admin-faint)]">
                  <span>{wilayaLabel(user.wilaya, lang) || '—'}</span>
                  <span>·</span>
                  <span>{formatAdminDate(user.created_at, lang)}</span>
                  {user.is_banned && banReasons[user.id] && (
                    <><span>·</span><span className="text-red-500 dark:text-red-300">{banReasons[user.id]}</span></>
                  )}
                </p>
              </div>
              {user.role !== 'admin' && (
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <button type="button" onClick={() => void toggleUserVerified(user)} className="btn-secondary !px-2.5 !py-1.5 text-[10px]">
                    <BadgeCheck className="h-3 w-3" /> {user.is_verified ? t('admin.unverified') : t('admin.verified')}
                  </button>
                  {user.id !== profile?.id && (
                    <button
                      type="button"
                      onClick={() => user.is_banned ? void toggleUserBan(user) : setBanTarget(user)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold transition ${
                        user.is_banned
                          ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500/10'
                          : 'border-red-500/20 bg-red-500/5 text-red-500 hover:bg-red-500/10 dark:text-red-300'
                      }`}
                    >
                      {user.is_banned ? <ShieldCheck className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                      {user.is_banned ? t('admin.unban') : t('admin.ban')}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
