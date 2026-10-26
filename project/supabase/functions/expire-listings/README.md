# expire-listings

Scheduled fallback for `expire_listings()`. The browser also calls the RPC
when `pg_cron` is unavailable.

Apply the migrations first, then deploy without platform JWT verification so
an external scheduler can use the shared secret:

```bash
supabase functions deploy expire-listings --no-verify-jwt
supabase secrets set CRON_SECRET=replace-with-a-long-random-value
```

Schedule a `POST` request with the `x-cron-secret` header:

```bash
curl -X POST "https://<project-ref>.supabase.co/functions/v1/expire-listings" \
  -H "x-cron-secret: $CRON_SECRET"
```

The function uses the server-side `SUPABASE_SERVICE_ROLE_KEY`; never expose
that key in a `VITE_*` variable.
