## Objetivo

Adicionar dois canais de comunicação flutuantes no painel admin (donos de restaurante) que se conectam ao painel Super Admin:

1. **Suporte** — abrir um chamado para o time
2. **Feedback / NPS** — enviar sugestões, ideias e nota NPS (0–10)

Tudo entregue na nova seção **"Atendimento"** do painel Super Admin.

---

## 1. Backend (Lovable Cloud)

### Novas tabelas

**`support_tickets`**
- `id` uuid PK
- `restaurant_id` uuid (FK lógica)
- `created_by` uuid (auth.uid)
- `subject` text
- `message` text
- `category` text — `bug` | `duvida` | `financeiro` | `outro`
- `priority` text — `baixa` | `normal` | `alta` (default `normal`)
- `status` text — `open` | `in_progress` | `resolved` | `closed` (default `open`)
- `assigned_to` uuid null (super admin)
- `created_at`, `updated_at`

**`support_ticket_messages`** (thread de respostas)
- `id`, `ticket_id`, `author_id`, `author_role` (`admin`|`super_admin`), `message`, `created_at`

**`platform_feedback`**
- `id`, `restaurant_id`, `created_by`
- `type` text — `feature_request` | `suggestion` | `nps` | `outro`
- `message` text
- `nps_score` int null (0–10, validado por trigger)
- `nps_category` text null (computado: detrator/neutro/promotor)
- `status` text — `new` | `reviewed` | `planned` | `done` | `dismissed`
- `super_admin_notes` text null
- `created_at`, `updated_at`

### RLS (padrão multi-tenant do projeto)

- **Admins**: SELECT/INSERT nos próprios registros (filtrados por `restaurant_id IN get_user_restaurant_ids(auth.uid())`); podem responder mensagens nos próprios tickets.
- **Super admins**: ALL (`has_role(auth.uid(),'super_admin')`).
- Validação de `nps_score` via trigger (não CHECK), conforme regra do projeto.

### Realtime
Habilitar `supabase_realtime` em `support_tickets`, `support_ticket_messages` e `platform_feedback` para o painel super admin atualizar ao vivo.

---

## 2. UI — Painel do Restaurante (Admin)

### Componente flutuante `SupportFAB`
- Posição: canto inferior direito (acima do bottom nav mobile, alinhado com padrão dos FABs existentes — ver `WhatsAppFAB`).
- Botão único com ícone `LifeBuoy`/`MessageCircleQuestion` que abre um **popover/menu** com 2 opções:
  - "Falar com o suporte"
  - "Enviar feedback / sugestão"
- Esconder em rotas públicas, `/auth`, `/superadmin/*` (só aparece dentro de `/admin/*`).
- Adicionar dentro de `AdminLayout.tsx`.

### Dialogs

**`SupportTicketDialog`**
- Campos: assunto, categoria (select), prioridade, mensagem (textarea), validação Zod.
- Ao salvar: insert em `support_tickets`, toast de sucesso, fecha dialog.

**`FeedbackDialog`** com tabs:
- **Sugestão / Funcionalidade**: tipo + texto.
- **NPS**: escala 0–10 (botões), comentário opcional. Calcula categoria localmente para exibir mensagem ("Obrigado!"), mas backend confirma via trigger.
- Insert em `platform_feedback`.

Ambos usam Zod, mostram loading state e tratam erros com toast.

---

## 3. UI — Painel Super Admin

### Nova rota `/superadmin/atendimento` (página `SuperSupport.tsx`)

Tabs:
1. **Tickets de Suporte** — tabela (restaurante, assunto, categoria, prioridade, status, criado em). Click abre `SuperAdminTicketSheet` com thread de mensagens, mudança de status/prioridade, atribuição e resposta (insere em `support_ticket_messages`).
2. **Feedback & Sugestões** — tabela com tipo, restaurante, mensagem, status. Drill abre detalhes para mudar status e adicionar `super_admin_notes`.
3. **NPS** — cards de métricas (score NPS médio, % promotores/neutros/detratores), lista de respostas com filtro por período.

### Sidebar Super Admin
Adicionar item em `SuperAdminSidebar.tsx` no grupo "Operação":
- "Atendimento" (`LifeBuoy` ou `MessageSquare`) → `/superadmin/atendimento`
- Badge dinâmico com nº de tickets `open` + feedback `new` (via hook simples com Realtime).

### Central de Alertas
Incluir tickets `open` com prioridade `alta` na `SuperAlerts` existente (consulta adicional).

---

## 4. Hooks

- `useSupportTickets()` — para o admin (lista próprios tickets) e super admin (todos, com filtros).
- `usePlatformFeedback()` — análogo.
- `useNpsMetrics(period)` — agrega scores via SQL (somente super admin).
- Padrão do projeto: `enabled: !!user && !loading`, `staleTime: 60_000`, keys com escopo correto.

---

## 5. Detalhes técnicos

- Tela posicionamento FAB: `fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50` (igual aos FABs atuais), empilhar acima de WhatsAppFAB quando ambos visíveis (offset bottom).
- Validação Zod em ambos dialogs (mensagem 10–2000 chars, NPS 0–10).
- Trigger SQL para validar `nps_score` e setar `nps_category`.
- Sem necessidade de Edge Functions (operações simples client-side com RLS).
- Sem necessidade de novos secrets.

---

## Arquivos a criar

- `src/components/admin/SupportFAB.tsx`
- `src/components/admin/SupportTicketDialog.tsx`
- `src/components/admin/FeedbackDialog.tsx`
- `src/hooks/useSupportTickets.ts`
- `src/hooks/usePlatformFeedback.ts`
- `src/hooks/useNpsMetrics.ts`
- `src/pages/superadmin/SuperSupport.tsx`
- `src/components/superadmin/SuperAdminTicketSheet.tsx`
- `src/components/superadmin/SuperAdminFeedbackSheet.tsx`

## Arquivos a editar

- `src/components/AdminLayout.tsx` — montar `<SupportFAB />`.
- `src/components/SuperAdminSidebar.tsx` — novo item "Atendimento".
- `src/App.tsx` — nova rota `/superadmin/atendimento`.
- `src/pages/superadmin/SuperAlerts.tsx` — incluir tickets de alta prioridade.

---

## Memória do projeto

Adicionar `mem://funcionalidades/suporte-e-feedback.md` documentando: tabelas, RLS multi-tenant, FAB único, dialogs, painel super admin com tabs, NPS via trigger.