import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutDashboard, ShieldCheck, Ship, Star, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import {
  AdminPageShell,
  AdminPageHeader,
  AdminStatCard,
  AdminSection,
  AdminSkeleton,
  type AdminTone,
} from '@/components/admin/AdminUI';
import { usePageMeta } from '@/lib/seo';

type DashboardSummary = {
  users?: number;
  verified_users?: number;
  listings_total?: number;
  approved?: number;
  pending?: number;
  featured?: number;
};

const TABS = ['overview', 'stats'] as const;
type TabKey = (typeof TABS)[number];

export default function Overview() {
  const { t } = useUi();
  const [searchParams, setSearchParams] = useSearchParams();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const allowedTabs = useMemo(() => TABS as readonly string[], []);
  const tabParam = searchParams.get('tab');
  const tab: TabKey = allowedTabs.includes(tabParam ?? '') ? (tabParam as TabKey) : 'overview';

  usePageMeta({
    title: `${t('admin.overview')} — DZ Marine`,
    description: t('admin.stats'),
    noindex: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_dashboard_summary');
      if (error) throw error;
      setSummary((data as DashboardSummary) ?? null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function selectTab(next: TabKey) {
    const params = new URLSearchParams(searchParams);
    if (next === 'overview') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  }

  const statCards: { label: string; value: number; hint?: string; icon: typeof Users; tone: AdminTone }[] = [
    {
      label: t('admin.users'),
      value: summary?.users ?? 0,
      hint: summary ? `${summary.verified_users ?? 0} ${t('admin.verified')}` : undefined,
      icon: Users,
      tone: 'blue',
    },
    {
      label: t('admin.totalListings'),
      value: summary?.listings_total ?? 0,
      hint: summary ? `${summary.approved ?? 0} ${t('status.approved')}` : undefined,
      icon: Ship,
      tone: 'gold',
    },
    {
      label: t('status.pending'),
      value: summary?.pending ?? 0,
      icon: ShieldCheck,
      tone: 'amber',
    },
    {
      label: t('admin.featured'),
      value: summary?.featured ?? 0,
      icon: Star,
      tone: 'green',
    },
  ];

  return (
    <AdminPageShell>
      <div className="animate-admin-fade">
        <AdminPageHeader
          title={t('admin.overview')}
          subtitle={t('admin.stats')}
          icon={LayoutDashboard}
          tone="gold"
          onRefresh={load}
          refreshing={loading}
        />

        <div role="tablist" aria-label={t('admin.overview')} className="mb-5 flex flex-wrap gap-2">
          {TABS.map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition duration-200 ${
                  active
                    ? 'border-transparent bg-[var(--admin-primary)] text-[var(--admin-primary-contrast)] shadow-[0_10px_24px_-14px_rgb(228_198_99_/_0.65)]'
                    : 'border-[var(--admin-border)] bg-[var(--admin-panel-2)] text-[var(--admin-muted)] hover:border-[var(--admin-border-strong)] hover:bg-[var(--admin-panel-3)] hover:text-[var(--admin-text)]'
                }`}
              >
                {key === 'overview' ? <LayoutDashboard className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                {key === 'overview' ? t('admin.overview') : t('admin.stats')}
              </button>
            );
          })}
        </div>

        {loading ? (
          <AdminSkeleton cards={4} rows={3} />
        ) : tab === 'overview' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map(({ label, value, hint, icon, tone }) => (
              <AdminStatCard key={label} label={label} value={value} hint={hint} icon={icon} tone={tone} />
            ))}
          </div>
        ) : (
          <AdminSection title={t('admin.stats')} subtitle={t('admin.overview')}>
            <div className="grid gap-4 sm:grid-cols-2">
              {statCards.map(({ label, value, hint, icon, tone }) => (
                <AdminStatCard key={label} label={label} value={value} hint={hint} icon={icon} tone={tone} />
              ))}
            </div>
          </AdminSection>
        )}
      </div>
    </AdminPageShell>
  );
}
