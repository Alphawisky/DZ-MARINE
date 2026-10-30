import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Anchor, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { authErrorKey } from '@/lib/usernames';

type ReadyState = 'loading' | 'ready' | 'invalid';

export default function ResetPassword() {
  const { t } = useUi();
  const navigate = useNavigate();
  const [ready, setReady] = useState<ReadyState>('loading');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!cancelled) setReady(session ? 'ready' : 'invalid');
    });
    return () => { cancelled = true; };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t('auth.passwordMin'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordsMismatch'));
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        const key = authErrorKey(updateError.message);
        setError(key ? t(key) : updateError.message);
        return;
      }
      await supabase.auth.signOut();
      navigate('/login', { replace: true, state: { message: t('auth.passwordUpdated') } });
    } catch {
      setError(t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  if (ready === 'loading') {
    return (
      <div className="container-page flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-navy-500" />
      </div>
    );
  }

  if (ready === 'invalid') {
    return (
      <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
        <div className="card w-full max-w-md p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
            <ShieldCheck className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">{t('auth.resetInvalidTitle')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.resetInvalid')}</p>
          <Link to="/forgot-password" className="btn-primary mt-6 w-full">{t('auth.forgotTitle')}</Link>
          <Link to="/login" className="mt-3 block text-sm font-bold text-navy-600 hover:underline dark:text-brass-300">
            {t('auth.backToLogin')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center overflow-hidden px-4 py-12">
      <div className="hero-gradient absolute inset-0" />
      <div className="card relative w-full max-w-md p-8 animate-slide-up sm:p-10">
        <div className="absolute top-3 ltr:left-2 rtl:right-2">
          <BackArrow fallback="/login" />
        </div>
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-navy-600 to-navy-900 text-white shadow-lift">
            <Anchor className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white">{t('auth.resetTitle')}</h1>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.resetSubtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="new-password">{t('auth.newPassword')}</label>
            <div className="relative">
              <input
                id="new-password"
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
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="confirm-password">{t('auth.confirmPassword')}</label>
            <div className="relative">
              <input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={8}
                className="input ltr:pr-11 rtl:pl-11"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((value) => !value)}
                className="absolute top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ltr:right-2 rtl:left-2 dark:hover:bg-navy-800 dark:hover:text-slate-200"
                aria-label={showConfirm ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}

          <button type="submit" disabled={saving} className="btn-primary w-full !py-3">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('auth.updatePassword')}
          </button>
        </form>
      </div>
    </div>
  );
}
