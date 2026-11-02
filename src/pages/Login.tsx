import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Anchor, Eye, EyeOff, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { isAdminTeamMember } from '@/lib/adminPermissions';
import type { Profile } from '@/lib/types';
import BackArrow from '@/components/BackArrow';
import { authErrorKey } from '@/lib/usernames';

export default function Login() {
  const { t } = useUi();
  const { refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { from?: string; message?: string } | null;
  const from = state?.from ?? '/';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState<string | null>(state?.message ?? null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const loginIdentifier = identifier.trim();
      let userSignedIn = false;

      if (loginIdentifier.includes('@')) {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: loginIdentifier,
          password,
        });
        if (signInError) {
          const key = authErrorKey(signInError.message);
          setError(key ? t(key) : signInError.message);
          return;
        }
        userSignedIn = !!data.user;
      } else {
        // Username lookup and password verification happen inside the trusted Edge Function.
        // The browser receives only the session tokens, never the account email.
        const { data, error: usernameLoginError } = await supabase.functions.invoke('username-login', {
          body: { username: loginIdentifier, password },
        });
        if (usernameLoginError || !data?.session?.access_token || !data?.session?.refresh_token) {
          setError(t('auth.invalidCredentials'));
          return;
        }

        const { data: sessionData, error: sessionError } = await supabase.auth.setSession(data.session);
        if (sessionError) {
          const key = authErrorKey(sessionError.message);
          setError(key ? t(key) : sessionError.message);
          return;
        }
        userSignedIn = !!sessionData.user;
      }

      if (userSignedIn) {
        const { data: profile, error: profileError } = await supabase.rpc('get_my_profile');
        if (profileError) console.error('[login] profile load failed:', profileError.message);
        if (isAdminTeamMember(profile as Profile | null)) {
          await refreshProfile();
          navigate('/admin', { replace: true });
          return;
        }
      }

      const target = from.startsWith('/') && !from.startsWith('/admin') ? from : '/';
      navigate(target, { replace: true });
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  }

  async function continueWithGoogle() {
    setError(null);
    setOauthLoading(true);
    sessionStorage.setItem('dzmarine_after_auth', from.startsWith('/') ? from : '/');
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    });
    if (oauthError) {
      setOauthLoading(false);
      setError(oauthError.message);
    }
  }

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center overflow-hidden px-4 py-12">
      <div className="hero-gradient absolute inset-0" />
      <div className="card relative w-full max-w-md p-8 animate-slide-up sm:p-10">
        <div className="absolute top-3 ltr:left-2 rtl:right-2">
          <BackArrow fallback="/" />
        </div>
        <div className="mb-8 flex flex-col items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-navy-600 to-navy-900 text-white shadow-lift">
            <Anchor className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white">{t('auth.welcome')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('auth.subtitle')}</p>
        </div>

        {notice && (
          <p className="mb-5 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="label" htmlFor="identifier">{t('auth.emailOrUsername')}</label>
            <input
              id="identifier"
              type="text"
              required
              className="input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('auth.emailOrUsernamePlaceholder')}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{t('auth.emailOrUsernameHint')}</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="label !mb-0" htmlFor="password">{t('auth.password')}</label>
              <Link
                to="/forgot-password"
                className="text-xs font-bold text-navy-600 transition hover:text-navy-800 hover:underline dark:text-brass-300 dark:hover:text-brass-200"
              >
                {t('auth.forgotPassword')}
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                className="input ltr:pr-11 rtl:pl-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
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
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('auth.login')}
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

        <p className="mt-7 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('auth.needAccount')}{' '}
          <Link to="/signup" className="font-bold text-navy-600 hover:underline dark:text-brass-300">
            {t('auth.signup')}
          </Link>
        </p>
      </div>
    </div>
  );
}
