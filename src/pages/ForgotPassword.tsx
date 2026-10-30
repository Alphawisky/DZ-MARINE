import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Anchor, Loader2, MailCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { authErrorKey } from '@/lib/usernames';

export default function ForgotPassword() {
  const { t } = useUi();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      sessionStorage.setItem('dzmarine_after_auth', '/reset-password');
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + '/auth/callback',
      });
      if (resetError) {
        const key = authErrorKey(resetError.message);
        setError(key ? t(key) : resetError.message);
        return;
      }
      setSent(true);
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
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
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white">{t('auth.forgotTitle')}</h1>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.forgotSubtitle')}</p>
        </div>

        {sent ? (
          <div className="text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <MailCheck className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">{t('auth.resetSentTitle')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.resetSentDesc')}</p>
            <p dir="ltr" className="mt-3 break-all text-sm font-semibold text-navy-700 dark:text-brass-300">{email}</p>
            <Link to="/login" className="btn-primary mt-6 w-full">{t('auth.backToLogin')}</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="label" htmlFor="reset-email">{t('auth.email')}</label>
              <input
                id="reset-email"
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('auth.sendReset')}
            </button>
            <Link to="/login" className="flex items-center justify-center gap-1 text-sm font-bold text-navy-600 hover:underline dark:text-brass-300">
              {t('auth.backToLogin')}
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
