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

    // This RPC is bound to auth.uid() on the database; the browser cannot
    // request another user's profile by supplying an arbitrary user ID.
    const { data, error } = await supabase.rpc('get_my_profile');
    if (error) {
      console.error('[auth] profile load failed:', error.message);
      if (mounted.current) setProfile(null);
      return;
    }
    if (!mounted.current) return;

    const nextProfile = data as Profile | null;
    setProfile(nextProfile);

    // Apply the language saved on the account, unless this browser already
    // has an explicit local choice.
    if (nextProfile?.language && !localStorage.getItem('dzmarine-lang')) {
      setLang(nextProfile.language, false);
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
