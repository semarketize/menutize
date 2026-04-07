
Objetivo: corrigir o problema global dos pedidos no admin, porque agora não é só o pedido #8 — atualização de status e exclusão estão falhando para todos.

Diagnóstico que sustenta a correção:
- A leitura dos pedidos funciona: a query de `orders` retorna normalmente e os dados do restaurante também. Isso indica que o banco e as permissões básicas de leitura não são o bloqueio principal.
- O problema está na camada cliente/sessão: o `AuthContext` ainda faz trabalho assíncrono dentro de `onAuthStateChange`, exatamente no ponto mais sensível da restauração do token.
- Na tela de pedidos, as mutations dependem de uma sessão já estabilizada, mas hoje elas não validam isso antes de tentar atualizar/deletar.
- A página usa um `isPending` global por mutation. Quando uma operação entra em timeout ou fica presa, a UI inteira da ação fica contaminada.
- Há também warning do `AlertDialog` no console; ele não explica sozinho o bug de status, mas indica que a composição atual do fluxo de exclusão precisa ser saneada.

Plano de implementação

1. Corrigir o fluxo de sessão em `src/contexts/AuthContext.tsx`
- Remover `await` dentro do callback de `supabase.auth.onAuthStateChange`.
- Fazer o bootstrap da sessão com `getSession()` primeiro e tratar o callback de auth como atualização leve, sem bloquear o fluxo.
- Separar a checagem de cargos (`has_role`) da transição do evento de auth, para evitar corrida entre restauração da sessão e chamadas autenticadas.
- Manter o `loading`/estado de prontidão consistente para que telas administrativas só operem quando a sessão estiver realmente pronta.

2. Blindar a tela `src/pages/admin/Orders.tsx` contra sessão parcialmente pronta
- Passar a depender explicitamente do estado de auth pronto antes de habilitar query e ações.
- Antes de cada mutation de status/exclusão, validar que existe sessão ativa; se não houver, mostrar erro claro em vez de deixar spinner infinito.
- Continuar usando timeout, mas com tratamento mais confiável: rejeitar, limpar estado local e liberar os botões sempre.

3. Refatorar as mutations de pedidos
- Trocar o controle global atual por estado por pedido/ação (`updatingOrderId`, `deletingOrderId`) para não “travar” toda a página quando uma operação falhar.
- Fazer o update com retorno confirmado do banco (`select().single()` ou equivalente), para atualizar a UI com o status real persistido.
- Em `onSuccess`, sincronizar lista e dialog selecionado.
- Em `onError`/`onSettled`, sempre resetar os estados locais e invalidar/refetch da lista para evitar descompasso visual.

4. Ajustar o fluxo de exclusão
- Revisar a implementação do `AlertDialog` usado em `Orders`, porque há warnings de ref no console após a introdução desse fluxo.
- Garantir que a confirmação só dispare a exclusão uma vez e que o fechamento do dialog não limpe o alvo antes da mutation capturar o pedido correto.
- Fechar dialog de detalhes e dialog de exclusão somente após sucesso real.

5. Verificação de compatibilidade com o código existente
- Preservar o comportamento atual da tela: tabela, kanban, impressão, WhatsApp, filtros e exportação.
- Não mexer em banco nem em RLS nesta etapa, porque os sinais atuais apontam para problema de sessão/mutation no frontend, não de schema.

Arquivos previstos
- `src/contexts/AuthContext.tsx` — estabilizar restauração de sessão e checagem de cargos
- `src/pages/admin/Orders.tsx` — reestruturar query/actions de status e exclusão
- `src/components/ui/alert-dialog.tsx` — ajustar se necessário para remover o warning e evitar efeito colateral no fluxo de exclusão

Resultado esperado
- Status volta a avançar normalmente (confirmado → preparando etc.)
- Exclusão passa a funcionar sem timeout falso
- Falhas deixam feedback claro, sem spinner preso
- Um pedido com erro não bloqueia os demais
