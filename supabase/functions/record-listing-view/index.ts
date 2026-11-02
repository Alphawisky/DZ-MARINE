import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://dz-marine-project.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function makeVisitorKey(ip: string, userAgent: string, secret: string): Promise<string> {
  const input = new TextEncoder().encode(`${secret}:${ip}:${userAgent.slice(0, 256)}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const origin = req.headers.get('origin');
  if (origin && origin !== 'https://dz-marine-project.vercel.app' && !/^http:\/\/localhost(:\d+)?$/.test(origin)) {
    return json({ error: 'Origin not allowed' }, 403);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Server configuration error' }, 500);

  let listingId: string;
  try {
    const body = await req.json();
    listingId = body?.listing_id;
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }
  if (typeof listingId !== 'string' || !UUID_RE.test(listingId)) {
    return json({ error: 'Invalid listing id' }, 400);
  }

  const authorization = req.headers.get('authorization') ?? '';
  const bearer = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (bearer && bearer !== anonKey) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: 'Unauthorized' }, 401);
    const { error } = await userClient.rpc('increment_view', {
      p_listing_id: listingId,
      p_visitor_key: null,
    });
    if (error) return json({ error: 'Unable to record view' }, 400);
    return json({ ok: true });
  }

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip');
  if (!ip) return json({ error: 'Unable to identify visitor' }, 400);
  const visitorKey = await makeVisitorKey(ip, req.headers.get('user-agent') ?? '', serviceKey);
  const serviceClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await serviceClient.rpc('increment_view', {
    p_listing_id: listingId,
    p_visitor_key: visitorKey,
  });
  if (error) return json({ error: 'Unable to record view' }, 400);
  return json({ ok: true });
});
