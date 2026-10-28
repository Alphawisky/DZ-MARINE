import { useEffect, useState } from 'react';
import {
  Anchor,
  Building2,
  ExternalLink,
  FileText,
  Globe,
  LifeBuoy,
  MapPin,
  Phone,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import type { DirectoryEntry } from '@/lib/types';
import { wilayaLabel } from '@/lib/types';
import { usePageMeta } from '@/lib/seo';

const TABS = [
  { key: 'port', icon: Anchor, labelKey: 'dir.ports' },
  { key: 'directorate', icon: Building2, labelKey: 'dir.directorates' },
  { key: 'rescue_center', icon: LifeBuoy, labelKey: 'dir.rescue' },
  { key: 'safety', icon: ShieldCheck, labelKey: 'dir.safety' },
  { key: 'document', icon: FileText, labelKey: 'dir.documents' },
] as const;

export default function Directory() {
  const { t, lang } = useUi();
  usePageMeta({
    title: `${t('nav.directory')} — DZ Marine`,
    description: t('meta.directory'),
    canonical: '/directory',
  });
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('port');
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    supabase
      .from('directory_entries')
      .select('*')
      .eq('type', tab)
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        setEntries(data ?? []);
        setLoading(false);
      });
  }, [tab]);

  const activeTab = TABS.find((item) => item.key === tab) ?? TABS[0];

  return (
    <div className="container-page py-5 sm:py-8">
      <div className="mb-4">
        <BackArrow showLabel />
      </div>

      <section className="relative overflow-hidden rounded-3xl border border-ocean-900/60 bg-ocean-950 px-5 py-7 text-white shadow-pub-lg sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-aqua-400/20 blur-3xl" />
        <Waves className="pointer-events-none absolute -bottom-8 right-6 h-40 w-40 text-white/[0.06]" strokeWidth={0.8} />

        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-end">
          <div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t('dir.title')}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200/80">{t('dir.subtitle')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5 text-aqua-300" />
                {t('shell.trusted')}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 shadow-lg backdrop-blur">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500 text-white shadow-lg shadow-red-950/30">
                <Phone className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-white/60">{t('dir.emergency')}</p>
                <p className="text-2xl font-black leading-tight text-white">1054</p>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-white/65">{t('dir.1054')}</p>
            <a
              href="tel:1054"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-red-600 shadow-sm transition hover:bg-red-50 active:scale-[0.99]"
            >
              <Phone className="h-4 w-4" />
              {t('dir.call')}
            </a>
          </div>
        </div>
      </section>

      {/* Sidebar layout: categories on the side (large screens) */}
      <div className="mt-6 grid items-start gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
        {/* Mobile: horizontal chips */}
        <div
          className="flex gap-2 overflow-x-auto pb-1 md:hidden"
          role="tablist"
          aria-label={t('dir.title')}
        >
          {TABS.map((tabDef) => {
            const active = tab === tabDef.key;
            return (
              <button
                key={tabDef.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(tabDef.key)}
                className={`flex shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-3 text-xs font-bold transition ${
                  active
                    ? 'border-ocean-700 bg-ocean-700 text-white shadow-pub'
                    : 'border-slate-200/90 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-800 dark:border-white/10 dark:bg-[#0b1118] dark:text-slate-300 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10 dark:hover:text-aqua-200'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    active ? 'bg-white/15 text-white' : 'bg-ocean-50 text-ocean-600 dark:bg-white/5 dark:text-aqua-300'
                  }`}
                >
                  <tabDef.icon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">{t(tabDef.labelKey)}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop: vertical category sidebar */}
        <aside className="hidden md:block md:sticky md:top-24" aria-label={t('dir.title')}>
          <nav
            role="tablist"
            aria-orientation="vertical"
            className="rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
          >
            {TABS.map((tabDef) => {
              const active = tab === tabDef.key;
              return (
                <button
                  key={tabDef.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(tabDef.key)}
                  className={`pub-nav-link w-full !justify-start !rounded-xl ${
                    active ? 'is-active' : ''
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-ocean-700/10 text-ocean-700 dark:bg-aqua-500/15 dark:text-aqua-300' : 'bg-ocean-50 text-ocean-600 dark:bg-white/5 dark:text-aqua-300'
                    }`}
                  >
                    <tabDef.icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{t(tabDef.labelKey)}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="min-w-0">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="pub-eyebrow">{t('nav.directory')}</p>
          <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t(activeTab.labelKey)}</h2>
        </div>
        {!loading && (
          <span className="pub-chip">
            {entries.length} {t('listings.results')}
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
              aria-hidden="true"
            >
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 animate-pulse rounded-2xl bg-slate-200/75 dark:bg-white/5" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                  <div className="h-2.5 w-1/2 animate-pulse rounded-full bg-slate-200/60 dark:bg-white/5" />
                </div>
              </div>
              <div className="mt-4 h-2.5 w-full animate-pulse rounded-full bg-slate-100 dark:bg-white/5" />
              <div className="mt-2 h-2.5 w-4/5 animate-pulse rounded-full bg-slate-100 dark:bg-white/5" />
            </div>
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
            <activeTab.icon className="h-7 w-7" />
          </span>
          <h3 className="mt-4 text-lg font-extrabold text-slate-800 dark:text-slate-100">{t('listings.noResults')}</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{t('dir.empty')}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="card-hover rounded-2xl border border-slate-200/90 bg-white p-5 shadow-pub dark:border-white/10 dark:bg-[#0b1118]"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
                  <activeTab.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-ocean-600 dark:text-aqua-400">
                    {t(activeTab.labelKey)}
                  </p>
                  <h3 className="mt-0.5 text-sm font-extrabold leading-6 text-slate-800 dark:text-slate-100">{entry.name}</h3>
                  {entry.wilaya && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3 w-3 shrink-0 text-ocean-400 dark:text-aqua-500" />
                      {wilayaLabel(entry.wilaya, lang)}
                    </p>
                  )}
                  {entry.address && (
                    <p className="mt-0.5 flex items-start gap-1 text-[11px] leading-5 text-slate-400 dark:text-slate-500">
                      <Building2 className="mt-0.5 h-3 w-3 shrink-0" />
                      {entry.address}
                    </p>
                  )}
                </div>
              </div>

              {entry.content && (
                <p className="mt-3 line-clamp-4 text-xs leading-6 text-slate-600 dark:text-slate-300">{entry.content}</p>
              )}

              {(entry.phone || entry.url) && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-white/5">
                  {entry.phone && (
                    <a
                      href={`tel:${entry.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700 transition hover:-translate-y-0.5 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span dir="ltr">{entry.phone}</span>
                    </a>
                  )}
                  {entry.url && (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1.5 rounded-full border border-ocean-200 bg-ocean-50 px-3 py-2 text-[11px] font-bold text-ocean-700 transition hover:-translate-y-0.5 hover:bg-ocean-100 dark:border-aqua-500/25 dark:bg-aqua-500/10 dark:text-aqua-300 dark:hover:bg-aqua-500/15"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {t('dir.website')}
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
        </section>
      </div>
    </div>
  );
}
