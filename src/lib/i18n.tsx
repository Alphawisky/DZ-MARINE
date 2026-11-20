import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import arDict from './i18n/ar';

export type Lang = 'ar' | 'fr' | 'en';
export type Theme = 'light' | 'dark';

type Dict = Record<string, string>;

type UiContext = {
  lang: Lang;
  setLang: (l: Lang, persist?: boolean) => void;
  t: (k: string) => string;
  theme: Theme;
  toggleTheme: () => void;
};

/**
 * Lazy dictionaries: Arabic is bundled statically (default language, so the
 * first paint is instant). French and English live in their own chunks
 * (src/lib/i18n/fr.ts / en.ts) and are fetched only when the user switches
 * to them. Loaded dictionaries are cached at module level, so each language
 * is downloaded at most once per page lifetime.
 */
const dictionaryCache: Partial<Record<Lang, Dict>> = { ar: arDict };
const dictionaryLoaders: Partial<Record<'fr' | 'en', Promise<Dict>>> = {};

function loadDictionary(lang: 'fr' | 'en'): Promise<Dict> {
  const cached = dictionaryCache[lang];
  if (cached) return Promise.resolve(cached);
  let pending = dictionaryLoaders[lang];
  if (!pending) {
    pending = (lang === 'fr' ? import('./i18n/fr') : import('./i18n/en')).then((mod) => {
      dictionaryCache[lang] = mod.default;
      return mod.default;
    });
    // Do not cache a rejection: a failed load can be retried on the next switch.
    pending.catch(() => {
      delete dictionaryLoaders[lang];
    });
    dictionaryLoaders[lang] = pending;
  }
  return pending;
}

export function localizeName(
  item: { name_ar: string; name_fr: string; name_en: string } | null | undefined,
  lang: Lang
): string {
  if (!item) return '';
  return lang === 'ar' ? item.name_ar : lang === 'fr' ? item.name_fr : item.name_en;
}

const UiLangContext = createContext<UiContext | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  // `lang` is the language currently displayed. It only changes once the
  // dictionary for the new language is loaded, so the whole UI (translated
  // strings, arrows, date locales, dir) switches atomically and the user
  // keeps seeing the current language while a new one loads.
  const [lang, setLangState] = useState<Lang>('ar');
  const [dict, setDict] = useState<Dict>(arDict);
  // True once the saved language has been resolved. Until then the effect
  // below must not write 'ar' to localStorage and clobber a saved fr/en.
  const [hydrated, setHydrated] = useState(false);
  const latestRequestRef = useRef<Lang>('ar');
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('dzmarine-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const applyLanguage = useCallback((l: Lang): Promise<void> => {
    latestRequestRef.current = l;
    if (l === 'ar') {
      setDict(arDict);
      setLangState('ar');
      return Promise.resolve();
    }
    return loadDictionary(l)
      .then((d) => {
        // A newer switch may have superseded this load; ignore stale results.
        if (latestRequestRef.current !== l) return;
        setDict(d);
        setLangState(l);
      })
      .catch((error) => {
        // Keep displaying the current language if the chunk fails to load.
        console.error(`[i18n] Failed to load "${l}" dictionary`, error);
      });
  }, []);

  // On first mount, restore the saved language (Arabic is already displayed).
  useEffect(() => {
    const saved = localStorage.getItem('dzmarine-lang');
    const target: Lang = saved === 'fr' || saved === 'en' ? saved : 'ar';
    if (target === 'ar') {
      setHydrated(true);
      return;
    }
    void applyLanguage(target).finally(() => setHydrated(true));
  }, [applyLanguage]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('dzmarine-lang', lang);
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, hydrated]);

  useEffect(() => {
    localStorage.setItem('dzmarine-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const t = (k: string) => dict[k] ?? arDict[k] ?? k;

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  const setLang = useCallback((l: Lang, persist = true) => {
    void applyLanguage(l);
    if (!persist) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        supabase.from('profiles').update({ language: l }).eq('id', data.user.id);
      }
    });
  }, [applyLanguage]);

  return (
    <UiLangContext.Provider value={{ lang, setLang, t, theme, toggleTheme }}>
      {children}
    </UiLangContext.Provider>
  );
}

export function useUi(): UiContext {
  const ctx = useContext(UiLangContext);
  if (!ctx) throw new Error('useUi must be used within UiProvider');
  return ctx;
}
