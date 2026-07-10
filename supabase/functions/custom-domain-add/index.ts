import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CF_API = 'https://api.cloudflare.com/client/v4';
const HOSTNAME_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const RESERVED_SUFFIXES = ['lovable.app', 'lovable.dev', 'minhavitrinedigital.com.br'];

interface AddPayload {
  restaurant_id: string;
  hostname: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Não autenticado' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const cfToken = Deno.env.get('CLOUDFLARE_API_TOKEN');
    const cfZone = Deno.env.get('CLOUDFLARE_ZONE_ID');
    const cfOrigin = Deno.env.get('CLOUDFLARE_SAAS_ORIGIN') ?? 'menutize.minhavitrinedigital.com.br';

    if (!cfToken || !cfZone) {
      return json({
        error: 'Cloudflare ainda não configurado. Peça ao administrador da plataforma para adicionar CLOUDFLARE_API_TOKEN e CLOUDFLARE_ZONE_ID.',
      }, 503);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) return json({ error: 'Sessão inválida' }, 401);
    const userId = userData.user.id;

    const body = (await req.json()) as AddPayload;
    const hostname = String(body.hostname ?? '').trim().toLowerCase().replace(/\.$/, '');
    const restaurantId = String(body.restaurant_id ?? '');

    if (!HOSTNAME_RE.test(hostname)) {
      return json({ error: 'Domínio inválido. Use algo como cardapio.seurestaurante.com.br' }, 400);
    }
    if (RESERVED_SUFFIXES.some((s) => hostname === s || hostname.endsWith('.' + s))) {
      return json({ error: 'Este domínio é reservado da plataforma.' }, 400);
    }

    // Confere permissão sobre o restaurante
    const { data: r } = await admin
      .from('restaurants')
      .select('id, owner_id')
      .eq('id', restaurantId)
      .maybeSingle();
    if (!r) return json({ error: 'Restaurante não encontrado' }, 404);

    const { data: isSuper } = await admin.rpc('has_role', { _user_id: userId, _role: 'super_admin' });
    if (r.owner_id !== userId && !isSuper) return json({ error: 'Sem permissão' }, 403);

    // Já existe?
    const { data: existing } = await admin
      .from('restaurant_domains')
      .select('id, restaurant_id')
      .eq('hostname', hostname)
      .maybeSingle();
    if (existing) {
      if (existing.restaurant_id !== restaurantId) {
        return json({ error: 'Este domínio já está em uso por outro restaurante.' }, 409);
      }
      return json({ error: 'Este domínio já foi adicionado a este restaurante.' }, 409);
    }

    // Chama Cloudflare for SaaS
    const cfResp = await fetch(`${CF_API}/zones/${cfZone}/custom_hostnames`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        hostname,
        ssl: {
          method: 'txt',
          type: 'dv',
          settings: { min_tls_version: '1.2' },
          bundle_method: 'ubiquitous',
          wildcard: false,
        },
        custom_origin_server: cfOrigin,
      }),
    });
    const cfData = await cfResp.json();
    if (!cfResp.ok || !cfData.success) {
      const msg = cfData?.errors?.[0]?.message || 'Falha ao registrar o domínio no Cloudflare';
      return json({ error: msg, details: cfData?.errors }, 502);
    }

    const result = cfData.result;
    const ownershipRecord = result?.ownership_verification || {};

    const { data: inserted, error: insErr } = await admin
      .from('restaurant_domains')
      .insert({
        restaurant_id: restaurantId,
        hostname,
        status: 'pending',
        cloudflare_hostname_id: result.id,
        verification_token: ownershipRecord.value ?? null,
        verification_record_name: ownershipRecord.name ?? null,
        ssl_status: result?.ssl?.status ?? null,
        created_by: userId,
      })
      .select()
      .single();

    if (insErr) return json({ error: insErr.message }, 500);

    return json({
      ok: true,
      domain: inserted,
      dns_instructions: {
        cname: { name: hostname, value: cfOrigin, type: 'CNAME' },
        txt_ownership: ownershipRecord,
      },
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