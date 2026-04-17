export const DOMINIO_PERSONALIZADO_DOC = `# Domínio Personalizado por Restaurante — Roadmap

## Contexto

Hoje, todo cardápio público é acessado via:
\`\`\`
https://app.menutize.com.br/menu/<slug-do-restaurante>
\`\`\`

O slug amigável (\`pizzaria-do-joao\`) já é uma melhoria sobre o UUID original, mas ainda assim:

- O cliente **não memoriza** uma URL com path.
- O domínio é da **plataforma**, não do restaurante — perde branding.
- Não dá para imprimir cartão de visita / panfleto com URL curta própria.
- SEO fica diluído na nossa raiz, não no domínio do cliente.

## Visão alvo

Cada restaurante pode conectar o **próprio domínio** (ou subdomínio) ao cardápio:

\`\`\`
https://cardapio.pizzariadojoao.com.br      ← subdomínio (CNAME)
https://pizzariadojoao.com.br                ← domínio raiz (A record)
\`\`\`

Resolução transparente, com **SSL automático** emitido em segundos, sem intervenção do dono do restaurante além de criar 1 registro DNS.

---

## Arquitetura proposta

### Tabela nova

\`\`\`sql
create table public.restaurant_domains (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references restaurants(id) on delete cascade not null,
  hostname text unique not null, -- 'cardapio.pizzariadojoao.com.br'
  is_primary boolean default false,
  status text not null default 'pending', -- pending | verifying | active | failed | offline
  verification_token text not null default encode(gen_random_bytes(16), 'hex'),
  ssl_issued_at timestamptz,
  last_verified_at timestamptz,
  error_message text,
  created_at timestamptz default now()
);

create index on restaurant_domains(hostname);
create index on restaurant_domains(restaurant_id);
\`\`\`

RLS: admin do restaurante pode CRUD nos seus domínios; público pode \`select hostname, restaurant_id\` para o middleware resolver.

### Edge functions

- \`add-custom-domain\` — recebe hostname, valida formato, cria row \`pending\`, chama API do provedor (Cloudflare for SaaS / Vercel) para registrar custom hostname e gerar instruções DNS.
- \`verify-domain\` — chamada pelo botão "Verificar agora" e pelo cron. Faz DNS lookup → bate com configuração esperada → marca \`active\` ou \`failed\`.
- \`remove-custom-domain\` — desativa no provedor + remove da tabela.

### Middleware de resolução (Vite + Vercel)

\`\`\`ts
// vercel rewrite (vercel.json)
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/api/host-resolver?path=$1" }
  ]
}
\`\`\`

Ou, mais simples: um SSR mínimo no Edge Runtime da Vercel que lê \`Host\` header → consulta cache (1 min TTL) → resolve \`restaurant_id\` → renderiza \`PublicMenu\` injetando o restaurant via prop, **sem mudar URL no browser**.

### Provedor de SSL

| Opção | Pricing | Limite | Tempo de issuance |
|---|---|---|---|
| **Cloudflare for SaaS Free** | Grátis | 100 hostnames | ~30s |
| Cloudflare for SaaS Enterprise | R$ 2/domínio/mês | Ilimitado | ~30s |
| Vercel Domains API | Grátis no Pro | Ilimitado | ~60s |

**Recomendação**: começar com Cloudflare for SaaS Free (cobre os primeiros 100 restaurantes); migrar para Enterprise SaaS ou Vercel quando passar de 80% do limite.

---

## Fluxo para o usuário (Configurações → Domínio)

1. Admin acessa **Configurações → Domínio**.
2. Digita: \`cardapio.pizzariadojoao.com.br\`.
3. Tela mostra instruções DNS:
   \`\`\`
   Tipo: CNAME
   Nome: cardapio
   Valor: hostnames.menutize.app
   TTL: 300
   \`\`\`
4. Para domínio raiz, mostra A record (\`@ → 76.76.21.21\` da Vercel).
5. Para verificação de propriedade, TXT record:
   \`\`\`
   Tipo: TXT
   Nome: _menutize-verify
   Valor: <verification_token>
   \`\`\`
6. Botão **"Verificar agora"** dispara \`verify-domain\`.
7. Status atualiza em tempo real via Realtime: pending → verifying → active.
8. SSL emitido automaticamente. Domínio fica clicável → abre o cardápio.

---

## Roadmap em 3 fases

### Fase 1 — MVP só subdomínios via CNAME (3 semanas)
- Migration tabela \`restaurant_domains\`.
- Cloudflare for SaaS configurado, account no plano Free.
- Edge function \`add-custom-domain\` + \`verify-domain\`.
- Tela em Configurações → Domínio.
- Middleware Vercel detecta Host header → resolve via Supabase REST → renderiza cardápio.

### Fase 2 — Domínios raiz com A record (2 semanas)
- Suporte a apex domain (\`pizzariadojoao.com.br\` sem \`cardapio.\`).
- Validação de redirect www → root (ou vice-versa, configurável).
- HSTS opcional.
- Múltiplos hostnames por restaurante (1 raiz + N subdomínios).

### Fase 3 — Compra de domínio integrada (4 semanas)
- Integração com registrar (Registro.br para .com.br ou Namecheap para .com).
- Wizard: "Quero um domínio novo" → busca disponibilidade → checkout → DNS já apontado.
- Renovação automática.

---

## Custos

| Item | Custo |
|---|---|
| Cloudflare for SaaS (até 100 domínios) | **Grátis** |
| Cloudflare for SaaS Enterprise (>100) | R$ 2/domínio/mês |
| Vercel Pro (já temos) | já incluso |
| Domínio .com.br no Registro.br | R$ 40/ano (custo do cliente) |

**Para a plataforma**: zero custo até 100 restaurantes ativos com domínio próprio. Depois disso, ~R$ 200/mês para 200 domínios.

---

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Cliente configura DNS errado | Tela mostra valor exato copiável, botão "Verificar" com retry. Status \`offline\` se DNS quebra depois. |
| SEO duplicado (mesmo cardápio em 2 URLs) | \`<link rel="canonical">\` no domínio do restaurante. Slug \`/menu/x\` retorna 301 se restaurant tem domínio ativo. |
| Cookies/session entre subdomínios | Cookies sempre por hostname, não compartilhados. Auth admin segue em \`app.menutize.com.br\`. |
| Cliente apaga DNS depois | Cron diário de re-verificação → marca \`offline\` → email para admin. |
| Domínio expira | Não temos como evitar. Detectamos via DNS lookup falhando + alertamos. |
| Limite Cloudflare 100 hostnames | Monitor + auto-upgrade para Enterprise quando passar de 80. |

---

## O que NÃO muda

- O acesso via \`/menu/<slug>\` continua funcionando para sempre (retrocompatibilidade + fallback).
- O painel admin segue em \`app.menutize.com.br/admin\` (não vai pro domínio do cliente).
- Checkout, pagamentos, edge functions — tudo continua chamando o backend Supabase via URL fixa.
- Slugs amigáveis seguem existindo (são usados internamente para roteamento).

---

## Decisões em aberto (para discutir antes da implementação)

1. **Cobrar pelo domínio?** Grátis para todos os planos? Só para plano Pro? Add-on de R$ 19/mês?
2. **Quantos domínios por restaurante?** 1 só? Até 3 (root + www + cardapio.)? Ilimitado?
3. **Email no domínio do cliente?** (ex: pedidos@pizzariadojoao.com.br) — fora do escopo, mas vão pedir.
4. **Preview/staging por domínio?** Probably não nesta fase.
`;
