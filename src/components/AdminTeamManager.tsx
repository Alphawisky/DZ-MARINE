import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check, KeyRound, Loader2, Mail, Pencil, ShieldCheck, Trash2, UserPlus, Users, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useUi } from '@/lib/i18n';
import type { AdminMember, Profile } from '@/lib/types';
import BackArrow from '@/components/BackArrow';
import {
  ADMIN_PERMISSIONS, ALL_ADMIN_PERMISSIONS, isAdminOwner, type AdminPermission,
} from '@/lib/adminPermissions';

type AdminTeamManagerProps = {
  profile: Profile;
};

type FormState = {
  mode: 'create' | 'edit';
  userId: string | null;
  email: string;
  fullName: string;
  password: string;
  permissions: AdminPermission[];
  isActive: boolean;
};

type OwnFormState = {
  currentPassword: string;
  newEmail: string;
  newPassword: string;
};

const emptyForm: FormState = {
  mode: 'create',
  userId: null,
  email: '',
  fullName: '',
  password: '',
  permissions: [],
  isActive: true,
};

export default function AdminTeamManager({ profile }: AdminTeamManagerProps) {
  const { t } = useUi();
  const { refreshProfile } = useAuth();
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ownForm, setOwnForm] = useState<OwnFormState | null>(null);
  const [ownSaving, setOwnSaving] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);

  const owner = isAdminOwner(profile);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('admin_members')
      .select('*, profiles!admin_members_user_id_fkey(full_name, avatar_url, created_at)')
      .order('is_owner', { ascending: false })
      .order('created_at', { ascending: true });
    if (loadError) {
      setError(loadError.message);
      setMembers([]);
    } else {
      setMembers((data ?? []) as AdminMember[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  function openCreate() {
    setError(null);
    setNotice(null);
    setForm({ ...emptyForm });
  }

  function openOwn() {
    setOwnError(null);
    setNotice(null);
    setOwnForm({ currentPassword: '', newEmail: '', newPassword: '' });
  }

  async function submitOwn(event: FormEvent) {
    event.preventDefault();
    if (!ownForm) return;
    setOwnSaving(true);
    setOwnError(null);

    const pNewEmail = ownForm.newEmail.trim() || null;
    const pNewPassword = ownForm.newPassword || null;
    if (!pNewEmail && !pNewPassword) {
      setOwnSaving(false);
      setOwnError(t('admin.noChanges'));
      return;
    }

    const { error: rpcError } = await supabase.rpc('admin_change_own_credentials', {
      p_current_password: ownForm.currentPassword,
      p_new_email: pNewEmail,
      p_new_password: pNewPassword,
    });
    setOwnSaving(false);
    if (rpcError) {
      setOwnError(rpcError.message);
      return;
    }
    setOwnForm(null);
    setNotice(t('admin.ownCredentialsUpdated'));
    await loadMembers();
    await refreshProfile();
  }

  function openEdit(member: AdminMember) {
    setError(null);
    setNotice(null);
    setForm({
      mode: 'edit',
      userId: member.user_id,
      email: member.email ?? '',
      fullName: member.profiles?.full_name ?? '',
      password: '',
      permissions: ALL_ADMIN_PERMISSIONS.filter((p) => member.permissions.includes(p)),
      isActive: member.is_active,
    });
  }

  function togglePermission(permission: AdminPermission) {
    setForm((current) => {
      if (!current) return current;
      const has = current.permissions.includes(permission);
      return {
        ...current,
        permissions: has
          ? current.permissions.filter((p) => p !== permission)
          : [...current.permissions, permission],
      };
    });
  }

  function toggleAllPermissions() {
    setForm((current) => {
      if (!current) return current;
      return {
        ...current,
        permissions: current.permissions.length === ALL_ADMIN_PERMISSIONS.length
          ? []
          : [...ALL_ADMIN_PERMISSIONS],
      };
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    if (form.mode === 'create') {
      const { error: createError } = await supabase.rpc('admin_create_member', {
        p_email: form.email.trim(),
        p_password: form.password,
        p_full_name: form.fullName.trim(),
        p_permissions: form.permissions,
      });
      setSaving(false);
      if (createError) {
        setError(createError.message);
        return;
      }
      setNotice(t('admin.adminCreated'));
    } else if (form.userId) {
      const { error: updateError } = await supabase.rpc('admin_update_member', {
        p_user_id: form.userId,
        p_full_name: form.fullName.trim(),
        p_permissions: form.permissions,
        p_is_active: form.isActive,
        p_password: form.password.trim() ? form.password : null,
        p_email: form.email.trim() || null,
      });
      setSaving(false);
      if (updateError) {
        setError(updateError.message);
        return;
      }
      setNotice(t('admin.adminUpdated'));
    }

    setForm(null);
    await loadMembers();
  }

  async function removeMember(member: AdminMember) {
    if (!window.confirm(t('admin.removeAdminConfirm'))) return;
    setError(null);
    setNotice(null);
    const { error: removeError } = await supabase.rpc('admin_remove_member', {
      p_user_id: member.user_id,
    });
    if (removeError) {
      setError(removeError.message);
      return;
    }
    setNotice(t('admin.adminRemoved'));
    await loadMembers();
  }

  const allSelected = form?.permissions.length === ALL_ADMIN_PERMISSIONS.length;

  if (!owner) {
    return (
      <div className="card flex flex-col items-center gap-3 p-10 text-center">
        <ShieldCheck className="h-10 w-10 text-slate-300 dark:text-slate-600" />
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('admin.ownerOnly')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Users className="h-5 w-5 text-navy-600 dark:text-navy-300" /> {t('admin.team')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('admin.teamDesc')}</p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('admin.teamHint')}</p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary shrink-0 !py-2.5">
          <UserPlus className="h-4 w-4" /> {t('admin.addAdmin')}
        </button>
      </div>

      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="h-5 w-5 text-brass-600 dark:text-brass-300" /> {t('admin.ownAccount')}
            <span className="badge-featured">{t('admin.ownerBadge')}</span>
          </h3>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('admin.ownAccountHint')}</p>
          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">
            <Mail className="h-3.5 w-3.5 shrink-0" /> {profile.admin_members?.email ?? '—'}
          </p>
          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-300">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t('admin.ownerProtected')}
          </p>
        </div>
        <button type="button" onClick={openOwn} className="btn-secondary shrink-0 !py-2.5">
          <KeyRound className="h-4 w-4" /> {t('admin.editOwnCredentials')}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Check className="h-4 w-4" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card flex items-center justify-center p-12 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : members.length === 0 ? (
        <div className="card p-10 text-center text-sm text-slate-400">{t('admin.noTeam')}</div>
      ) : (
        <div className="space-y-3">
          {members.map((member) => {
            const name = member.profiles?.full_name || member.email || '—';
            const permissionCount = member.is_owner ? ALL_ADMIN_PERMISSIONS.length : member.permissions.length;
            return (
              <div key={member.user_id} className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-navy-600 to-navy-900 text-sm font-bold text-white">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      <span className="truncate">{name}</span>
                      {member.is_owner && <span className="badge-featured">{t('admin.ownerBadge')}</span>}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        member.is_active
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {member.is_active ? t('admin.activeAdmin') : t('admin.inactiveAdmin')}
                      </span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                      <Mail className="h-3.5 w-3.5 shrink-0" /> {member.email ?? '—'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {member.is_owner ? (
                        <span className="rounded-full bg-brass-400/15 px-2 py-0.5 text-[10px] font-semibold text-brass-700 dark:text-brass-300">
                          {t('admin.allPermissions')}
                        </span>
                      ) : member.permissions.length === 0 ? (
                        <span className="text-[11px] text-slate-400">—</span>
                      ) : (
                        <>
                          {member.permissions.slice(0, 4).map((permission) => (
                            <span key={permission} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-navy-900 dark:text-slate-300">
                              {t(`admin.perm.${permission}`)}
                            </span>
                          ))}
                          {member.permissions.length > 4 && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-navy-900 dark:text-slate-400">
                              +{member.permissions.length - 4}
                            </span>
                          )}
                        </>
                      )}
                      <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-semibold text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
                        {permissionCount} {t('admin.permissionsCount')}
                      </span>
                    </div>
                  </div>
                </div>

                {!member.is_owner && (
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => openEdit(member)} className="btn-secondary !py-2 text-xs">
                      <Pencil className="h-3.5 w-3.5" /> {t('admin.editAdmin')}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMember(member)}
                      className="btn-secondary !p-2 text-red-500"
                      aria-label={t('admin.removeAdmin')}
                      title={t('admin.removeAdmin')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setForm(null)}
          role="dialog"
          aria-modal="true"
          aria-label={form.mode === 'create' ? t('admin.addAdmin') : t('admin.editAdmin')}
        >
          <form
            onSubmit={submit}
            className="card max-h-[92vh] w-full max-w-2xl overflow-y-auto !rounded-2xl p-6 animate-fade-in"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-2">
                <BackArrow onClick={() => setForm(null)} />
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
                    {form.mode === 'create' ? <UserPlus className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
                    {form.mode === 'create' ? t('admin.addAdmin') : t('admin.editAdmin')}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">{t('admin.teamHint')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800"
                aria-label={t('common.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="admin-name">{t('admin.adminName')}</label>
                <input
                  id="admin-name"
                  className="input"
                  required
                  value={form.fullName}
                  onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="admin-email">{t('admin.adminEmail')}</label>
                <input
                  id="admin-email"
                  className="input"
                  type="email"
                  dir="ltr"
                  required
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
                {form.mode === 'edit' && (
                  <p className="mt-1 text-[11px] text-slate-400">{t('admin.adminEmailHint')}</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="admin-password">{t('admin.adminPassword')}</label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
                  <input
                    id="admin-password"
                    className="input ltr:pl-10 rtl:pr-10"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    required={form.mode === 'create'}
                    minLength={form.mode === 'create' ? 8 : undefined}
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                  />
                </div>
                {form.mode === 'edit' && (
                  <p className="mt-1 text-[11px] text-slate-400">{t('admin.passwordKeep')}</p>
                )}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="label !mb-0">{t('admin.adminPermissions')}</label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-navy-600"
                    checked={allSelected}
                    onChange={toggleAllPermissions}
                  />
                  {t('admin.allPermissions')}
                </label>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {ADMIN_PERMISSIONS.map((permission) => (
                  <label
                    key={permission.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition ${
                      form.permissions.includes(permission.key)
                        ? 'border-navy-300 bg-navy-50/70 text-navy-800 dark:border-navy-600 dark:bg-navy-500/10 dark:text-navy-200'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-navy-800 dark:text-slate-300 dark:hover:bg-navy-900'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-navy-600"
                      checked={form.permissions.includes(permission.key)}
                      onChange={() => togglePermission(permission.key)}
                    />
                    <span>{t(permission.labelKey)}</span>
                  </label>
                ))}
              </div>
            </div>

            {form.mode === 'edit' && (
              <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 dark:border-navy-800 dark:text-slate-200">
                <span>{t('admin.activeAdmin')}</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-navy-600"
                  checked={form.isActive}
                  onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                />
              </label>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="btn-secondary">
                {t('common.cancel')}
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {t('admin.saveAdmin')}
              </button>
            </div>
          </form>
        </div>
      )}

      {ownForm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setOwnForm(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t('admin.editOwnCredentials')}
        >
          <form
            onSubmit={submitOwn}
            className="card max-h-[92vh] w-full max-w-xl overflow-y-auto !rounded-2xl p-6 animate-fade-in"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-2">
                <BackArrow onClick={() => setOwnForm(null)} />
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
                    <KeyRound className="h-5 w-5" /> {t('admin.editOwnCredentials')}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">{t('admin.ownAccountHint')}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400" dir="ltr">
                    <Mail className="h-3.5 w-3.5 shrink-0" /> {profile.admin_members?.email ?? '—'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOwnForm(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800"
                aria-label={t('common.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="own-current-password">{t('admin.currentPassword')} *</label>
                <input
                  id="own-current-password"
                  className="input"
                  type="password"
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={ownForm.currentPassword}
                  onChange={(event) => setOwnForm({ ...ownForm, currentPassword: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="own-new-email">{t('admin.newEmail')}</label>
                <input
                  id="own-new-email"
                  className="input"
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  value={ownForm.newEmail}
                  onChange={(event) => setOwnForm({ ...ownForm, newEmail: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="own-new-password">{t('admin.newPassword')}</label>
                <input
                  id="own-new-password"
                  className="input"
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  minLength={8}
                  value={ownForm.newPassword}
                  onChange={(event) => setOwnForm({ ...ownForm, newPassword: event.target.value })}
                />
                <p className="mt-1 text-[11px] text-slate-400">{t('admin.passwordKeep')}</p>
              </div>
            </div>

            {ownError && (
              <div className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
                {ownError}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setOwnForm(null)} className="btn-secondary">
                {t('common.cancel')}
              </button>
              <button type="submit" disabled={ownSaving} className="btn-primary">
                {ownSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
