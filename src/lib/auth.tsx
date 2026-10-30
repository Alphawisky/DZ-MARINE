import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import type { Profile } from '@/lib/types';

type AuthContext = {
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContext>({
  profile: null,
  loading: true,
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const { setLang } = useUi();
  const mounted = useRef(true);

  const loadProfile = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      if (mounted.current) setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*, admin_members!admin_members_user_id_fkey(*)')
      .eq('id', user.id)
      .maybeSingle();
    // A failed profile read must never look like "not logged in" silently.
    if (error) console.error('[auth] profile load failed:', error.message);
    if (!mounted.current) return;
    setProfile(data ?? null);
    // Apply the language saved on the account, unless this browser already
    // has an explicit local choice.
    if (data?.language && !localStorage.getItem('dzmarine-lang')) {
      setLang(data.language, false);
    }
  }, [setLang]);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      await loadProfile();
      if (mounted.current) setLoading(false);
    })();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer Supabase queries: awaiting inside this callback can deadlock
      // the auth client (documented Supabase limitation).
      if (session?.user) {
        setTimeout(() => { void loadProfile(); }, 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted.current = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  return (
    <AuthContext.Provider value={{ profile, loading, refreshProfile: loadProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
