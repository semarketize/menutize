export const AUTOMACOES_WHATSAPP_API_DOC = `# Automações via WhatsApp Cloud API — Roadmap

## Contexto

Hoje o módulo de **Automações de CRM** (\`AutomationsTab.tsx\`) e as **notificações por status de pedido** funcionam abrindo \`https://wa.me/<numero>?text=<mensagem>\` em uma nova aba do navegador. O administrador precisa estar **fisicamente presente**, clicando em "Enviar" no WhatsApp Web a cada disparo. O loop de envio em massa usa \`await sleep(500)\` entre cada cliente e tem um teto rígido de **10 envios por execução** para não tropeçar nos bloqueios anti-spam do navegador.

Esse modelo funciona para volumes pequenos (1–20 mensagens/dia), mas **não escala**: não há tracking de entrega, não dá pra agendar, não roda em background, e qualquer fechamento de aba interrompe a fila.

## Visão alvo

Migrar para a **WhatsApp Cloud API** oficial da Meta, com:

- Disparo automático em background (sem intervenção humana).
- Tracking completo: queued → sent → delivered → read → failed.
- Templates aprovados pela Meta (HSM — Highly Structured Messages) para garantir entrega.
- Webhook bidirecional: receber respostas dos clientes e abrir conversa no painel CRM.
- Cron job processando uma fila a cada 5 minutos.

---

## Comparativo de provedores

| Provedor | Tipo | Custo | Risco de banimento | Setup |
|---|---|---|---|---|
| **WhatsApp Cloud API (Meta)** | Oficial | Free 1k conv/mês, depois 0,008–0,063 USD/conv | Nenhum (oficial) | Médio — requer Meta Business verificada |
| Twilio WhatsApp API | Oficial (revenda) | ~0,005 USD + custo Meta | Nenhum | Fácil — Twilio cuida da aprovação |
| Z-API / UltraMsg / Wassenger | Não-oficial | R$ 50–150/mês | **Alto** — Meta pode banir o número | Fácil — escaneia QR |

**Recomendação: WhatsApp Cloud API direto.**
Free tier de 1.000 conversas/mês cobre praticamente todo restaurante pequeno. Sem intermediário = sem markup. Sem risco de banimento. Webhooks padrão Meta.

---

## Pré-requisitos (responsabilidade do restaurante)

1. **Meta Business Account verificada** (CNPJ + comprovante).
2. **Número de telefone dedicado** (não pode ser o mesmo já em uso no app do WhatsApp pessoal/business).
3. **Aprovação dos templates HSM** pela Meta — leva 24–48h por template.
4. Cartão de crédito internacional para cobrir excedente do free tier (caso ultrapasse 1k/mês).

---

## Arquitetura proposta

### Tabelas novas

\`\`\`sql
-- Templates aprovados pela Meta (cache local)
create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references restaurants(id) on delete cascade,
  meta_template_name text not null,
  language_code text not null default 'pt_BR',
  category text not null, -- 'utility' | 'marketing' | 'authentication'
  status text not null default 'pending', -- 'pending' | 'approved' | 'rejected'
  body_template text not null,
  variables jsonb default '[]',
  created_at timestamptz default now(),
  approved_at timestamptz
);

-- Fila + log de mensagens
create table public.whatsapp_message_logs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references restaurants(id) on delete cascade,
  template_id uuid references whatsapp_templates(id),
  to_phone text not null,
  variables jsonb default '{}',
  status text not null default 'queued', -- queued | sent | delivered | read | failed
  meta_message_id text,
  error_message text,
  scheduled_for timestamptz default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz default now()
);

create index on whatsapp_message_logs(status, scheduled_for) where status = 'queued';
\`\`\`

### Edge functions

- \`send-whatsapp-template\` — envia 1 mensagem via Cloud API. Chamada pelo cron ou diretamente em fluxos críticos (pedido confirmado).
- \`whatsapp-webhook\` — recebe callbacks da Meta (delivery, read, replies). Verifica HMAC SHA256.
- \`process-whatsapp-queue\` — pega lotes de 50 mensagens \`queued\` com \`scheduled_for <= now()\`, dispara, atualiza status.

### Cron (pg_cron)

\`\`\`sql
select cron.schedule(
  'process-whatsapp-queue',
  '*/5 * * * *',
  $$ select net.http_post('https://...supabase.co/functions/v1/process-whatsapp-queue', ...); $$
);
\`\`\`

---

## Roadmap em 4 fases

### Fase 1 — Infra + 1 template piloto (2 semanas)
- Migrations das duas tabelas.
- Edge function \`send-whatsapp-template\`.
- Tela em Configurações → WhatsApp API: cadastrar Phone Number ID, Access Token (Vault), Verify Token.
- 1 template aprovado: **"Pedido Confirmado"** (\`Olá {{1}}, seu pedido #{{2}} foi confirmado! Total: R$ {{3}}\`).
- Hook no \`Orders.tsx\` quando status muda para \`confirmed\` → enfileira mensagem.

### Fase 2 — Migrar todas as automações de status (3 semanas)
- Templates: pedido pronto, saiu para entrega, entregue, cancelado.
- Cron processa fila.
- Webhook atualiza status delivered/read.
- Botão "Reenviar" no painel para falhas.

### Fase 3 — Campanhas de CRM em massa (2 semanas)
- Refatorar \`AutomationsTab\` e \`CampaignDialog\` para enfileirar via API em vez de \`wa.me\`.
- Templates marketing: cliente novo, recompra, recuperação de inativo, aniversário, recompensa fidelidade.
- Painel de métricas: enviadas, entregues, lidas, taxa de resposta.

### Fase 4 — Chat bidirecional (4 semanas)
- Webhook recebe mensagens dos clientes.
- Salva em \`customer_messages\` com \`direction='inbound'\`.
- Tela Conversas (\`ConversationsTab\`) ganha capacidade de **responder direto**, não só ver histórico.
- Notificação realtime quando chega mensagem nova.

---

## Custos estimados (Brasil, abril 2026)

| Categoria | Preço por conversa* | Uso típico |
|---|---|---|
| Utility (status de pedido) | 0,008 USD | Notificações automáticas |
| Marketing (campanhas CRM) | 0,063 USD | Campanhas de recompra, ofertas |
| Authentication (OTP) | 0,028 USD | (não usado neste projeto) |
| Service (resposta em <24h) | Grátis | Chat bidirecional |

*Conversa = janela de 24h com 1 cliente. Free tier: 1.000 conversas/mês.

**Exemplo concreto:** restaurante com 300 pedidos/mês × 3 notificações = 900 utility = ainda dentro do free tier. Adicionando 1 campanha mensal para 500 clientes inativos = 500 marketing × 0,063 = **31,50 USD/mês ≈ R$ 165**.

---

## Segurança

- **Tokens** (Phone Number ID, Access Token, App Secret) em **Supabase Vault**, nunca no client.
- **Webhook** valida assinatura HMAC SHA256 com App Secret antes de processar.
- **Rate limit** no edge function: max 80 msg/segundo (limite Meta Tier 1).
- **Opt-out automático**: cliente que enviar "PARAR" / "SAIR" entra em \`customer_notes.tags=['opt-out']\` e é filtrado de campanhas.
- **Logs de auditoria**: toda mensagem fica em \`whatsapp_message_logs\` por 90 dias mínimo.

---

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Template rejeitado pela Meta | Submeter 3 variações por categoria. Manter wa.me como fallback. |
| Restaurante sem Meta Business | Campanha guiada de onboarding + suporte humano para verificação. |
| Custo escalando | Dashboard de uso em tempo real + alerta quando atingir 80% do free tier. |
| Cliente bloqueia o número | Detectar erro 131026 → marcar contato como bloqueado, não tentar de novo. |

---

## O que NÃO vai mudar
- A funcionalidade \`wa.me\` continua disponível como fallback manual para qualquer restaurante que não queira/não possa configurar a API.
- O painel CRM atual (filtros, segmentos, RFV) permanece intacto — só muda o **canal** de envio.
`;
