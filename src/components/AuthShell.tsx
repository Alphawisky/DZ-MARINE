import type { InputHTMLAttributes, ReactNode } from 'react';
import {
  AlertCircle,
  Anchor,
  BadgeCheck,
  CheckCircle2,
  Info,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Store,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { useUi } from '@/lib/i18n';

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  panelTitle?: string;
  panelText?: string;
};

/**
 * Shared split layout for every authentication screen. The marine panel is
 * decorative only: all actions live in the form column and keep their original
 * Supabase handlers in the page components.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  panelTitle,
  panelText,
}: AuthShellProps) {
  const { t } = useUi();

  const points = [
    { icon: ShieldCheck, label: t('auth.panelPoint1') },
    { icon: Store, label: t('auth.panelPoint2') },
    { icon: MessageSquare, label: t('auth.panelPoint3') },
  ];

  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118]">
      <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <aside className="relative overflow-hidden bg-ocean-950 p-5 text-white sm:p-7 lg:flex lg:flex-col lg:justify-between lg:p-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-aqua-400/15 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-aqua-500/10 to-transparent" />
          <Waves aria-hidden="true" className="pointer-events-none absolute -bottom-6 left-1/2 h-36 w-72 -translate-x-1/2 text-white/[0.06]" strokeWidth={0.8} />

          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-ocean-500 via-ocean-700 to-ocean-950 text-white shadow-pub-lg ring-1 ring-white/20">
                <Anchor className="h-6 w-6" />
                <span className="absolute -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-aqua-400 ring-2 ring-ocean-950">
                  <Waves className="h-2.5 w-2.5 text-ocean-950" />
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-lg font-black tracking-tight">DZ Marine</p>
                <p className="mt-0.5 hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-aqua-300 sm:block">
                  {t('shell.trusted')}
                </p>
              </div>
            </div>

            <h2 className="mt-5 max-w-sm text-xl font-black leading-tight tracking-tight sm:mt-7 sm:text-2xl lg:text-3xl">
              {panelTitle ?? t('auth.welcome')}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-200/80">
              {panelText ?? t('auth.subtitle')}
            </p>

            <ul className="mt-6 hidden space-y-2.5 sm:block">
              {points.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-start gap-2.5 text-xs font-medium leading-5 text-slate-200/85">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-aqua-300">
                    <Icon className="h-3 w-3" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-8 hidden items-center gap-2 text-[11px] font-semibold text-white/55 lg:flex">
            <BadgeCheck className="h-3.5 w-3.5 text-aqua-300" />
            DZ Marine · Algérie
          </div>
        </aside>

        <div className="min-w-0 p-5 sm:p-8 lg:p-10">
          <div className="mx-auto w-full max-w-md">
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
            <div className={subtitle ? 'mt-6' : 'mt-7'}>{children}</div>
            {footer && (
              <div className="mt-6 border-t border-slate-100 pt-5 dark:border-white/10">{footer}</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

type AuthFieldProps = {
  id: string;
  label: string;
  icon: LucideIcon;
  labelAction?: ReactNode;
  right?: ReactNode;
  hint?: ReactNode;
  hintTone?: 'muted' | 'success' | 'error';
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'>;

export function AuthField({
  id,
  label,
  icon: Icon,
  labelAction,
  right,
  hint,
  hintTone = 'muted',
  className = '',
  ...inputProps
}: AuthFieldProps) {
  const hintClass =
    hintTone === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : hintTone === 'error'
        ? 'text-red-500 dark:text-red-400'
        : 'text-slate-400 dark:text-slate-500';

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label className="label !mb-0" htmlFor={id}>{label}</label>
        {labelAction}
      </div>
      <div className="relative">
        <Icon className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ltr:left-3.5 rtl:right-3.5" />
        <input
          id={id}
          className={`input h-12 rounded-xl ltr:pl-10 rtl:pr-10 ${right ? 'ltr:pr-11 rtl:pl-11' : ''} ${className}`}
          {...inputProps}
        />
        {right && (
          <span className="absolute top-1/2 -translate-y-1/2 ltr:right-2 rtl:left-2">{right}</span>
        )}
      </div>
      {hint && <p className={`mt-1.5 text-[11px] leading-relaxed ${hintClass}`}>{hint}</p>}
    </div>
  );
}

type AuthAlertProps = {
  tone?: 'error' | 'success' | 'info';
  children: ReactNode;
};

export function AuthAlert({ tone = 'error', children }: AuthAlertProps) {
  const toneClass =
    tone === 'success'
      ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
      : tone === 'info'
        ? 'border-ocean-200/80 bg-ocean-50 text-ocean-800 dark:border-aqua-500/20 dark:bg-aqua-500/10 dark:text-aqua-200'
        : 'border-red-200/80 bg-red-50 text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400';
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;

  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-6 ${toneClass}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

type AuthGoogleButtonProps = {
  label: string;
  loading: boolean;
  onClick: () => void;
};

export function AuthGoogleButton({ label, loading, onClick }: AuthGoogleButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-pub transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-white/20 dark:hover:bg-white/10"
    >
      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
        </svg>
      )}
      {label}
    </button>
  );
}

type AuthDividerProps = { label: string };

export function AuthDivider({ label }: AuthDividerProps) {
  return (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
    </div>
  );
}
