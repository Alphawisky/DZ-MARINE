import { describe, expect, it } from 'vitest';

import {
  authErrorKey,
  isValidUsername,
  normalizeUsername,
} from '@/lib/usernames';

describe('username login helpers', () => {
  it('normalizes and validates usernames', () => {
    expect(normalizeUsername('  DZ_Marine  ')).toBe('dz_marine');
    expect(isValidUsername('dz_marine')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('bad-name')).toBe(false);
  });

  it('maps common Supabase auth failures to translation keys', () => {
    expect(authErrorKey('Invalid login credentials')).toBe('auth.invalidCredentials');
    expect(authErrorKey('Email not confirmed')).toBe('auth.emailNotConfirmed');
    expect(authErrorKey('User already registered')).toBe('auth.emailTaken');
    expect(authErrorKey('duplicate key value violates unique constraint profiles_username_lower_uidx')).toBe('auth.usernameTaken');
    expect(authErrorKey('Database error saving new user')).toBe('auth.signupDatabaseError');
    expect(authErrorKey('Unknown failure')).toBeNull();
  });
});
