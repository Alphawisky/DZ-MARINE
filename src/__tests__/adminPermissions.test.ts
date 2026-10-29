import { describe, expect, it } from 'vitest';
import {
  ALL_ADMIN_PERMISSIONS,
  adminPermissions,
  canAdmin,
  isAdminOwner,
  isAdminTeamMember,
} from '@/lib/adminPermissions';
import type { AdminMembership, Profile } from '@/lib/types';

function profile(overrides: Partial<AdminMembership> = {}, role: Profile['role'] = 'admin'): Profile {
  const membership: AdminMembership = {
    user_id: 'user-1',
    email: 'admin@example.com',
    is_owner: false,
    permissions: [],
    is_active: true,
    created_by: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
  return {
    id: 'user-1',
    full_name: 'Test User',
    username: 'test_user',
    avatar_url: null,
    wilaya: 'Alger',
    role,
    is_verified: true,
    is_banned: false,
    language: 'ar',
    created_at: '2026-01-01T00:00:00.000Z',
    admin_members: membership,
  };
}

describe('admin permissions', () => {
  it('rejects regular users even if a stale membership exists', () => {
    expect(isAdminTeamMember(profile({}, 'user'))).toBe(false);
  });

  it('rejects inactive admin memberships', () => {
    expect(isAdminTeamMember(profile({ is_active: false }))).toBe(false);
  });

  it('grants owners every permission', () => {
    const owner = profile({ is_owner: true });
    expect(isAdminOwner(owner)).toBe(true);
    expect(adminPermissions(owner)).toEqual(ALL_ADMIN_PERMISSIONS);
    expect(canAdmin(owner, 'manage_users')).toBe(true);
  });

  it('limits team members to their assigned permissions', () => {
    const member = profile({ permissions: ['manage_listings'] });
    expect(canAdmin(member, 'manage_listings')).toBe(true);
    expect(canAdmin(member, 'manage_users')).toBe(false);
  });
});
