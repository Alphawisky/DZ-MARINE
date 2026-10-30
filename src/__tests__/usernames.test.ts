import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(async (name: string) => {
      if (name === 'username_available') return { data: false, error: null };
      if (name === 'resolve_login_email') return { data: 'user@example.com', error: null };
      return { data: null, error: null };
    }),
  },
}));

import {
  authErrorKey,
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
  resolveLoginEmail,
} from '@/lib/usernames';

describe('username login helpers', () => {
  it('normalizes and validates usernames', () => {
    expect(normalizeUsername('  DZ_Marine  ')).toBe('dz_marine');
    expect(isValidUsername('dz_marine')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('bad-name')).toBe(false);
  });

  it('rejects an unavailable username', async () => {
    await expect(isUsernameAvailable('taken_name')).resolves.toBe(false);
  });

  it('resolves a login email from a username', async () => {
    await expect(resolveLoginEmail('  DZ_Marine ')).resolves.toBe('user@example.com');
  });

  it('maps common Supabase auth failures to translation keys', () => {
    expect(authErrorKey('Invalid login credentials')).toBe('auth.invalidCredentials');
    expect(authErrorKey('Email not confirmed')).toBe('auth.emailNotConfirmed');
    expect(authErrorKey('User already registered')).toBe('auth.emailTaken');
    expect(authErrorKey('Unknown failure')).toBeNull();
  });
});
