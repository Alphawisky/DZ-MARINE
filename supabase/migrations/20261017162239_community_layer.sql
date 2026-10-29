/*
# Community layer: comments, seller ratings, direct messages, user bans

1. New Tables
- `listing_comments`: visitor comments on listings, always under the commenter's
  real profile name. Columns: id, listing_id, user_id (defaults to auth.uid()),
  body, is_hidden (admin moderation), created_at.
- `seller_reviews`: 1-5 star ratings for a seller (profile). One review per
  (seller, reviewer) pair, enforced by a unique index. Columns: id, seller_id,
  reviewer_id, rating, comment, created_at.
- `conversations`: a message thread between two users, tied to an optional
  listing. Columns: id, listing_id (nullable), buyer_id, seller_id, last_message_at.
  Unique index on (listing_id, buyer_id, seller_id) so one thread per pair per listing.
- `messages`: individual chat messages inside a conversation. Columns: id,
  conversation_id, sender_id, body, is_read, created_at.
- `bans`: platform restriction records. Columns: id, user_id, reason, banned_by,
  active, created_at. An active ban blocks commenting, messaging and reviewing
  (enforced by helper + policies).

2. Modified Tables
- `profiles`: add `is_banned boolean NOT NULL DEFAULT false` (admin restriction
  flag) and `ban_reason text`.

3. Security (RLS + helpers)
- Enable RLS on all new tables.
- Creation order: profile flags -> bans table -> can_interact() helper -> the
  rest, because the helper references both.
- `can_interact(uid)` STABLE SECURITY DEFINER helper: true when the profile
  exists, is not banned, and has no active ban row.
- Comments: everyone (anon+authenticated) can read visible comments;
  only banned-free authenticated users may write; authors delete their own;
  admins do everything.
- Seller reviews: read public; write only if not banned and not reviewing
  yourself; edit/delete own; admins full control.
- Conversations/messages: participants only (buyer or seller); message inserts
  must come from a participant; admins can read and delete everything.
- Bans: admins only, all verbs.
- Admin capabilities rely on the existing is_admin() helper.

4. Notes
- Idempotent: IF NOT EXISTS everywhere, policies drop-then-create.
- No destructive changes to existing tables.
*/

-- ============ profile flags FIRST (helper depends on them) ============
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_banned boolean NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ban_reason text;

-- ============ bans table (helper depends on it) ============
CREATE TABLE IF NOT EXISTS bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason text,
  banned_by uuid REFERENCES profiles(id),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bans_admin_read" ON bans;
CREATE POLICY "bans_admin_read" ON bans FOR SELECT TO authenticated USING (is_admin());
DROP POLICY IF EXISTS "bans_admin_insert" ON bans;
CREATE POLICY "bans_admin_insert" ON bans FOR INSERT TO authenticated
WITH CHECK (is_admin() AND auth.uid() = banned_by);
DROP POLICY IF EXISTS "bans_admin_update" ON bans;
CREATE POLICY "bans_admin_update" ON bans FOR UPDATE TO authenticated
USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "bans_admin_delete" ON bans;
CREATE POLICY "bans_admin_delete" ON bans FOR DELETE TO authenticated USING (is_admin());

-- ============ helper (now both dependencies exist) ============
CREATE OR REPLACE FUNCTION can_interact(uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = uid AND p.is_banned = false
  )
  AND NOT EXISTS (
    SELECT 1 FROM bans b
    WHERE b.user_id = uid AND b.active = true
  );
$$;

-- ============ comments ============
CREATE TABLE IF NOT EXISTS listing_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE listing_comments ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_comments_listing ON listing_comments(listing_id, created_at);

DROP POLICY IF EXISTS "comments_public_read" ON listing_comments;
CREATE POLICY "comments_public_read" ON listing_comments FOR SELECT
TO anon, authenticated USING (is_hidden = false OR is_admin());

DROP POLICY IF EXISTS "comments_user_insert" ON listing_comments;
CREATE POLICY "comments_user_insert" ON listing_comments FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id AND can_interact(auth.uid()));

DROP POLICY IF EXISTS "comments_own_update" ON listing_comments;
CREATE POLICY "comments_own_update" ON listing_comments FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_own_delete" ON listing_comments;
CREATE POLICY "comments_own_delete" ON listing_comments FOR DELETE
TO authenticated USING (auth.uid() = user_id OR is_admin());

-- ============ seller reviews ============
CREATE TABLE IF NOT EXISTS seller_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seller_id, reviewer_id)
);

ALTER TABLE seller_reviews ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_seller_reviews_seller ON seller_reviews(seller_id);

DROP POLICY IF EXISTS "seller_reviews_public_read" ON seller_reviews;
CREATE POLICY "seller_reviews_public_read" ON seller_reviews FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "seller_reviews_insert" ON seller_reviews;
CREATE POLICY "seller_reviews_insert" ON seller_reviews FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reviewer_id AND reviewer_id <> seller_id AND can_interact(auth.uid()));

DROP POLICY IF EXISTS "seller_reviews_own_update" ON seller_reviews;
CREATE POLICY "seller_reviews_own_update" ON seller_reviews FOR UPDATE
TO authenticated USING (auth.uid() = reviewer_id) WITH CHECK (auth.uid() = reviewer_id);

DROP POLICY IF EXISTS "seller_reviews_own_delete" ON seller_reviews;
CREATE POLICY "seller_reviews_own_delete" ON seller_reviews FOR DELETE
TO authenticated USING (auth.uid() = reviewer_id OR is_admin());

-- ============ conversations ============
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid REFERENCES listings(id) ON DELETE SET NULL,
  buyer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id, seller_id)
);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations(buyer_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_seller ON conversations(seller_id, last_message_at DESC);

DROP POLICY IF EXISTS "conversations_participant_read" ON conversations;
CREATE POLICY "conversations_participant_read" ON conversations FOR SELECT
TO authenticated
USING (auth.uid() = buyer_id OR auth.uid() = seller_id OR is_admin());

DROP POLICY IF EXISTS "conversations_participant_insert" ON conversations;
CREATE POLICY "conversations_participant_insert" ON conversations FOR INSERT
TO authenticated
WITH CHECK ((auth.uid() = buyer_id OR auth.uid() = seller_id) AND can_interact(auth.uid()));

DROP POLICY IF EXISTS "conversations_participant_update" ON conversations;
CREATE POLICY "conversations_participant_update" ON conversations FOR UPDATE
TO authenticated
USING (auth.uid() = buyer_id OR auth.uid() = seller_id)
WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "conversations_admin_delete" ON conversations;
CREATE POLICY "conversations_admin_delete" ON conversations FOR DELETE
TO authenticated USING (is_admin());

-- ============ messages ============
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

DROP POLICY IF EXISTS "messages_participant_read" ON messages;
CREATE POLICY "messages_participant_read" ON messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM conversations c
    WHERE c.id = conversation_id AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  )
  OR is_admin()
);

DROP POLICY IF EXISTS "messages_participant_insert" ON messages;
CREATE POLICY "messages_participant_insert" ON messages FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND can_interact(auth.uid())
  AND EXISTS (
    SELECT 1 FROM conversations c
    WHERE c.id = conversation_id AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "messages_sender_update" ON messages;
CREATE POLICY "messages_sender_update" ON messages FOR UPDATE
TO authenticated USING (auth.uid() = sender_id) WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "messages_admin_delete" ON messages;
CREATE POLICY "messages_admin_delete" ON messages FOR DELETE
TO authenticated USING (is_admin());
