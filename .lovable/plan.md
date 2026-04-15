

## Plano: Melhorar Modo Garçom e Gestão de Mesas Admin

### Problemas Identificados

1. **Link do garçom com "restaurante não encontrado"**: O link usa UUID (`/waiter/{id}`), mas a Edge Function `verify-waiter-code` tem CORS restritivo com origens hardcoded. Além disso, o link deve usar o slug amigável para melhor UX.

2. **Isolamento do garçom**: O modo garçom público (`/waiter/:slugOrId`) já é isolado — não tem acesso ao admin. Ele só vê mesas, cardápio e cria pedidos. Isso está correto, mas precisa ficar mais claro na interface.

3. **Visão de mesas no admin**: Atualmente o admin só vê mesa livre/ocupada. Falta ver detalhes em tempo real de cada mesa sem precisar clicar.

---

### Mudanças Planejadas

#### 1. Corrigir Link do Garçom
- Usar o **slug** do restaurante em vez do UUID no link compartilhável
- Atualizar a Edge Function para usar CORS aberto (`*`) via import do SDK, igual às outras funções
- Redeployar a função

#### 2. Melhorar Visão de Mesas no Admin (WaiterMode.tsx)
- Mostrar **resumo direto nos cards das mesas** ocupadas: quantidade de itens, valor total, tempo desde abertura
- Expandir o dialog de detalhes da mesa com:
  - Todos os itens com opções/adicionais detalhados
  - Status de cada pedido com possibilidade de alterar status
  - Tempo total da mesa aberta
  - Botão de imprimir conta
- Adicionar **indicador visual** para mesas com pedidos "prontos" (cor diferente, ex: verde pulsante)
- Permitir clicar em mesas **livres** também, com opção de abrir pedido direto

#### 3. Reforçar Isolamento Visual do Garçom
- Na página admin, deixar claro que o link compartilhado **não dá acesso ao painel**
- Adicionar texto explicativo: "O garçom só tem acesso para fazer pedidos e gerenciar mesas"

---

### Detalhes Técnicos

**Arquivos modificados:**
- `supabase/functions/verify-waiter-code/index.ts` — CORS com `*` via SDK
- `src/pages/admin/WaiterMode.tsx` — Visão rica de mesas com resumo inline, dialog expandido, status management
- Possível novo componente `src/components/admin/TableDetailPanel.tsx` para o painel de detalhes

**Dados já disponíveis:** A query de `activeOrders` já traz todos os pedidos dine_in ativos com items JSONB. Basta agrupar por mesa e exibir mais dados nos cards.

**Segurança:** O modo garçom público continua usando apenas a Edge Function para autenticação por código — sem acesso a sessão admin.

