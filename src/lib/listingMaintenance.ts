import { supabase } from '@/lib/supabase';

let lastRun = 0;
let inFlight: Promise<void> | null = null;

/**
 * Expire listing promotions at most once every five minutes per browser
 * session. The old pages called this RPC on every filter change and every
 * admin action, which added a full network round-trip each time.
 */
export function expirePromotions(minIntervalMs = 5 * 60 * 1000): Promise<void> {
  const now = Date.now();
  if (inFlight) return inFlight;
  if (now - lastRun < minIntervalMs) return Promise.resolve();

  lastRun = now;
  const run = Promise.resolve(supabase.rpc('expire_listing_promotions'))
    .then(({ error }) => {
      if (error) lastRun = 0;
    })
    .catch(() => {
      lastRun = 0;
    })
    .finally(() => {
      inFlight = null;
    });
  inFlight = run;

  return run;
}
