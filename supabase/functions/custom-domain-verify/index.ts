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
    if (!cfToken || !cfZone) return json({ error: 'Cloudflare não configurado' }, 503);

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
    // @ts-ignore relation
    if (d.restaurants.owner_id !== userId && !isSuper) return json({ error: 'Sem permissão' }, 403);

    if (!d.cloudflare_hostname_id) return json({ error: 'Domínio sem ID Cloudflare' }, 400);

    const cfResp = await fetch(`${CF_API}/zones/${cfZone}/custom_hostnames/${d.cloudflare_hostname_id}`, {
      headers: { Authorization: `Bearer ${cfToken}` },
    });
    const cfData = await cfResp.json();
    if (!cfResp.ok || !cfData.success) {
      return json({ error: cfData?.errors?.[0]?.message || 'Falha na consulta ao Cloudflare' }, 502);
    }

    const r = cfData.result;
    const cfStatus = r.status; // pending, active, blocked, moved, deleted
    const sslStatus = r?.ssl?.status;
    let newStatus: string = 'verifying';
    let issuedAt: string | null = d.ssl_issued_at;

    if (cfStatus === 'active' && sslStatus === 'active') {
      newStatus = 'active';
      if (!issuedAt) issuedAt = new Date().toISOString();
    } else if (cfStatus === 'blocked' || cfStatus === 'deleted') {
      newStatus = 'failed';
    }

    const errorMsg = r?.verification_errors?.[0] || r?.ssl?.validation_errors?.[0]?.message || null;

    await admin.from('restaurant_domains').update({
      status: newStatus,
      ssl_status: sslStatus ?? null,
      ssl_issued_at: issuedAt,
      last_verified_at: new Date().toISOString(),
      last_error: errorMsg,
    }).eq('id', d.id);

    return json({
      ok: true,
      status: newStatus,
      cloudflare_status: cfStatus,
      ssl_status: sslStatus,
      verification_errors: r?.verification_errors ?? [],
    });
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