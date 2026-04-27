
## Diagnóstico — o que está acontecendo no CRM "Menu Tizi"

Após inspecionar `src/hooks/useCRM.ts` e `src/pages/admin/CRM.tsx`, encontrei **4 problemas reais** que tornam a aba de Campanhas confusa e o botão "Criar Campanha" inacessível:

### Problema 1: Lógica de status mutuamente exclusiva (bug conceitual)
No hook `useCRM`, o status de cada cliente é calculado assim:
```ts
let status = "active";
if (orders.length === 1) status = "new";        // ← um cliente novo NÃO conta como ativo
else if (lastDate < thirtyDaysAgo) status = "inactive";
```
Resultado: um cliente com **1 pedido recente** entra apenas em "Novos" — nunca em "Ativos". Como a "Menu Tizi" tem clientes com poucos pedidos, o segmento "Ativos" fica zerado.

> Conceitualmente, **todo cliente novo também é ativo** (acabou de comprar). O segmento "Ativos" deveria significar "comprou nos últimos 30 dias", independente de ser novo ou recorrente.

### Problema 2: Botão "Criar Campanha" desabilitado sem motivo claro
```tsx
<Button disabled={filtered.length === 0 || !canSendMessages}>
```
- Se o WhatsApp não está conectado → botão fica cinza, mas o tooltip só diz "Criar campanha para 0 clientes". O dono não entende **por que** está bloqueado.
- O botão fica escondido apenas dentro da aba "Clientes" e nos cards da aba "Segmentos" — quem entra direto em "Campanhas" só vê o estado vazio sem CTA claro.

### Problema 3: Aba "Campanhas" sem ponto de entrada para criar
A aba só mostra histórico ou um EmptyState com botão "Ir para Segmentos". O usuário precisa pular entre abas para entender o fluxo. Não há um botão "Nova Campanha" direto na aba.

### Problema 4: Falta o segmento "Todos os clientes" como card clicável
A aba "Segmentos" lista Novos / Ativos / Inativos / VIP / Frequentes, mas **omite "Todos"** — justamente o caso de uso do dono que quer mandar mensagem para a base inteira.

---

## Plano de correção

### 1. Corrigir lógica de status no `useCRM.ts`
Tornar status **não exclusivos**: novo, ativo e inativo passam a ser independentes.

```ts
// Novo: lógica baseada em recência (regra de negócio padrão CRM)
let status: "new" | "active" | "inactive" = "inactive";
if (lastDate >= thirtyDaysAgo) status = "active";   // comprou nos últimos 30d
if (orders.length === 1) status = "new";            // ainda flagra como "novo"
// "new" implica "active" no filtro, mas mantém label no perfil
```

E ajustar `filterBySegment` e `segments` para que:
- **`active`** inclua novos + recorrentes recentes (todos com pedido nos últimos 30d).
- **`new`** continue filtrando só quem tem 1 pedido.
- **Contadores** refletem a nova regra (ex: "Ativos: 3" passa a contar também os novos recentes).

### 2. Adicionar segmento "Todos os clientes" na aba Segmentos
Mostrar um card destacado **"Todos os clientes"** (com `Users` icon) no topo da grid de segmentos, antes dos filtros específicos. Clicar leva para Clientes com filtro `all` ou abre o diálogo de campanha direto.

### 3. Tornar o botão "Criar Campanha" inteligente e visível em todo lugar
- **Mensagens de tooltip específicas**:
  - Se `!canSendMessages` → "Conecte o WhatsApp Cloud API em **Configurações → WhatsApp** para enviar campanhas" + link.
  - Se `filtered.length === 0` → "Selecione um segmento que contenha clientes".
  - Caso normal → "Enviar para X clientes do segmento Y".
- **Mostrar visualmente o motivo do bloqueio**: badge ao lado do botão indicando "WhatsApp desconectado" quando aplicável (em vermelho discreto).
- **Adicionar botão "Nova Campanha" no header da aba Campanhas** — abre um seletor rápido de segmento e em seguida o `CampaignDialog`.

### 4. Criar fluxo guiado dentro da aba "Campanhas"
Substituir o EmptyState atual por um **wizard de 2 cliques**:
1. "Para quem você quer enviar?" → grid com os 6 segmentos (incluindo Todos), mostrando contagem em cada card.
2. Ao clicar no segmento → abre direto o `CampaignDialog` já com o segmento selecionado.

Isso elimina a necessidade do dono saber que precisa "ir para a aba Segmentos primeiro".

### 5. Banner explicativo no topo da aba Campanhas
Pequeno card informativo (estilo dos demais HubTabs do projeto) explicando em 1 linha:
> "Crie envios em massa via WhatsApp para grupos de clientes. Escolha um segmento → personalize a mensagem → envie. O sistema respeita janela horária e limite diário definidos pela plataforma para evitar banimento."

---

## Arquivos a modificar
- **`src/hooks/useCRM.ts`** — corrigir cálculo de `status` e `segments` (problemas 1).
- **`src/pages/admin/CRM.tsx`** — adicionar card "Todos" na aba Segmentos, refatorar a aba Campanhas com wizard + CTA + banner explicativo, melhorar tooltip do botão Criar Campanha (problemas 2, 3, 4, 5).
- **`src/components/admin/CampaignDialog.tsx`** — pequena melhoria: aceitar abertura sem segmento pré-definido (modo "escolher segmento dentro do diálogo") para suportar o novo fluxo da aba Campanhas.

## O que NÃO muda
- Permanecem inalterados: `customer_campaigns` schema, lógica anti-ban (continua só editável no superadmin), envio em massa via fila WhatsApp, templates e cupons anexáveis.
- A regra de "exibir só clientes com telefone" continua igual.

## Resultado esperado
- "Menu Tizi" passará a ver seus clientes em **"Ativos"** (não só em "Novos") porque eles têm pedido recente.
- Existirá segmento **"Todos os clientes"** acessível em 1 clique para envio à base completa.
- O botão "Criar Campanha" sempre dirá **por que** está bloqueado quando estiver.
- A aba "Campanhas" terá CTA próprio e fluxo guiado, sem precisar pular entre abas.
