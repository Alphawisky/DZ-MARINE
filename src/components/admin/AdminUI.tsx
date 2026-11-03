import type { ReactNode } from 'react';
import { Loader2, RefreshCw, type LucideIcon } from 'lucide-react';
import { useUi, type Lang } from '@/lib/i18n';

export type AdminTone = 'gold' | 'green' | 'blue' | 'red' | 'amber' | 'purple' | 'slate';

const toneClasses: Record<AdminTone, string> = {
  gold: 'bg-amber-400/10 text-amber-600 ring-amber-400/20 dark:text-amber-300',
  green: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-300',
  blue: 'bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-300',
  red: 'bg-red-500/10 text-red-600 ring-red-500/20 dark:text-red-300',
  amber: 'bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-300',
  purple: 'bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-300',
  slate: 'bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-300',
};

export function AdminPageHeader({
  title,
  subtitle,
  icon: Icon,
  tone = 'gold',
  actions,
  onRefresh,
  refreshing = false,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: AdminTone;
  actions?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const { t } = useUi();
  return (
    <div className="admin-page-header-v2 admin-rise flex flex-col gap-4 border-b border-[var(--admin-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3.5">
        <span className={`admin-icon-tile admin-tile-${tone} h-11 w-11`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--admin-muted)]">
            <span className="admin-pulse-dot" aria-hidden="true" />
            {t('admin.center')}
          </p>
          <h1 className="mt-1 truncate text-2xl font-extrabold text-[var(--admin-text)] sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--admin-muted)]">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-panel-2)] px-3.5 text-xs font-bold text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)] active:scale-95"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {t('admin.refresh')}
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'gold',
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: AdminTone;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`admin-stat-card admin-stat-card-v2 admin-rise admin-tone-${tone} group relative overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5 text-start shadow-[var(--admin-shadow)] transition duration-200 hover:-translate-y-1 hover:border-[var(--admin-border-strong)]`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--admin-muted)]">{label}</p>
          <p className="mt-2 text-3xl font-extrabold leading-none tracking-tight text-[var(--admin-text)] tabular-nums">{value}</p>
          {hint && <p className="mt-2 line-clamp-1 text-xs text-[var(--admin-faint)]">{hint}</p>}
        </div>
        <span className={`admin-icon-tile admin-stat-icon admin-tile-${tone} h-11 w-11`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <span className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[var(--admin-accent)]/60 to-transparent opacity-0 transition duration-300 group-hover:opacity-100" />
    </button>
  );
}

export function AdminSection({
  title,
  subtitle,
  actions,
  children,
  bodyClassName = 'p-5',
  className = '',
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  className?: string;
}) {
  return (
    <section className={`admin-section admin-section-v2 admin-rise rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] shadow-[var(--admin-shadow)] ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--admin-border)] px-5 py-4">
        <div className="flex min-w-0 items-stretch gap-3">
          <span className="admin-section-bar" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[var(--admin-text)]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs leading-5 text-[var(--admin-muted)]">{subtitle}</p>}
          </div>
        </div>
        {actions}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-rise flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-panel-2)] px-6 py-12 text-center">
      <span className="admin-empty-icon flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--admin-panel-3)] text-[var(--admin-muted)]">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-bold text-[var(--admin-text)]">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs leading-6 text-[var(--admin-muted)]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AdminSkeleton({ cards = 4, rows = 0 }: { cards?: number; rows?: number }) {
  return (
    <div className="space-y-4">
      {cards > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: cards }).map((_, index) => (
            <div key={index} className="admin-skeleton h-28 rounded-2xl border border-[var(--admin-border)]" />
          ))}
        </div>
      )}
      {rows > 0 && (
        <div className="space-y-2 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-4">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="admin-skeleton h-14 rounded-xl" />
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminToggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      data-checked={checked}
      className="admin-switch h-6 w-11 disabled:opacity-50"
    >
      <span
        className={`admin-switch-knob absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ${
          checked ? 'ltr:left-[22px] rtl:right-[22px]' : 'ltr:left-0.5 rtl:right-0.5'
        }`}
      />
    </button>
  );
}

export function AdminBadge({ tone = 'slate', children }: { tone?: AdminTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${toneClasses[tone]}`}>
      {children}
    </span>
  );
}

export function AdminSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} />;
}

export function adminLocale(lang: Lang) {
  return lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB';
}

export function formatAdminDate(value: string | Date, lang: Lang, withTime = false) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(adminLocale(lang), withTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' });
}

export function formatAdminMoney(value: number | null | undefined, currency = 'DZD') {
  return `${Number(value ?? 0).toLocaleString('fr-DZ')} ${currency}`;
}

export function AdminPageShell({ children }: { children: ReactNode }) {
  return <div className="admin-page-shell-v2 space-y-6 animate-admin-fade">{children}</div>;
}
