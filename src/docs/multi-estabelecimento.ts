export const MULTI_ESTABELECIMENTO_DOC = `# Multi-Estabelecimento (Redes / Franquias)

> **Status:** Planejamento — aguardando decisão estratégica antes da implementação.
> **Impacto:** Alto. Muda o modelo de dados, navegação admin, RLS e cobrança.
> **Pré-requisito:** Discutir com 2-3 clientes piloto que tenham mais de uma unidade antes de qualquer linha de código.

---

## 1. Contexto

Hoje, a plataforma assume **1 conta = 1 restaurante**. Cada \`restaurants.owner_id\` é um \`auth.users.id\` único e a RLS é toda baseada em \`get_user_restaurant_ids(auth.uid())\`, que retorna \`SELECT id FROM restaurants WHERE owner_id = _user_id\`.

Isso quebra para o cenário comum de **redes/franquias**, onde um mesmo dono opera várias unidades:
- "Pizzaria do João" — Centro, Zona Sul, Zona Norte
- Franqueado com 3 lojas da mesma marca
- Dark kitchens com várias cozinhas em endereços diferentes

Esses clientes precisam de:
- **Visão consolidada** (faturamento total da rede, ranking entre lojas)
- **Gestão unificada de cardápio** (alterar preço em todas as lojas de uma vez)
- **Gestão isolada por loja** (estoque, caixa, pedidos, horários, taxas de delivery)
- **Permissões granulares** (gerente de uma loja específica vs dono da rede)

---

## 2. Modelo Conceitual Proposto

Introduzir o conceito de **Organização (Brand / Rede)** acima de \`restaurants\`:

\`\`\`
Organization (rede / marca)
  ├── Member (usuários com role: owner, manager, staff)
  ├── Establishment 1 (= restaurants hoje)
  │     ├── menu, pedidos, caixa, estoque, etc.
  ├── Establishment 2
  └── Establishment N
\`\`\`

### 2.1 Cardápio: shared vs per-establishment

Aqui mora a decisão mais delicada. Três modelos possíveis:

| Modelo | Descrição | Quando usar |
|---|---|---|
| **A. Totalmente compartilhado** | Categorias, produtos e preços vivem na Organization. Cada loja só liga/desliga itens. | Franquias rígidas (Subway, McDonald's). |
| **B. Template + override** | Catálogo "mestre" na Organization. Cada loja herda mas pode sobrescrever preço, foto, descrição, disponibilidade. | Modelo híbrido — **recomendado como padrão**. |
| **C. Totalmente independente** | Cada loja tem seu próprio cardápio do zero. Organization serve só para consolidar relatórios. | Grupos com marcas/conceitos diferentes (ex.: dono de pizzaria + hamburgueria). |

**Recomendação:** começar com **Modelo C** (mais simples, zero migração) e oferecer **"Copiar cardápio de outra loja"** como atalho. Migrar para B só quando 3+ clientes pedirem explicitamente.

---

## 3. Mudanças no Banco de Dados

### 3.1 Novas tabelas

\`\`\`sql
-- Organização (rede/marca)
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  logo_url text,
  owner_id uuid NOT NULL,        -- conta principal de cobrança
  plan text DEFAULT 'starter',   -- starter, pro, enterprise
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Membros da organização (substitui o vínculo direto user→restaurant)
CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL,            -- owner, manager, staff
  establishment_ids uuid[],      -- NULL = acesso a todas; array = só essas
  created_at timestamptz DEFAULT now(),
  UNIQUE(organization_id, user_id)
);
\`\`\`

### 3.2 Mudanças em tabelas existentes

\`\`\`sql
-- Vincular cada restaurante a uma organização
ALTER TABLE public.restaurants
  ADD COLUMN organization_id uuid REFERENCES organizations(id);

-- Migração inicial: criar uma org por restaurante existente
-- (cada conta atual vira uma "rede de 1 loja")
INSERT INTO organizations (name, slug, owner_id)
SELECT name, slug || '-org', owner_id FROM restaurants;

UPDATE restaurants r SET organization_id = o.id
FROM organizations o WHERE o.owner_id = r.owner_id;

ALTER TABLE public.restaurants ALTER COLUMN organization_id SET NOT NULL;
\`\`\`

### 3.3 Atualizar RLS

A função-chave \`get_user_restaurant_ids()\` precisa considerar membership:

\`\`\`sql
CREATE OR REPLACE FUNCTION public.get_user_restaurant_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  -- Restaurantes onde o usuário é owner direto (compatibilidade)
  SELECT id FROM restaurants WHERE owner_id = _user_id
  UNION
  -- Restaurantes acessíveis via membership
  SELECT r.id FROM restaurants r
  JOIN organization_members m ON m.organization_id = r.organization_id
  WHERE m.user_id = _user_id
    AND (m.establishment_ids IS NULL OR r.id = ANY(m.establishment_ids))
$$;
\`\`\`

Todas as policies existentes continuam funcionando — apenas o universo de IDs retornado muda.

---

## 4. Mudanças na Interface Admin

### 4.1 Seletor de Estabelecimento (topo do sidebar)

Quando o usuário pertencer a uma org com 2+ estabelecimentos, exibir um **dropdown no topo do AdminSidebar** parecido com o seletor de workspace do Slack/Linear:

\`\`\`
┌─────────────────────┐
│ 🏢 Pizzaria do João │  ← organização
│   📍 Centro       ▾ │  ← estabelecimento ativo
├─────────────────────┤
│   Dashboard         │
│   Pedidos           │
│   ...               │
└─────────────────────┘
\`\`\`

- Estado armazenado em \`localStorage\` + URL (\`?est=<id>\`)
- Todas as queries existentes continuam usando \`useRestaurant()\` → o hook só passa a retornar o estabelecimento ativo
- Mudança imediata sem reload (React Query \`invalidateQueries\`)

### 4.2 Nova rota: Visão da Rede

\`/admin/rede\` (só para role \`owner\` ou \`manager\` da org)

Métricas consolidadas:
- Faturamento total da rede × por loja (gráfico de barras)
- Ranking de produtos mais vendidos da rede
- Comparativo de ticket médio entre lojas
- Heatmap de pedidos por hora × loja
- Status operacional de cada loja (aberto/fechado, último pedido)

### 4.3 Nova rota: Estabelecimentos

\`/admin/estabelecimentos\` — CRUD das unidades da rede.

- Lista com nome, endereço, status, faturamento do mês
- Botão "Adicionar estabelecimento" (cria novo \`restaurants\` vinculado à org)
- Botão "Copiar cardápio de outra loja" ao criar
- Edição inline de nome/endereço/horário sem entrar no estabelecimento

### 4.4 Nova rota: Equipe

\`/admin/equipe\` — Gestão de \`organization_members\`.

- Convidar usuário por email → cria conta + vínculo
- Definir role (owner / manager / staff)
- Restringir acesso a estabelecimentos específicos via checkboxes
- Owner não pode ser removido nem rebaixado

---

## 5. Fluxo de Cadastro

### 5.1 Cliente novo (single)

Igual ao fluxo atual: criar conta → wizard cria 1 organization + 1 restaurant. Transparente para o usuário.

### 5.2 Cliente existente que quer adicionar loja

Em \`/admin/estabelecimentos\` → "Adicionar estabelecimento" → wizard:
1. Nome e endereço da nova unidade
2. Modo de operação (delivery/retirada/local)
3. **Cardápio:** "Começar do zero" ou "Copiar de [loja existente]"
4. **Equipe:** convidar membros que terão acesso (opcional)
5. Pagamento: confirma upgrade do plano (cobrança por unidade)

### 5.3 Migração de cliente single → rede

Auto: assim que o cliente clica "Adicionar estabelecimento", a org dele (criada na migração) deixa de ser invisível e o seletor de estabelecimento aparece no sidebar.

---

## 6. Impacto em Funcionalidades Existentes

| Funcionalidade | Impacto | Ação |
|---|---|---|
| **Cardápio público (\`/menu/:slug\`)** | Slug continua sendo do **estabelecimento**, não da org. Cada loja tem URL própria. | Nenhuma. |
| **Pedidos / KDS / PDV** | 100% por estabelecimento. Sem mudança. | Filtro por \`restaurant_id\` continua. |
| **Caixa / Operadores** | Por estabelecimento. | Sem mudança. |
| **Estoque (CMV)** | Por estabelecimento (não faz sentido compartilhar). | Sem mudança. |
| **Cupons** | Decisão: por loja (atual) ou por rede (novo). Sugestão: campo \`scope\` em \`coupons\` (\`establishment\` / \`organization\`). | Nova coluna + UI. |
| **Fidelidade** | Decisão estratégica: cliente acumula pontos na rede ou por loja? Recomendado: **por rede** (melhor experiência). | Mudar \`loyalty_progress\` para \`organization_id\`. |
| **CRM (clientes)** | Cliente é da rede, não da loja. Histórico unificado. | Tabelas \`customer_*\` migrarem para \`organization_id\`. |
| **WhatsApp / Notificações** | Cada estabelecimento tem seu próprio número. | Sem mudança. |
| **Relatórios** | Adicionar filtro "Toda a rede" × "Loja X". | UI nova + queries agregadas. |
| **Pagamentos (Mercado Pago)** | Cada estabelecimento pode ter sua própria conta MP (franqueados independentes) ou compartilhar a da org. | Decisão por wizard: "Usar conta da rede" vs "Cadastrar conta própria". |

---

## 7. Modelo de Cobrança

Repensar o pricing:

- **Plano Starter** — 1 estabelecimento (atual)
- **Plano Pro** — até 3 estabelecimentos + dashboard de rede
- **Plano Enterprise** — ilimitado + API + SLA

Cobrança por estabelecimento ativo (\`restaurants.is_active = true\`). Adicionar loja = upgrade automático do plano.

---

## 8. Roadmap em 4 Fases

### Fase 1 — Fundação (sem mudança visível) — 1 semana
- [ ] Criar tabelas \`organizations\` + \`organization_members\`
- [ ] Migration: criar 1 org por restaurante existente
- [ ] Atualizar \`get_user_restaurant_ids()\` mantendo compatibilidade
- [ ] Testes de regressão completos no admin atual

### Fase 2 — Multi-estabelecimento básico — 2 semanas
- [ ] Seletor de estabelecimento no sidebar
- [ ] Página \`/admin/estabelecimentos\` com CRUD
- [ ] "Copiar cardápio de outra loja" no wizard de criação
- [ ] Atualizar cobrança (upgrade automático)

### Fase 3 — Equipe e permissões — 1 semana
- [ ] Página \`/admin/equipe\`
- [ ] Convite por email
- [ ] Restrição de acesso por estabelecimento
- [ ] Roles: owner / manager / staff

### Fase 4 — Visão de rede e consolidação — 2 semanas
- [ ] Dashboard \`/admin/rede\` com métricas agregadas
- [ ] Cupons com escopo organization
- [ ] Fidelidade unificada por rede
- [ ] CRM unificado por rede
- [ ] Filtros "Toda a rede" nos relatórios

---

## 9. Decisões Pendentes (precisam de validação com cliente)

1. **Cardápio compartilhado vs independente** — qual é o comportamento padrão? (Recomendação: independente com "copiar de".)
2. **Fidelidade por loja ou por rede?** (Recomendação: por rede.)
3. **CRM por loja ou por rede?** (Recomendação: por rede.)
4. **Cupons por loja ou por rede?** (Recomendação: campo \`scope\` configurável.)
5. **Pagamentos:** conta MP por loja ou da rede? (Recomendação: configurável por loja.)
6. **Onboarding:** todo cliente novo já entra como "rede de 1 loja" ou só promove quando adiciona a 2ª? (Recomendação: invisível até a 2ª.)
7. **Domínio personalizado** (ver doc separado): por loja ou por rede com subdomínios? (Ex.: \`pedido.pizzariadojoao.com/centro\` vs \`centro.pizzariadojoao.com\`.)

---

## 10. Riscos e Mitigações

| Risco | Mitigação |
|---|---|
| Migração quebra dados de clientes existentes | Fase 1 mantém 100% de compatibilidade — nenhum comportamento muda. |
| Confusão na UI para cliente single | Seletor só aparece quando há 2+ estabelecimentos. |
| RLS recursão / falha de isolamento | Manter \`get_user_restaurant_ids\` como SECURITY DEFINER + testes automatizados de isolamento. |
| Cobrança incorreta após adicionar loja | Webhook de \`restaurants.INSERT\` aciona recálculo do plano. |
| Performance de queries agregadas | Materializar views para dashboard de rede (refresh a cada 5min). |

---

## 11. Próximos Passos (antes de codar)

1. **Validar com 2-3 clientes** que têm 2+ unidades hoje e usam workarounds (múltiplas contas? planilhas?).
2. **Decidir o modelo de cardápio** (seção 2.1) com base no feedback.
3. **Definir o pricing** das tiers (seção 7).
4. **Aprovar este doc** e mover status para "Em andamento".
5. Iniciar **Fase 1** (sem impacto visível).
`;
