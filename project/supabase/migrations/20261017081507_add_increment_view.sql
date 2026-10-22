/*
# Add increment_view RPC

1. New function
- increment_view(p_listing_id uuid): security definer; increments listings.views by 1.
  Callable by anon and authenticated so every visitor view is counted.

2. Security
- EXECUTE granted to anon + authenticated.
*/

CREATE OR REPLACE FUNCTION public.increment_view(p_listing_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.listings SET views = views + 1 WHERE id = p_listing_id;
$$;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid) TO anon, authenticated;
