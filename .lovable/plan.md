

## Plano: Roadmaps + Banners "Em Breve"

### Parte 1 — Dois novos documentos no painel Super Admin

Criar dois novos arquivos `.ts` em `src/docs/` (mesmo padrão do `asaas-vs-pagarme.ts`) e registrá-los no array `DOCS` em `src/pages/superadmin/SuperDocs.tsx`.

**Doc A — `src/docs/automacoes-whatsapp-api.ts`**
Roadmap completo da migração das automações de CRM (hoje via `wa.me` deep links manuais) para envio via API oficial. Conteúdo:
- **Estado atual**: AutomationsTab abre WhatsApp Web em lote (1 a 1, com `await sleep(500)`), limite de 10 por execução, requer admin presente.
- **Visão alvo**: disparo automático em background via API, sem intervenção humana, com tracking de entrega/leitura.
- **Comparativo de provedores**: WhatsApp Cloud API (Meta oficial) vs Twilio vs Z-API/UltraMsg (não-oficial). Recomendação: Cloud API (oficial, gratuita até 1.000 conversas/mês, requer aprovação Meta Business).
- **Pré-requisitos**: Meta Business verificada, número dedicado, aprovação de templates HSM (Highly Structured Messages).
- **Arquitetura proposta**: edge function `send-whatsapp-template` + tabela `whatsapp_templates` + tabela `whatsapp_message_logs` (status: queued/sent/delivered/read/failed) + cron job (pg_cron) que processa fila a cada 5 min.
- **Roadmap em 4 fases**: (1) infra + 1 template piloto "pedido confirmado", (2) migrar todas as automações de status para templates aprovados, (3) campanhas de CRM em massa via API, (4) chat bidirecional (receber respostas via webhook).
- **Custos estimados**: 0,063 USD por conversa de marketing (Brasil), 0,008 USD por utility, free tier 1k/mês.
- **Segurança**: tokens em Supabase Vault, webhook com HMAC SHA256, opt-out automático.

**Doc B — `src/docs/dominio-personalizado.ts`**
Roadmap para permitir que cada restaurante conecte seu próprio domínio (`pizzariadojoao.com.br`) ao cardápio, em vez do `/menu/slug` atual. Conteúdo:
- **Estado atual**: cardápio acessado via `app.menutize.com.br/menu/:slug`. Slug amigável já existe.
- **Visão alvo**: restaurante aponta `cardapio.pizzariadojoao.com.br` (CNAME) ou `pizzariadojoao.com.br` (A record) → resolve direto no cardápio dele, com SSL automático.
- **Arquitetura proposta**: 
  - Tabela nova `restaurant_domains` (restaurant_id, hostname, status: pending/verifying/active/failed, ssl_issued_at, verification_token).
  - Edge function `verify-domain` (DNS lookup + cria registro Cloudflare for SaaS / Vercel domain).
  - Middleware no Vite/Vercel que detecta `Host` header → resolve `restaurant_id` via tabela → renderiza cardápio sem `/menu/slug`.
  - Provedor de SSL: Cloudflare for SaaS (até 100 hostnames grátis) ou Vercel Domains API.
- **Fluxo para o usuário**: Configurações → aba Domínio → digita hostname → mostra DNS instructions (CNAME para `cardapio.menutize.app`) → botão "Verificar" → status atualiza em tempo real.
- **Roadmap em 3 fases**: (1) MVP só subdomínios via CNAME (mais simples, sem SSL wildcard), (2) domínios raiz com A record, (3) compra de domínio integrada.
- **Custos**: Cloudflare for SaaS Free até 100 domínios; Enterprise SaaS R$2/mês por domínio acima.
- **Riscos**: SEO (canonical tag), cookies (path), shared session entre subdomínios.

### Parte 2 — Banners "Em Breve" no painel admin

**Local 1 — `src/pages/admin/Restaurant.tsx`, aba "Pagamento" (linha 348)**
Adicionar um Card destacado **acima** do Card "Formas de Pagamento" existente, com:
- Ícone `Sparkles` + Badge "Em breve"
- Título: "Pagamentos online dentro do app"
- Descrição: "Em breve seus clientes poderão pagar PIX e cartão direto no checkout, sem maquininha. Estamos construindo a integração para liberar nas próximas semanas."
- Visual: borda dashed, fundo `bg-primary/5`, ícone em destaque.

**Local 2 — `src/pages/admin/Restaurant.tsx`, nova aba "Domínio"**
Adicionar nova `TabsTrigger value="domain"` (com ícone `Globe`) entre Marketing e o final, e o `TabsContent` renderiza:
- Card "Em breve" com mesmo padrão visual do banner de pagamentos.
- Título: "Domínio personalizado"
- Descrição: "Conecte seu próprio domínio (ex: cardapio.seurestaurante.com.br) ao seu cardápio. Recurso em desenvolvimento — em breve disponível para todos os planos."
- Mock visual de como vai ficar (input desabilitado mostrando "seurestaurante.com.br" + botão "Verificar" desabilitado).

### Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/docs/automacoes-whatsapp-api.ts` | **NOVO** — roadmap completo |
| `src/docs/dominio-personalizado.ts` | **NOVO** — roadmap completo |
| `src/pages/superadmin/SuperDocs.tsx` | Adicionar 2 entradas no array `DOCS` |
| `src/pages/admin/Restaurant.tsx` | Banner "Em breve" na aba Pagamento + nova aba Domínio com banner |

### O que NÃO muda
- Schema do banco. RLS. Edge functions existentes. Fluxo de checkout atual. Automações WhatsApp atuais (continuam via `wa.me`). Slugs (continuam funcionando).

### Testes pós-implementação
1. Super Admin → Documentação → ver 3 docs listados (Pagamento, Automações WhatsApp API, Domínio Personalizado), todos abrindo conteúdo formatado.
2. Admin → Configurações → Pagamento → ver banner "Em breve" no topo, sem quebrar formas de pagamento atuais.
3. Admin → Configurações → nova aba "Domínio" visível e clicável, mostrando banner "Em breve".

