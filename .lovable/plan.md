# Reorganização do Painel Administrativo

## 🎯 Objetivo

O painel hoje tem **21 rotas planas** distribuídas em 4 grupos no sidebar. Funcionalidades que pertencem ao mesmo fluxo mental do dono de restaurante estão espalhadas (ex.: PDV, Caixa, Operadores e Fiado em itens separados; QR Codes na Operação enquanto é setup; configuração de WhatsApp longe das outras integrações).

A meta é organizar **por intenção do usuário**, não por entidade técnica:
- "Quero atender pedidos" → 1 lugar
- "Quero ver/operar dinheiro do dia" → 1 lugar
- "Quero analisar resultado" → 1 lugar
- "Quero fazer marketing" → 1 lugar
- "Quero configurar algo" → 1 lugar

Resultado: sidebar passa de **17 itens visíveis** para **9 itens principais**, mantendo todas as funcionalidades acessíveis em no máximo 2 cliques.

---

## 🗺️ Nova Arquitetura do Sidebar

### Antes (atual)
```
Principal:  Dashboard
Cardápio:   Categorias, Produtos
Operação:   Pedidos, KDS, Entregadores, PDV/Caixa, Operadores, Modo Garçom, QR Codes
Negócio:    CRM, Fiado, Cupons, WhatsApp, CMV, Conta Online, Relatórios, Avaliações
Conta:      Configurações, Preview
```

### Depois (proposto)
```
Principal:    Dashboard

Cardápio:     Categorias
              Produtos

Pedidos:      Pedidos & Entregas    ← hub com abas (Pedidos | KDS | Entregadores | Garçom)

Caixa & Vendas:  Caixa & PDV         ← hub com abas (PDV | Caixa Aberto | Operadores | Fiado)

Financeiro & Análise:
              Conta Online           (mantém rota separada — fluxo crítico)
              CMV
              Relatórios

Marketing:    Clientes (CRM)         ← com aba Conversas WhatsApp de volta
              Cupons
              Avaliações

Conta:        Configurações          ← hub interno; agora absorve QR Codes + WhatsApp setup
              Preview
```

**Contagem:** 17 → 11 itens no menu lateral, sem perder funcionalidade.

---

## 📋 Mudanças Detalhadas por Hub

### 1. Hub "Pedidos & Entregas" — `/admin/pedidos`
Cria nova página com `Tabs` no topo e roteamento por query string (`?tab=lista|kds|entregadores|garcom`) para preservar deep-links e bookmarks.

**Abas:**
- **Lista** — conteúdo atual de `/admin/orders`
- **KDS (Cozinha)** — conteúdo atual de `/admin/kds`
- **Entregadores** — conteúdo atual de `/admin/drivers`
- **Modo Garçom** — conteúdo atual de `/admin/waiter`

**Compatibilidade:** rotas antigas (`/admin/orders`, `/admin/kds`, `/admin/drivers`, `/admin/waiter`) viram `Navigate` para `/admin/pedidos?tab=...` para não quebrar links existentes.

**Por quê:** todo o fluxo "pedido entrou → cozinha preparou → entregador saiu / garçom serviu" vive no mesmo contexto mental. Hoje exige 4 cliques diferentes no menu.

---

### 2. Hub "Caixa & PDV" — `/admin/caixa`
Página única com `Tabs` agrupando operação diária de balcão.

**Abas:**
- **PDV** — venda balcão (`/admin/pos` atual)
- **Caixa Aberto** — abertura/fechamento e movimentos (`/admin/cash-register` atual)
- **Operadores** — gerenciamento de PINs/usuários do caixa (parte de `/admin/cash-register` que cuida de operadores; será extraída em sub-componente se hoje estiver misturada)
- **Fiado** — `/admin/fiado` atual (CustomerTabs)

**Compatibilidade:** redirects de `/admin/pos`, `/admin/cash-register`, `/admin/fiado` para `/admin/caixa?tab=...`.

