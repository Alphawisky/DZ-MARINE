import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  CornerDownLeft,
  Heart,
  Home,
  LayoutDashboard,
  LayoutGrid,
  Moon,
  PlusCircle,
  Search,
  Store,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, type Lang } from '@/lib/i18n';
import { wilayaLabel } from '@/lib/types';

type PaletteListing = {
  id: string;
  title: string;
  price: number | null;
  wilaya: string;
  listing_images: { url: string }[] | null;
};

type ActionItem = {
  kind: 'action';
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void;
};

type ListingItem = {
  kind: 'listing';
  id: string;
  label: string;
  hint: string;
  image: string | null;
  run: () => void;
};

type PaletteItem = ActionItem | ListingItem;

const LANGS: { code: Lang; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

/**
 * Global command palette (Ctrl+K / Cmd+K) mounted once in Layout.
 * Navigation actions, theme + language toggles, and a debounced
 * real Supabase search over approved listings. Works in RTL;
 * Escape closes, arrows + Enter navigate the results.
 */
export default function CommandPalette() {
  const { t, lang, setLang, theme, toggleTheme } = useUi();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PaletteListing[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setResults([]);
    setActiveIndex(0);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const isPaletteKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if (isPaletteKey) {
        event.preventDefault();
        setOpen((prev) => {
          if (prev) {
            setQuery('');
            setResults([]);
            setActiveIndex(0);
          }
          return !prev;
        });
        return;
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open ]);

  // Debounced real search over approved listings.
  useEffect(() => {
    const term = query.trim();
    if (!open || term.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const handle = window.setTimeout(async () => {
      const { data } = await supabase
        .from('listings')
        .select('id, title, price, wilaya, listing_images(url)')
        .eq('status', 'approved')
        .ilike('title', `%${term}%`)
        .order('refreshed_at', { ascending: false })
        .limit(6);
      setResults((data ?? []) as PaletteListing[]);
      setSearching(false);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query, open]);

  const actions = useMemo<ActionItem[]>(() => {
    const go = (to: string) => () => {
      close();
      navigate(to);
    };
    const base: ActionItem[] = [
      { kind: 'action', id: 'home', label: t('nav.home'), icon: Home, run: go('/') },
      { kind: 'action', id: 'listings', label: t('nav.listings'), icon: LayoutGrid, run: go('/listings') },
      { kind: 'action', id: 'stores', label: t('nav.stores'), icon: Store, run: go('/stores') },
      { kind: 'action', id: 'plans', label: t('monetize.plans'), icon: LayoutGrid, run: go('/dashboard/plans') },
      { kind: 'action', id: 'directory', label: t('nav.directory'), icon: Compass, run: go('/directory') },
      { kind: 'action', id: 'favorites', label: t('dashboard.favorites'), icon: Heart, run: go('/favorites') },
      { kind: 'action', id: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, run: go('/dashboard') },
      { kind: 'action', id: 'create', label: t('nav.addListing'), icon: PlusCircle, run: go('/create-listing') },
      {
        kind: 'action',
        id: 'theme',
        label: t('v2.palette.theme'),
        icon: theme === 'light' ? Moon : Sun,
        run: () => {
          toggleTheme();
          close();
        },
      },
      ...LANGS.filter((l) => l.code !== lang).map((l) => ({
        kind: 'action' as const,
        id: `lang-${l.code}`,
        label: l.label,
        hint: t('v2.palette.language'),
        icon: Compass,
        run: () => {
          setLang(l.code);
          close();
        },
      })),
    ];
    const term = query.trim().toLowerCase();
    if (!term) return base;
    return base.filter((action) => action.label.toLowerCase().includes(term));
  }, [query, t, lang, theme, toggleTheme, setLang, navigate, close]);

  const items: PaletteItem[] = useMemo(() => {
    const listingItems: ListingItem[] = results.map((listing) => ({
      kind: 'listing',
      id: listing.id,
      label: listing.title,
      hint: `${listing.price != null ? `${Number(listing.price).toLocaleString()} ${t('common.dzd')}` : t('create.free')} · ${wilayaLabel(listing.wilaya, lang)}`,
      image: listing.listing_images?.[0]?.url ?? null,
      run: () => {
        close();
        navigate(`/listings/${listing.id}`);
      },
    }));
    return [...actions, ...listingItems];
  }, [actions, results, t, lang, navigate, close]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, results.length]);

  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (items.length === 0 ? 0 : (prev - 1 + items.length) % items.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      items[activeIndex]?.run();
    }
  }

  if (!open) return null;

  const actionCount = actions.length;

  return (
    <div className="fixed inset-0 z-[90]">
      <div
        className="absolute inset-0 animate-fade-in bg-ocean-950/55 backdrop-blur-[2px]"
        onClick={close}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('v2.palette.placeholder')}
        className="absolute inset-x-3 top-4 mx-auto w-auto animate-slide-up overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:top-[12vh] sm:w-[min(92vw,560px)] sm:ltr:left-1/2 sm:ltr:-translate-x-1/2 sm:rtl:right-1/2 sm:rtl:translate-x-1/2 dark:border-white/10 dark:bg-[#0b1118]"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 dark:border-white/5">
          <Search className="h-4 w-4 shrink-0 text-ocean-400 dark:text-aqua-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('v2.palette.placeholder')}
            aria-label={t('v2.palette.placeholder')}
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls="command-palette-list"
            aria-activedescendant={items[activeIndex] ? `palette-item-${items[activeIndex].id}` : undefined}
            className="h-12 min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {searching && (
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ocean-200 border-t-ocean-600 dark:border-white/10 dark:border-t-aqua-400" aria-label={t('common.loading')} />
          )}
          <button
            type="button"
            onClick={close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5 dark:hover:text-slate-200"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          id="command-palette-list"
          ref={listRef}
          role="listbox"
          className="max-h-[55vh] overflow-y-auto p-1.5"
        >
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {query.trim().length >= 2 ? t('v2.palette.noResults') : t('v2.palette.hint')}
            </p>
          ) : (
            <>
              {actionCount > 0 && (
                <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                  {t('v2.palette.actions')}
                </p>
              )}
              {items.slice(0, actionCount).map((item, index) => {
                const Icon = (item as ActionItem).icon;
                return (
                  <button
                    key={item.id}
                    id={`palette-item-${item.id}`}
                    data-index={index}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => item.run()}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-sm font-semibold transition ${
                      index === activeIndex
                        ? 'bg-ocean-50 text-ocean-800 dark:bg-aqua-500/10 dark:text-aqua-200'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-ocean-500 dark:text-aqua-400" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.hint && <span className="shrink-0 text-[10px] font-bold text-slate-400 dark:text-slate-500">{item.hint}</span>}
                  </button>
                );
              })}

              {results.length > 0 && (
                <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                  {t('v2.palette.listings')}
                </p>
              )}
              {items.slice(actionCount).map((item, offset) => {
                const index = actionCount + offset;
                const listingItem = item as ListingItem;
                return (
                  <button
                    key={item.id}
                    id={`palette-item-${item.id}`}
                    data-index={index}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => item.run()}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-sm font-semibold transition ${
                      index === activeIndex
                        ? 'bg-ocean-50 text-ocean-800 dark:bg-aqua-500/10 dark:text-aqua-200'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {listingItem.image ? (
                      <img src={listingItem.image} alt="" loading="lazy" className="h-8 w-11 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex h-8 w-11 shrink-0 items-center justify-center rounded-lg bg-foam-100 dark:bg-white/5">
                        <Search className="h-3.5 w-3.5 text-slate-400" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item.label}</span>
                      <span className="block truncate text-[11px] font-medium text-slate-400 dark:text-slate-500">{item.hint}</span>
                    </span>
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-[10px] font-medium text-slate-400 sm:px-4 dark:border-white/5 dark:text-slate-500">
          <span>{t('v2.palette.hint')}</span>
          <kbd className="shrink-0 rounded-md border border-slate-200 bg-foam-100 px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
            Ctrl K
          </kbd>
        </div>
      </div>
    </div>
  );
}
