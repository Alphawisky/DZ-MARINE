import { supabase } from '@/lib/supabase';
import type { Listing, Store } from '@/lib/types';

/**
 * Attach store details to listings without relying on a PostgREST embed.
 *
 * The live database may not expose the listings -> stores relationship yet
 * (PGRST200), and embeds also fail when the foreign key is missing. Fetching
 * the stores in one batch keeps listing pages working in both cases.
 */
export async function attachStores(listings: Listing[]): Promise<Listing[]> {
  const storeIds = [...new Set(
    listings
      .map((listing) => listing.store_id)
      .filter((id): id is string => Boolean(id)),
  )];

  if (storeIds.length === 0) return listings;

  const { data, error } = await supabase
    .from('stores')
    .select('*')
    .in('id', storeIds);

  if (error) {
    return listings.map((listing) => ({ ...listing, stores: null }));
  }

  const byId = new Map((data ?? []).map((store) => [store.id, store as Store]));
  return listings.map((listing) => ({
    ...listing,
    stores: listing.store_id ? byId.get(listing.store_id) ?? null : null,
  }));
}