**Por quê:** quem opera o caixa transita o dia inteiro entre essas 4 telas. Unificar elimina troca de contexto.

---

### 3. Grupo "Financeiro & Análise" (sem hub — rotas separadas)
Mantém 3 itens distintos no menu porque cada um tem fluxo profundo próprio (não cabe bem em tabs):

- **Conta Online** (`/admin/financeiro`) — saldo, saques, transações Pagar.me. Mantém como está.
- **CMV** (`/admin/cmv`) — insumos, fichas técnicas, compras. Mantém como está.
- **Relatórios** (`/admin/reports`) — dashboards e exports. Mantém como está.

**Por quê:** essas três páginas já são "modos de uso" densos. Forçar tabs prejudicaria a usabilidade. Apenas o agrupamento visual no sidebar muda.

---

### 4. Grupo "Marketing"
- **Clientes (CRM)** (`/admin/crm`) — **recupera a aba "Conversas"** do WhatsApp (que ficou no CRM por decisão sua nesta iteração). Continua com as 5 abas atuais (Clientes, RFV, Segmentos, Campanhas, Insights) + **Conversas**.
- **Cupons** (`/admin/coupons`) — mantém.
- **Avaliações** (`/admin/reviews`) — mantém.

**Importante:** o componente `ConversationsTab` continua dentro do CRM. O **inbox** (que hoje está em `/admin/whatsapp-api`) permanece acessível pelo CRM. A página `/admin/whatsapp-api` deixa de existir como item de menu — vira sub-aba de Configurações (ver próximo item).

---

### 5. Configurações absorve setup de WhatsApp + QR Codes
A página `/admin/restaurant` continua sendo **uma tela única** (decisão sua), mas ganha **2 novas abas internas** ao final:

- **Mesas & QR Codes** — conteúdo atual de `/admin/qrcodes` (impressão em lote, gerador de QR por mesa)
- **WhatsApp (Conexão)** — setup do QR Code Z-API, credenciais Meta Cloud, status da conexão, mensagens automáticas (conteúdo atual de `/admin/whatsapp-api` exceto o inbox de conversas)

**Compatibilidade:** `/admin/qrcodes` e `/admin/whatsapp-api` viram `Navigate` para `/admin/restaurant?tab=qrcodes` e `?tab=whatsapp`.

**Por quê:** QR Codes de mesa são configurados uma vez e raramente revisitados — é setup, não operação. Conexão do WhatsApp idem. Ambos pertencem à categoria mental "configurar meu negócio".

---

## 🧭 Padrão Técnico para os Hubs com Abas

Todos os hubs (Pedidos & Entregas, Caixa & PDV) seguem o mesmo padrão:

1. **Roteamento por query string** (`?tab=xxx`) usando `useSearchParams` — preserva bookmarks, back/forward do navegador e deep-linking de notificações (ex.: badge de pedido pendente continua levando para `/admin/pedidos?tab=lista`).
2. **Componente `Tabs` do shadcn** no topo da página, com `PageHeader` acima exibindo título do hub.
3. **Lazy loading interno** de cada aba para manter o bundle inicial leve — cada conteúdo de aba vira um `lazy(() => import(...))` carregado apenas quando ativado.
4. **Badges** nas abas que tiverem contador relevante (ex.: aba Lista mostra `pendingCount`, aba KDS mostra pedidos em produção).
5. **Mobile**: tabs com scroll horizontal nativo (`overflow-x-auto`) para não quebrar em telas pequenas. Bottom nav do mobile já aponta para Pedidos como item raiz.
6. **Redirects retro-compatíveis**: rotas antigas usam `<Navigate to="..." replace />` no `App.tsx`, preservando query params relevantes (ex.: `?status=pending` em Pedidos).

---

## 🎨 Refinamentos de UX no Sidebar

Aproveitando o refactor:

