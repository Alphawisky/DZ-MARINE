/*
# DZ Marine — harden public storage buckets

1. Limits (matches the client-side validation in src/lib/uploadValidation.ts,
   which previously was the only enforcement):
- listings / stores / avatars: 5 MB max, images only
  (image/jpeg, image/png, image/webp, image/avif)
- payment-proofs already had these limits since
  20261021210000_payment_proofs.sql and is untouched here.

2. Why server-side
- Client checks can be bypassed by any authenticated user calling the
  Storage API directly; bucket-level limits are enforced by Supabase
  Storage itself, so SVG/HTML or oversized uploads are rejected
  (a stored SVG/HTML file in a public bucket is a stored-XSS vector).

3. Deploy
- Apply with `supabase db push` (or run the statement in the Supabase
  dashboard SQL editor). Existing files are not affected, and the
  statement is idempotent.
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('listings', 'listings', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('stores', 'stores', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
ON CONFLICT (id) DO UPDATE
SET file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
