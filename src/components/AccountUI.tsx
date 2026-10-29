import { type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Heart,
  Info,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Store,
  type LucideIcon,
} from 'lucide-react';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';

const avatarSizes = {
  sm: 'h-10 w-10 rounded-xl text-sm',
  md: 'h-14 w-14 rounded-2xl text-lg',
  lg: 'h-20 w-20 rounded-3xl text-2xl',
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export function AccountAvatar({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}: {
  name: string;
  avatarUrl?: string | null;
  size?: keyof typeof avatarSizes;
  className?: string;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-ocean-500 via-ocean-700 to-ocean-950 font-extrabold tracking-tight text-white shadow-pub ring-2 ring-white/20 ${avatarSizes[size]} ${className}`}
      aria-hidden="true"
    >
      <span>{initials(name)}</span>
      {avatarUrl && (
        <img
          src={avatarUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
      )}
    </span>
  );
}

export function AccountPageHeader({
  title,
  subtitle,
  icon: Icon,
  eyebrow,
  backTo = '/dashboard',
  fallback = '/',
  actions,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  eyebrow?: string;
  backTo?: string;
  fallback?: string;
  actions?: ReactNode;
}) {
  const { t } = useUi();

  return (
    <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <BackArrow to={backTo} fallback={fallback} />
        <div className="min-w-0">
          <p className="pub-eyebrow flex items-center gap-1.5">
            <Icon className="h-3.5 w-3.5" />
            {eyebrow ?? t('account.eyebrow')}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-[1.7rem]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:pt-1">{actions}</div>}
    </div>
  );
}

export function AccountNav() {
  const { t } = useUi();
  const { pathname } = useLocation();

  const items = [
    { key: 'listings', to: '/dashboard', label: t('dashboard.myListings'), icon: LayoutDashboard },
    { key: 'store', to: '/my-store', label: t('dashboard.myStore'), icon: Store },
    { key: 'settings', to: '/dashboard/settings', label: t('dashboard.settings'), icon: Settings },
    { key: 'favorites', to: '/favorites', label: t('dashboard.favorites'), icon: Heart },
    { key: 'messages', to: '/messages', label: t('msg.title'), icon: MessageSquare },
  ];

  const active = pathname.startsWith('/my-store')
    ? 'store'
    : pathname.startsWith('/dashboard/settings')
      ? 'settings'
      : pathname.startsWith('/favorites')
        ? 'favorites'
        : pathname.startsWith('/messages')
          ? 'messages'
          : 'listings';

  return (
    <nav
      aria-label={t('account.nav')}
      className="mb-5 flex flex-wrap gap-1 rounded-2xl border border-ocean-100/80 bg-white/90 p-1.5 shadow-pub backdrop-blur dark:border-white/10 dark:bg-[#0b1118]/90 sm:flex-nowrap sm:overflow-x-auto"
    >
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <Link
            key={item.key}
            to={item.to}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
              isActive
                ? 'bg-ocean-700 text-white shadow-pub'
                : 'text-slate-600 hover:bg-foam-100 hover:text-ocean-800 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
            }`}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

const noticeTones = {
  success: {
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  error: {
    className: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
    icon: AlertCircle,
  },
  info: {
    className: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200',
    icon: Info,
  },
};

export function AccountNotice({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: keyof typeof noticeTones;
}) {
  const toneConfig = noticeTones[tone];
  const Icon = toneConfig.icon;

  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${toneConfig.className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function AccountEmptyState({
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
    <div className="card flex flex-col items-center gap-4 px-6 py-12 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-ocean-50 to-aqua-50 text-ocean-600 ring-1 ring-ocean-100 dark:from-ocean-500/10 dark:to-aqua-500/10 dark:text-aqua-300 dark:ring-white/10">
        <Icon className="h-7 w-7" />
      </span>
      <div className="max-w-md">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
        {description && (
          <p className="mt-1.5 text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
