import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Anchor, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import {
  authErrorKey,
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
} from '@/lib/usernames';

type UsernameState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export default function Signup() {
  const { t } = useUi();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usernameState, setUsernameState] = useState<UsernameState>('idle');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  async function checkUsername() {
    const value = normalizeUsername(username);
    if (!value) {
      setUsernameState('idle');
      return false;
    }
    if (!isValidUsername(value)) {
      setUsernameState('invalid');
      return false;
    }
    setUsernameState('checking');
    try {
      const available = await isUsernameAvailable(value);
      setUsernameState(available ? 'available' : 'taken');
      return available;
    } catch {
      setUsernameState('idle');
      return false;
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!agreed) {
      setError(t('auth.mustAgree'));
      return;
    }

    const normalizedUsername = normalizeUsername(username);
    if (!isValidUsername(normalizedUsername)) {
      setUsernameState('invalid');
      setError(t('auth.usernameInvalid'));
      return;
    }

    setLoading(true);
    try {
      const available = await isUsernameAvailable(normalizedUsername);
      if (!available) {
        setUsernameState('taken');
        setError(t('auth.usernameTaken'));
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim(), username: normalizedUsername } },
      });

      if (signUpError) {
        const key = authErrorKey(signUpError.message);
        setError(key ? t(key) : signUpError.message);
        return;
      }
      if (!data.session) {
        setAwaitingConfirmation(true);
        return;
      }
      navigate('/');
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  }

  async function continueWithGoogle() {
    setError(null);
    setOauthLoading(true);
    sessionStorage.setItem('dzmarine_after_auth', '/');
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    });
    if (oauthError) {
      setOauthLoading(false);
      setError(oauthError.message);
    }
  }

  if (awaitingConfirmation) {
    return (
      <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
        <div className="card w-full max-w-md p-8 text-center animate-fade-in">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
            <MailCheck className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">{t('auth.checkEmailTitle')}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.checkEmailDesc')}</p>
          <p dir="ltr" className="mt-3 break-all text-sm font-semibold text-navy-700 dark:text-brass-300">{email}</p>
          <Link to="/login" className="btn-primary mt-6 w-full">{t('auth.login')}</Link>
        </div>
      </div>
    );
  }

  const usernameMessage = {
    idle: t('auth.usernameHint'),
    checking: t('auth.checkingUsername'),
    available: t('auth.usernameAvailable'),
    taken: t('auth.usernameTaken'),
    invalid: t('auth.usernameInvalid'),
  }[usernameState];

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="card relative w-full max-w-md p-8 animate-fade-in">
        <div className="absolute top-3 ltr:left-2 rtl:right-2">
          <BackArrow fallback="/" />
        </div>
        <div className="mb-6 flex flex-col items-center gap-2">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-600 text-white">
            <Anchor className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('auth.signup')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('auth.subtitle')}</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="fullName">{t('auth.fullName')}</label>
            <input
              id="fullName" type="text" required minLength={2} className="input" value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
          </div>

          <div>
            <label className="label" htmlFor="username">{t('auth.username')}</label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 ltr:left-3.5 rtl:right-3.5">@</span>
              <input
                id="username"
                type="text"
                required
                className="input ltr:pl-8 rtl:pr-8"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.toLowerCase());
                  setUsernameState('idle');
                }}
                onBlur={() => void checkUsername()}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={30}
                placeholder={t('auth.usernamePlaceholder')}
              />
            </div>
            <p className={`mt-1.5 text-[11px] leading-relaxed ${
              usernameState === 'available'
                ? 'text-emerald-600 dark:text-emerald-400'
                : usernameState === 'taken' || usernameState === 'invalid'
                  ? 'text-red-500'
                  : 'text-slate-400'
            }`}>
              {usernameState === 'checking' && <Loader2 className="me-1 inline h-3 w-3 animate-spin" />}
              {usernameMessage}
            </p>
          </div>

          <div>
            <label className="label" htmlFor="email">{t('auth.email')}</label>
            <input
              id="email" type="email" required className="input" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email"
            />
          </div>

          <div>
            <label className="label" htmlFor="password">{t('auth.password')}</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                className="input ltr:pr-11 rtl:pl-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ltr:right-2 rtl:left-2 dark:hover:bg-navy-800 dark:hover:text-slate-200"
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                title={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">{t('auth.passwordMin')}</p>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600 dark:border-navy-800 dark:bg-navy-950/60 dark:text-slate-300">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-navy-600 focus:ring-navy-500 dark:border-navy-700 dark:bg-navy-900"
            />
            <span>
              {t('auth.termsAgree')}{' '}
              <Link to="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-700 underline-offset-2 hover:underline dark:text-brass-300">
                {t('auth.terms')}
              </Link>{' '}
              {t('auth.and')}{' '}
              <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-700 underline-offset-2 hover:underline dark:text-brass-300">
                {t('auth.privacy')}
              </Link>
            </span>
          </label>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('auth.signup')}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200 dark:bg-navy-800" />
          <span className="text-xs font-medium text-slate-400">{t('auth.or')}</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-navy-800" />
        </div>
        <button
          type="button"
          onClick={continueWithGoogle}
          disabled={oauthLoading}
          className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100 dark:hover:bg-navy-800"
        >
          {oauthLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
            </svg>
          )}
          {t('auth.google')}
        </button>
        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('auth.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-navy-600 hover:underline dark:text-navy-400">
            {t('auth.login')}
          </Link>
        </p>
      </div>
    </div>
  );
}
