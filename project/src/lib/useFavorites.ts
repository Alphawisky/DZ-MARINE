import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';

export function useFavorites() {
  const { profile } = useAuth();
  const [favIds, setFavIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      if (!profile) {
        setFavIds(new Set());
        return;
      }
      const { data } = await supabase
        .from('favorites')
        .select('listing_id')
        .eq('user_id', profile.id);
      setFavIds(new Set((data ?? []).map((f) => f.listing_id)));
    })();
  }, [profile]);

  const toggle = useCallback(
    async (id: string) => {
      if (!profile) return;
      const has = favIds.has(id);
      const next = new Set(favIds);
      if (has) next.delete(id);
      else next.add(id);
      setFavIds(next);
      if (has) {
        await supabase.from('favorites').delete().eq('user_id', profile.id).eq('listing_id', id);
      } else {
        const { error } = await supabase.from('favorites').insert({ listing_id: id });
        if (error) {
          const revert = new Set(favIds);
          setFavIds(revert);
        }
      }
    },
    [profile, favIds]
  );

  return { favIds, toggle };
}
