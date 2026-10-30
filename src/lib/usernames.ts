import { supabase } from '@/lib/supabase';

/** Usernames are lowercase Latin letters, numbers and underscores. */
export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string) {
  return USERNAME_RE.test(normalizeUsername(value));
}

/** Returns true when the username is free (or belongs to the signed-in user). */
export async function isUsernameAvailable(value: string) {
  const username = normalizeUsername(value);
  if (!isValidUsername(username)) return false;

  const { data, error } = await supabase.rpc('username_available', { p_username: username });
  if (error) throw error;
  return data === true;
}

/** Resolves a username to the auth email used by signInWithPassword. */
export async function resolveLoginEmail(username: string) {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;

  const { data, error } = await supabase.rpc('resolve_login_email', { p_username: normalized });
  if (error) throw error;
  return typeof data === 'string' && data.length > 0 ? data : null;
}

/** Maps Supabase auth errors to stable, user-facing translation keys. */
export function authErrorKey(message: string) {
  const value = message.toLowerCase();
  if (value.includes('invalid login') || value.includes('invalid credentials')) return 'auth.invalidCredentials';
  if (value.includes('email not confirmed')) return 'auth.emailNotConfirmed';
  if (value.includes('user already registered') || value.includes('already registered')) return 'auth.emailTaken';
  if (value.includes('password should be') || value.includes('password is too short')) return 'auth.passwordMin';
  if (value.includes('rate limit') || value.includes('too many')) return 'auth.tooManyAttempts';
  return null;
}
