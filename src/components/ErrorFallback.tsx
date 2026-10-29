import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { useUi } from '@/lib/i18n';

export default function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useUi();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-foam-100 px-4 py-12 dark:bg-[#05080c]">
      <div className="pointer-events-none absolute -top-32 h-96 w-96 rounded-full bg-ocean-200/40 blur-3xl ltr:-right-24 rtl:-left-24 dark:bg-ocean-500/10" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-40 h-96 w-96 rounded-full bg-aqua-200/30 blur-3xl ltr:-left-24 rtl:-right-24 dark:bg-aqua-500/10" aria-hidden="true" />

      <div className="card relative w-full max-w-lg overflow-hidden p-8 text-center">
        <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-ocean-500 via-aqua-400 to-sand-400" aria-hidden="true" />
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400">
          <AlertTriangle className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">{t('error.title')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('error.desc')}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <button type="button" onClick={onRetry} className="btn-primary">
            <RotateCcw className="h-4 w-4" /> {t('error.reload')}
          </button>
          <a href="/" className="btn-secondary">
            <Home className="h-4 w-4" /> {t('error.home')}
          </a>
        </div>
      </div>
    </div>
  );
}