- **Labels de grupo mais claros**: "Negócio" → "Marketing" (mais específico). "Operação" some (vira hub Pedidos).
- **Ordem por frequência de uso real**: Dashboard → Pedidos → Caixa → Cardápio → Marketing → Financeiro → Configurações. Hoje Cardápio vem antes de Pedidos, mas pedidos são consultados muito mais.
- **Ícones revisados** nos novos hubs:
  - Pedidos & Entregas → `ClipboardList` (mantém)
  - Caixa & PDV → `MonitorSmartphone` (unifica os 2 ícones de hoje)
- **Badge global do WhatsApp** (já implementado) migra do item "WhatsApp" para o item "Clientes (CRM)" — ou ganha um destaque na aba Conversas dentro do CRM.
- **Mobile bottom nav** atualiza os 4 atalhos: Dashboard | Pedidos | Caixa | Cardápio (substitui KDS e Produtos pela combinação mais usada).

---

## 📁 Arquivos Afetados

**Novos:**
- `src/pages/admin/Pedidos.tsx` — novo hub com tabs (Lista | KDS | Entregadores | Garçom)
- `src/pages/admin/Caixa.tsx` — novo hub com tabs (PDV | Caixa | Operadores | Fiado)
- `src/components/admin/HubTabs.tsx` — wrapper genérico de tabs com query-string sync (reutilizável)

**Modificados:**
- `src/App.tsx` — adiciona rotas `/admin/pedidos` e `/admin/caixa`; transforma rotas antigas em `<Navigate>`
- `src/components/AdminSidebar.tsx` — nova estrutura de grupos, novos labels, badge realocado
- `src/components/AdminLayout.tsx` — atualiza `routeTitles` e `mobileNavItems`
- `src/pages/admin/Restaurant.tsx` — adiciona 2 novas abas (Mesas & QR Codes, WhatsApp/Conexão)
- `src/pages/admin/CRM.tsx` — adiciona aba "Conversas" (reaproveitando componente existente)

**Mantidos (apenas viram conteúdo de aba, sem rota direta):**
- `Orders.tsx`, `KDS.tsx`, `Drivers.tsx`, `WaiterMode.tsx` → carregados dentro de `Pedidos.tsx`
- `POS.tsx`, `CashRegister.tsx`, `CustomerTabs.tsx` → carregados dentro de `Caixa.tsx`
- `TableQRCodes.tsx`, `WhatsAppApi.tsx` → carregados como tabs em `Restaurant.tsx`

**Sem mudanças funcionais internas:** nenhum componente das páginas migradas precisa ser reescrito — só passam a ser renderizados dentro de um `TabsContent` ao invés de uma rota direta. Toda a lógica de hooks, mutações e realtime continua igual.

---

## ✅ Garantias

- **Nenhuma alteração no cardápio público** (`/menu/*`, `/waiter/*`, `MenuLayout`, `PublicMenu`, etc.). Confirmado pela sua diretriz.
- **Zero quebra de links externos**: todas as URLs antigas redirecionam (ex.: WhatsApp manda link `/admin/orders?id=123` → continua funcionando via `Navigate`).
- **Notificações em tempo real continuam funcionando**: badge de pedidos novos aponta para `/admin/pedidos?tab=lista`, toast do WhatsApp aponta para `/admin/crm?tab=conversas&phone=...`.
- **Sem refactor de hooks ou queries** — só mudança de hierarquia de páginas.

---

## 🚦 Ordem de Implementação Sugerida

1. Criar `HubTabs` (componente genérico).
2. Criar `Pedidos.tsx` montando as 4 sub-páginas como tabs + redirects no `App.tsx`.
3. Criar `Caixa.tsx` idem com PDV/Caixa/Operadores/Fiado + redirects.
4. Adicionar abas "Mesas & QR" e "WhatsApp" em `Restaurant.tsx` + redirects.
5. Mover "Conversas" do `WhatsAppApi` para o `CRM.tsx` (já existia lá antes — restaurar) e atualizar o badge global.
6. Reescrever `AdminSidebar.tsx` com nova estrutura de grupos.
7. Atualizar `mobileNavItems` e `routeTitles` em `AdminLayout.tsx`.
8. QA visual + teste de redirects.