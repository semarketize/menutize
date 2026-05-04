# Corrigir fila vazia no Chat ao vivo (Super Admin)

## Diagnóstico

- O painel Super Admin → Atendimento → Chat ao vivo mostra o badge **"1"** na aba (contador correto), mas a coluna **"Fila (0) — Nenhum chat aguardando"** fica vazia, sem permitir clicar para atender.
- Confirmado no banco: existe 1 sessão com `status = 'waiting'` aguardando atendimento.
- Causa raiz: a listagem da fila em `useSupportLiveChat.ts` faz `.select("*, restaurants(name)")` na tabela `support_chat_sessions`, mas essa tabela **não possui chave estrangeira para `restaurants`** (só existe FK para `support_tickets`). Sem o relacionamento declarado, o PostgREST recusa o embed e a query devolve erro silencioso — por isso `sessions` fica vazio mesmo havendo registros, enquanto o contador (que não usa o embed) mostra 1.

## Mudanças

### 1. Migration SQL — criar a FK que faltava
- Adicionar `FOREIGN KEY (restaurant_id) REFERENCES public.restaurants(id) ON DELETE CASCADE` em `public.support_chat_sessions`.
- Isso habilita o embed `restaurants(name)` no PostgREST e garante integridade referencial.

### 2. `src/hooks/useSupportLiveChat.ts`
- Em `useLiveChatBoard.refresh` e em `useLiveChatConversation`: capturar e logar erro do Supabase (`if (error) console.error(...)`) para evitar futuras falhas silenciosas.
- Como fallback defensivo (caso o embed ainda falhe por qualquer motivo), buscar nomes dos restaurantes em uma segunda query (`in('id', ids)`) e mesclar manualmente — assim a fila sempre aparece, mesmo que o relacionamento PostgREST não esteja sincronizado.

### 3. `src/components/superadmin/LiveChatBoard.tsx`
- Pequeno ajuste visual: quando há sessões `waiting` mas nenhum item visível por algum motivo, mostrar mensagem de erro/recarregar em vez de "Nenhum chat aguardando" silencioso.
- Garantir que o realtime (`postgres_changes` em `support_chat_sessions`) já dispara `refresh()` — manter como está, apenas confirmar logging.

## Resultado esperado

- A sessão atualmente em espera aparece imediatamente na coluna **Fila** com nome do restaurante e tempo de espera.
- O botão **"Atender próximo"** (já habilitado pelo `queue.length > 0`) chama `claim_next_support_chat` e abre a conversa para o Super Admin responder em tempo real.
- Novas sessões criadas pelo widget de suporte do admin aparecem na fila via Realtime sem precisar recarregar.
