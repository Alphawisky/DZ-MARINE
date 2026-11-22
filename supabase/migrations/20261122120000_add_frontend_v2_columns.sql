/*
  DZ Marine - frontend v2 columns.

  Phase 0 of the new-frontend project (branch feat/new-frontend, 2026-11-22).
  Adds the columns the new interface needs, on top of the copied schema
  (main + PR #35, 66 migrations). Applies to the NEW Supabase preview
  project only — never to production in this phase.

  - listings.year_of_manufacture + listings.specs (year filter, comparison,
    value estimator).
  - stores.latitude/longitude + directory_entries.latitude/longitude
    (interactive map pins).
  - plans.annual_price (monthly/yearly plan toggle; NULL hides "yearly").

  Port coordinates: verified with a geocoder on 2026-11-22.
  5 ports resolved at port level (Alger, Oran, Béjaïa, Ténès, Jijel);
  5 resolved at town level (Annaba, Mostaganem, Skikda, Tigzirt,
  Boumerdès) — the pin shows the town; refine to the exact quay later
  if needed. The 4 extra ports from the artifact map are NOT added
  (owner decision pending).
  No new RLS policies: the tables' existing policies cover the new columns.
*/

-- listings: year of manufacture + flexible specs
ALTER TABLE public.listings
  ADD COLUMN year_of_manufacture integer NULL
    CHECK (year_of_manufacture IS NULL OR (year_of_manufacture BETWEEN 1950 AND 2100)),
  ADD COLUMN specs jsonb NOT NULL DEFAULT '{}'::jsonb;
-- Suggested specs shape: { length_m, engine_hp, fuel: 'diesel'|'petrol'|'electric', hull: '...', seats, ... }
-- Filled from the create-listing form (optional fields per category:
-- engine power for engines, length for boats, ...).

-- stores: coordinates for the map
ALTER TABLE public.stores
  ADD COLUMN latitude double precision NULL,
  ADD COLUMN longitude double precision NULL;

-- directory_entries: coordinates for the ports
ALTER TABLE public.directory_entries
  ADD COLUMN latitude double precision NULL,
  ADD COLUMN longitude double precision NULL;

-- Real coordinates for the ten seeded ports (type = 'port').
-- Exact seeded names, matched verbatim; the IS NULL guard keeps the
-- statements idempotent if the migration is ever re-run.
UPDATE public.directory_entries
SET latitude = 36.75373, longitude = 3.07277
WHERE type = 'port' AND name = 'Port de pêche d''Alger' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 35.71101, longitude = -0.65583
WHERE type = 'port' AND name = 'Port de pêche d''Oran (Sidi El Houari)' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.9167, longitude = 7.76334
WHERE type = 'port' AND name = 'Port de pêche d''Annaba' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.75241, longitude = 5.09059
WHERE type = 'port' AND name = 'Port de pêche de Béjaïa' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.54851, longitude = 1.34183
WHERE type = 'port' AND name = 'Port de pêche de Ténès' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 35.93103, longitude = 0.08398
WHERE type = 'port' AND name = 'Port de pêche de Mostaganem' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.8241, longitude = 5.7692
WHERE type = 'port' AND name = 'Port de pêche de Jijel' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.87698, longitude = 6.90738
WHERE type = 'port' AND name = 'Port de pêche de Skikda' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.85563, longitude = 4.1614
WHERE type = 'port' AND name = 'Port de pêche de Tizi Ouzou (Tigzirt)' AND latitude IS NULL;

UPDATE public.directory_entries
SET latitude = 36.75007, longitude = 3.47067
WHERE type = 'port' AND name = 'Port de pêche de Boumerdès' AND latitude IS NULL;

-- plans: optional annual price
ALTER TABLE public.plans
  ADD COLUMN annual_price numeric(12,2) NULL;
-- While NULL, the "yearly" option stays hidden for that plan.

NOTIFY pgrst, 'reload schema';
