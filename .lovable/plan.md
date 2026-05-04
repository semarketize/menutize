Vou corrigir o fluxo do Chat ao Vivo no painel Super Admin para que o atendente consiga realmente assumir a conversa e responder, em vez de apenas selecionar a sessão em espera.

Plano de implementação:

1. Corrigir a lógica de seleção da fila
- Hoje clicar no card da fila só seleciona a sessão em status `waiting`, mas a caixa de resposta só aparece para sessão `active`.
- Vou alterar o clique do item em `Fila` para executar a ação de assumir atendimento dessa sessão, mudando o status para `active`, vinculando ao Super Admin logado e abrindo a conversa já com campo de mensagem.
- O botão `Atender próximo` continuará existindo, mas também será usado de forma consistente para assumir o próximo atendimento.

2. Criar uma ação específica para “atender esta conversa”
- A função atual `claim_next_support_chat` sempre pega o primeiro da fila, o que limita a UI.
- Vou adicionar uma função segura no banco para o Super Admin assumir uma sessão específica em status `waiting`, com validação de permissão `super_admin`, limite de atendimentos simultâneos e proteção contra concorrência.
- Essa função também gravará uma mensagem de sistema do tipo “Atendente entrou no atendimento.”

3. Ajustar o hook do Super Admin
- Em `useSupportLiveChat.ts`, vou adicionar `claimSession(sessionId)` além de `claimNext()`.
- Após assumir, o hook atualizará a lista imediatamente e retornará a sessão ativa para a UI selecionar.
- Também vou reforçar o fallback de carregamento da conversa para não depender exclusivamente do join com restaurantes.

4. Melhorar a experiência visual do atendimento
- Na coluna da fila, o card aguardando terá botão/label claro: `Atender agora`.
- Ao selecionar uma conversa ainda não assumida, a área central mostrará uma orientação clara e botão para iniciar atendimento, em vez de parecer uma conversa travada sem campo de resposta.
- Após assumir, a conversa sairá da fila e aparecerá em `Minhas conversas`, com o input de resposta liberado.
- Vou adicionar estados de carregamento e mensagens de erro quando a ação de assumir falhar.

5. Manter segurança e isolamento
- A nova função só permitirá acesso a usuários com papel `super_admin` validado no backend.
- Não vou expor dados fora das regras existentes de RLS.
- A inserção de mensagens continuará usando as políticas atuais: admins do restaurante escrevem como `admin`, Super Admin escreve como `agent`.

Resultado esperado:
- O Super Admin verá o restaurante na fila.
- Poderá clicar em `Atender agora` ou em `Atender próximo`.
- A sessão mudará para ativa, entrará em `Minhas conversas` e abrirá a caixa para enviar mensagens.
- O restaurante receberá a mensagem em tempo real no widget de suporte.
- O Super Admin poderá encerrar o atendimento com avaliação e comentário, como já foi iniciado no fluxo anterior.