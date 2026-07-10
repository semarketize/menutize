import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const CF_API = 'https://api.cloudflare.com/client/v4';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autenticado' }, 401);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const cfToken = Deno.env.get('CLOUDFLARE_API_TOKEN');
    const cfZone = Deno.env.get('CLOUDFLARE_ZONE_ID');

    const admin = createClient(supabaseUrl, serviceKey);
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ error: 'Sessão inválida' }, 401);
    const userId = userData.user.id;

    const { domain_id } = (await req.json()) as { domain_id: string };
    const { data: d } = await admin
      .from('restaurant_domains')
      .select('*, restaurants!inner(owner_id)')
      .eq('id', domain_id)
      .maybeSingle();
    if (!d) return json({ error: 'Domínio não encontrado' }, 404);
    const { data: isSuper } = await admin.rpc('has_role', { _user_id: userId, _role: 'super_admin' });
    // @ts-ignore
    if (d.restaurants.owner_id !== userId && !isSuper) return json({ error: 'Sem permissão' }, 403);

    if (d.cloudflare_hostname_id && cfToken && cfZone) {
      // Best-effort delete no Cloudflare
      try {
        await fetch(`${CF_API}/zones/${cfZone}/custom_hostnames/${d.cloudflare_hostname_id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${cfToken}` },
        });
      } catch { /* ignore */ }
    }

    await admin.from('restaurant_domains').delete().eq('id', d.id);
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}