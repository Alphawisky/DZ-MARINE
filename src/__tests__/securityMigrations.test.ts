import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function migration(name: string) {
  return readFileSync(resolve(process.cwd(), 'supabase/migrations', name), 'utf8');
}

describe('security migration contract', () => {
  it('limits public profile columns and provides self/admin access', () => {
    const sql = migration('20261023120000_profiles_column_security.sql');
    expect(sql).toContain('REVOKE SELECT ON public.profiles FROM anon, authenticated');
    expect(sql).toContain('GRANT SELECT (id, full_name, avatar_url, wilaya, is_verified)');
    expect(sql).toContain('FUNCTION public.get_my_profile()');
    expect(sql).toContain('CREATE VIEW public.admin_profiles');
    expect(sql).toContain('WHERE public.is_admin()');
  });

  it('keeps payment receipts private and admin-managed after upload', () => {
    const sql = migration('20261023121000_payment_proofs_policy_hardening.sql');
    expect(sql).toContain("'payment-proofs'");
    expect(sql).toContain('public = false');
    expect(sql).toContain('payment_proofs_admin_update');
    expect(sql).toContain('payment_proofs_admin_delete');
    expect(sql).not.toContain('CREATE POLICY "payment_proofs_owner_update"');
  });

  it('only exposes allowlisted public site settings', () => {
    const sql = migration('20261023122000_site_settings_public_keys.sql');
    expect(sql).toContain("key IN ('monetization', 'listing_promotion')");
    expect(sql).toContain('settings_admin_read');
  });

  it('keeps listing publication and refresh behind server-side RPCs', () => {
    const sql = migration('20261020170000_listing_workflow_promotions.sql');
    expect(sql).toContain('FUNCTION public.publish_listing');
    expect(sql).toContain('FUNCTION public.refresh_listing');
    expect(sql).toContain("status = 'pending'");
  });

  it('keeps the payment status subscription trigger wired', () => {
    const sql = migration('20261020120000_security_integrity_fixes.sql');
    expect(sql).toContain('sync_subscription_on_payment');
    expect(sql).toContain('trg_sync_subscription_payment');
  });

  it('lets the scheduled Edge Function run listing expiry', () => {
    const sql = migration('20261023124000_expire_listings_service_role.sql');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.expire_listings() TO service_role');
  });

  it('locks conversation participants and the listing after creation', () => {
    const sql = migration('20261027213526_lock_conversation_participants.sql');
    expect(sql).toContain('FUNCTION public.protect_conversation_update()');
    expect(sql).toContain('NEW.buyer_id IS DISTINCT FROM OLD.buyer_id');
    expect(sql).toContain('NEW.seller_id IS DISTINCT FROM OLD.seller_id');
    expect(sql).toContain('NEW.listing_id IS DISTINCT FROM OLD.listing_id');
    expect(sql).toContain('CREATE TRIGGER trg_protect_conversation_update');
  });
  it('runs public read RPCs as the caller and restricts admin authorization RPCs', () => {
    const sql = migration('20261102010228_harden_remaining_public_rpcs.sql');
    expect(sql).toContain('ALTER FUNCTION public.category_listing_counts() SECURITY INVOKER');
    expect(sql).toContain('ALTER FUNCTION public.get_public_profiles(uuid[]) SECURITY INVOKER');
    expect(sql).toContain('SECURITY INVOKER');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.has_admin_permission(text)');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.is_owner_admin()');
    expect(sql).toContain('TO authenticated, service_role');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.is_admin()');
  });


  it('protects admin membership checks and prevents repeated phone-click inflation', () => {
    const sql = migration('20261102011105_harden_admin_helpers_and_phone_clicks.sql');
    expect(sql).toContain('p_user_id <> caller_id AND NOT public.is_admin()');
    expect(sql).toContain('AND ((SELECT auth.uid()) IS NULL OR public.is_admin())');
    expect(sql).toContain('SET search_path =');
    expect(sql).toContain('PRIMARY KEY (listing_id, viewer_id)');
    expect(sql).toContain('IS DISTINCT FROM EXCLUDED.clicked_on');
    expect(sql).toContain("l.status = 'approved'");
    expect(sql).toContain('l.expires_at > pg_catalog.now()');
    expect(sql).toContain('l.user_id <> caller_id');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.increment_phone_clicks(uuid)');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.increment_phone_clicks(uuid)');
  });

  it('blocks banned users from listing and monetization operations', () => {
    const sql = migration('20261102012657_block_banned_account_actions.sql');
    expect(sql).toContain("IF NOT public.can_interact(v_user)");
    expect(sql).toContain("IF NOT public.can_interact(caller_id)");
    expect(sql).toContain("AND p.is_banned = false");
    expect(sql).toContain("AND NOT EXISTS (");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.has_admin_permission");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.is_owner_admin");
    expect(sql).toContain("public.can_interact((SELECT auth.uid()))");
    expect(sql).toContain("protect_listing_insert()");
    expect(sql).toContain("protect_listing_update()");
    expect(sql).toContain("Account is suspended");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.get_listing_phone");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.increment_phone_clicks");
  });


  it('deduplicates public listing views and blocks direct view-row inserts', () => {
    const sql = migration('20261102121851_dedupe_listing_views_and_guard_payment_proofs.sql');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS visitor_key uuid');
    expect(sql).toContain('listing_views_user_daily_unique');
    expect(sql).toContain('listing_views_visitor_daily_unique');
    expect(sql).toContain('DROP POLICY IF EXISTS "views_insert_anyone"');
    expect(sql).toContain('REVOKE INSERT ON TABLE public.listing_views');
    expect(sql).toContain('ON CONFLICT (listing_id, viewer_id, viewed_on)');
    expect(sql).toContain('ON CONFLICT (listing_id, visitor_key, viewed_on)');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.increment_view(uuid, uuid)');
  });

  it('requires active accounts before attaching payment proofs and validates file extensions', () => {
    const sql = migration('20261102121851_dedupe_listing_views_and_guard_payment_proofs.sql');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.attach_payment_proof');
    expect(sql).toContain('IF NOT public.can_interact(v_user)');
    expect(sql).toContain('v_payment.user_id <> v_user');
    expect(sql).toContain("v_payment.status <> 'pending'");
    const regexLine = sql.split('\n').find((line) => line.includes('v_path !~*'));
    expect(regexLine).toBeDefined();
    expect(regexLine).toContain('pdf)');
    expect(regexLine?.includes('\\\\')).toBe(false);
  });

  it('keeps admin profile listing scoped to authorized admin roles', () => {
    const sql = migration('20261101234353_admin_list_profiles_rpc.sql');
    expect(sql).toContain('caller.is_active = true');
    expect(sql).toContain("caller_profile.role = 'admin'");
    expect(sql).toContain("caller.permissions && ARRAY['manage_users', 'manage_subscriptions']::text[]");
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon');
  });

  it('enforces server-side size and MIME limits on the public storage buckets', () => {
    const sql = migration('20261120120000_harden_public_storage_buckets.sql');
    for (const bucket of ['listings', 'stores', 'avatars']) {
      expect(sql).toContain(`'${bucket}'`);
    }
    expect(sql).toContain('file_size_limit = EXCLUDED.file_size_limit');
    expect(sql).toContain('5242880');
    expect(sql).toContain('allowed_mime_types = EXCLUDED.allowed_mime_types');
    expect(sql).toContain("'image/jpeg'");
    expect(sql).toContain("'image/png'");
    expect(sql).toContain("'image/webp'");
    expect(sql).toContain("'image/avif'");
    expect(sql).not.toContain("'image/svg+xml'");
  });

  it('removes listing expiry: neutralizes the expiry job and restores expired listings', () => {
    const sql = migration('20261121090000_remove_listing_expiry.sql');
    // The scheduled job becomes a no-op: same signature, always reports 0.
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.expire_listings() RETURNS integer');
    expect(sql).toContain('RETURN 0;');
    // Listings that already expired are restored to published.
    expect(sql).toContain("SET status = 'approved'\nWHERE status = 'expired'");
    // The pg_cron schedule is removed when it exists.
    expect(sql).toContain("cron.unschedule('expire-listings')");
    // Every listing RPC / trigger that gated on expiry is redefined.
    // (Case-insensitive: category_listing_counts is written in lowercase
    // SQL in its source migration.)
    for (const fn of [
      'FUNCTION public.refresh_listing',
      'FUNCTION public.create_listing_promotion',
      'FUNCTION public.protect_listing_update',
      'FUNCTION public.get_listing_phone',
      'FUNCTION public.increment_phone_clicks',
      'FUNCTION public.increment_view',
      'FUNCTION public.check_listing_limit',
      'FUNCTION public.auto_refresh_paid_store_listings',
      'FUNCTION public.category_listing_counts',
      'FUNCTION public.admin_dashboard_summary',
    ]) {
      expect(sql.toLowerCase()).toContain(fn.toLowerCase());
    }
    // No listing expiry check survives anywhere in the migration: the
    // expires_at column is only mentioned in the header comment.
    expect(sql).not.toContain('expires_at <=');
    expect(sql).not.toContain('expires_at <');
    expect(sql).not.toContain('expires_at >');
    expect(sql).not.toContain('expires_at IS NULL');
    // The column itself is kept (NOT NULL, inserts rely on the default).
    expect(sql).not.toContain('DROP COLUMN');
    // The public category counts keep their hardening (SECURITY INVOKER
    // + empty search_path from 20261102010228), not the original DEFINER.
    expect(sql).toContain('security invoker');
  });

  it('keeps public listing queries free of any expiry filter', () => {
    const pages = [
      'src/pages/Listings.tsx',
      'src/pages/Home.tsx',
      'src/pages/ListingDetail.tsx',
      'src/pages/StorePage.tsx',
      'src/pages/Favorites.tsx',
      'src/pages/CreateListing.tsx',
      'src/pages/MyListings.tsx',
      'src/pages/MyStore.tsx',
      'src/components/ListingPreviewModal.tsx',
    ];
    for (const page of pages) {
      const source = readFileSync(resolve(process.cwd(), page), 'utf8');
      expect(source).not.toContain('expires_at');
    }
  });
});
