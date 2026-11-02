/** Usernames are lowercase Latin letters, numbers and underscores. */
export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string) {
  return USERNAME_RE.test(normalizeUsername(value));
}

/** Maps Supabase auth errors to stable, user-facing translation keys. */
export function authErrorKey(message: string) {
  const value = message.toLowerCase();
  if (value.includes('invalid login') || value.includes('invalid credentials')) return 'auth.invalidCredentials';
  if (value.includes('email not confirmed')) return 'auth.emailNotConfirmed';
  if (value.includes('user already registered') || value.includes('already registered')) return 'auth.emailTaken';
  if (value.includes('duplicate key value violates unique constraint') && value.includes('profiles_username_lower_uidx')) {
    return 'auth.usernameTaken';
  }
  if (value.includes('database error saving new user')) return 'auth.usernameSignupConflict';
  if (value.includes('password should be') || value.includes('password is too short')) return 'auth.passwordMin';
  if (value.includes('rate limit') || value.includes('too many')) return 'auth.tooManyAttempts';
  return null;
}
