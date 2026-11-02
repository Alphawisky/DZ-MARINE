-- Ensure each account can own at most one store.
-- Existing data was checked before applying this index in production.
CREATE UNIQUE INDEX IF NOT EXISTS stores_owner_id_unique_idx
  ON public.stores (owner_id)
  WHERE owner_id IS NOT NULL;
