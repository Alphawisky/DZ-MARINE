import type { Profile } from '@/lib/types';

export const ADMIN_PERMISSIONS = [
  { key: 'view_stats', labelKey: 'admin.perm.view_stats' },
  { key: 'manage_listings', labelKey: 'admin.perm.manage_listings' },
  { key: 'manage_stores', labelKey: 'admin.perm.manage_stores' },
  { key: 'manage_users', labelKey: 'admin.perm.manage_users' },
  { key: 'manage_payments', labelKey: 'admin.perm.manage_payments' },
  { key: 'manage_plans', labelKey: 'admin.perm.manage_plans' },
  { key: 'manage_subscriptions', labelKey: 'admin.perm.manage_subscriptions' },
  { key: 'manage_comments', labelKey: 'admin.perm.manage_comments' },
  { key: 'manage_reports', labelKey: 'admin.perm.manage_reports' },
  { key: 'manage_directory', labelKey: 'admin.perm.manage_directory' },
  { key: 'manage_settings', labelKey: 'admin.perm.manage_settings' },
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]['key'];

export const ALL_ADMIN_PERMISSIONS = ADMIN_PERMISSIONS.map((p) => p.key) as AdminPermission[];

export function isAdminTeamMember(profile: Profile | null | undefined) {
  return Boolean(
    profile?.role === 'admin'
    && profile.admin_members
    && profile.admin_members.is_active
  );
}

export function isAdminOwner(profile: Profile | null | undefined) {
  return Boolean(
    isAdminTeamMember(profile)
    && profile?.admin_members?.is_owner
  );
}

export function adminPermissions(profile: Profile | null | undefined): AdminPermission[] {
  if (!isAdminTeamMember(profile)) return [];
  if (profile?.admin_members?.is_owner) return ALL_ADMIN_PERMISSIONS;
  const current = profile?.admin_members?.permissions ?? [];
  return ALL_ADMIN_PERMISSIONS.filter((p) => current.includes(p));
}

export function canAdmin(profile: Profile | null | undefined, permission: AdminPermission) {
  if (!isAdminTeamMember(profile)) return false;
  return Boolean(profile?.admin_members?.is_owner)
    || Boolean(profile?.admin_members?.permissions?.includes(permission));
}
