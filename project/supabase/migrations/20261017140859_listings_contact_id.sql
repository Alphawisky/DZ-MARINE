/*
# Listings: store the phone chosen at publish time

1. Modified tables
- `listings`: add nullable `contact_id uuid REFERENCES user_contacts(id)`.
  The 3-step publish wizard requires the seller to pick one of their confirmed
  phone numbers (user_contacts); that choice is stored here so buyers always
  call the number the seller explicitly attached to this listing.

2. Security
- No policy changes: listings RLS is unchanged, and user_contacts rows are
  already owner-scoped, so a user can only reference their own contact row
  (enforced in the app flow).
*/

ALTER TABLE listings ADD COLUMN IF NOT EXISTS contact_id uuid REFERENCES user_contacts(id);
