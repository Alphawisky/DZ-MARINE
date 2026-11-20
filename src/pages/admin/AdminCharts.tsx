import { useUi, localizeName } from '@/lib/i18n';
import { wilayaLabel, type AdminAnalytics, type AdminDashboardSummary } from '@/lib/types';
import { adminLocale } from '@/components/admin/AdminUI';

export function StatusDonut({ data }: { data: AdminDashboardSummary }) {
  const { t } = useUi();
  const segments = [
    { label: t('status.approved'), value: data.approved, color: '#34d399' },
    { label: t('status.pending'), value: data.pending, color: '#fbbf24' },
    { label: t('status.rejected'), value: data.rejected, color: '#f87171' },
    { label: t('status.expired'), value: data.expired, color: '#94a3b8' },
    { label: t('status.draft'), value: data.draft, color: '#60a5fa' },
  ].filter((segment) => segment.value > 0);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  let cursor = 0;
  const gradient = segments.length > 0
    ? segments.map((segment) => {
        const start = (cursor / total) * 100;
        cursor += segment.value;
        const end = (cursor / total) * 100;
        return `${segment.color} ${start}% ${end}%`;
      }).join(', ')
    : 'var(--admin-border) 0% 100%';

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: `conic-gradient(${gradient})` }}>
        <div className="absolute inset-[14%] flex flex-col items-center justify-center rounded-full bg-[var(--admin-panel)] text-center shadow-inner">
          <span className="text-2xl font-extrabold text-[var(--admin-text)]">{total}</span>
          <span className="mt-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">{t('admin.totalListings')}</span>
        </div>
      </div>
      <div className="grid w-full flex-1 gap-2.5">
        {segments.length === 0 ? (
          <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
        ) : segments.map((segment) => (
          <div key={segment.label} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 font-semibold text-[var(--admin-muted)]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
              {segment.label}
            </span>
            <span className="font-extrabold text-[var(--admin-text)]">{segment.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CategoryBars({ data }: { data: AdminDashboardSummary }) {
  const { t, lang } = useUi();
  const categories = [...data.categories].sort((a, b) => b.total - a.total).slice(0, 6);
  const max = Math.max(1, ...categories.map((category) => category.total));
  return (
    <div className="space-y-4">
      {categories.length === 0 ? (
        <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
      ) : categories.map((category) => (
        <div key={category.slug}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-semibold text-[var(--admin-text)]">{localizeName(category, lang)}</span>
            <span className="shrink-0 font-extrabold text-[var(--admin-muted)]">{category.total}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--admin-panel-3)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--admin-accent-strong)] to-[var(--admin-accent)]"
              style={{ width: `${Math.max(3, (category.total / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function GrowthChart({ data }: { data: AdminAnalytics }) {
  const { t, lang } = useUi();
  const points = data.series;
  if (points.length === 0) {
    return <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>;
  }
  const width = 640;
  const height = 210;
  const pad = 12;
  const max = Math.max(1, ...points.map((point) => Math.max(point.users, point.listings)));
  const stepX = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  const toPath = (key: 'users' | 'listings') => points
    .map((point, index) => {
      const x = pad + index * stepX;
      const y = height - pad - (point[key] / max) * (height - pad * 2);
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPath = (key: 'users' | 'listings') => (
    `${toPath(key)} L ${(pad + (points.length - 1) * stepX).toFixed(1)} ${height - pad} L ${pad} ${height - pad} Z`
  );
  const labelFor = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(
    adminLocale(lang), { day: 'numeric', month: 'short' },
  );
  const dayLabels = points.length > 2
    ? [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]]
    : points;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-[var(--admin-muted)]">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> {t('admin.users')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> {t('admin.totalListings')}
        </span>
        <span className="ms-auto text-[10px] font-semibold text-[var(--admin-faint)]">
          {t('admin.analyticsMax')} {max.toLocaleString('fr-DZ')}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full" role="img" aria-label={t('admin.analyticsGrowth')}>
        {[0, 0.5, 1].map((ratio) => {
          const y = height - pad - ratio * (height - pad * 2);
          return (
            <g key={ratio}>
              <line x1={pad} x2={width - pad} y1={y} y2={y} stroke="var(--admin-border)" strokeWidth="1" strokeDasharray={ratio === 0 ? undefined : '4 6'} />
              <text x={width - pad} y={y - 4} textAnchor="end" fontSize="9" fill="var(--admin-faint)">
                {Math.round(max * ratio)}
              </text>
            </g>
          );
        })}
        <path d={areaPath('users')} fill="rgba(251,191,36,0.10)" stroke="none" />
        <path d={areaPath('listings')} fill="rgba(52,211,153,0.10)" stroke="none" />
        <path d={toPath('users')} fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={toPath('listings')} fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between text-[10px] font-semibold text-[var(--admin-faint)]">
        {dayLabels.map((point) => <span key={point.day}>{labelFor(point.day)}</span>)}
      </div>
    </div>
  );
}

export function WilayaBars({ data }: { data: AdminAnalytics }) {
  const { t, lang } = useUi();
  const wilayas = data.wilayas.slice(0, 8);
  const max = Math.max(1, ...wilayas.map((item) => item.total));
  return (
    <div className="space-y-4">
      {wilayas.length === 0 ? (
        <p className="text-xs text-[var(--admin-muted)]">{t('admin.noData')}</p>
      ) : wilayas.map((item) => (
        <div key={item.wilaya}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-semibold text-[var(--admin-text)]">{wilayaLabel(item.wilaya, lang)}</span>
            <span className="shrink-0 font-extrabold text-[var(--admin-muted)]">{item.total}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--admin-panel-3)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-300"
              style={{ width: `${Math.max(3, (item.total / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
