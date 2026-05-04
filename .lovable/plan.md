## Problema

Hoje, ao clicar no botão de suporte (FAB), abre um menu com 3 opções: "Chat ao vivo", "Abrir ticket" e "Enviar feedback". O botão "Abrir ticket" não está funcionando, e o fluxo está confuso — o usuário quer que o suporte seja **chat ao vivo direto**, sem passar por ticket. Além disso, quando o chat abre, ele aparece como um painel lateral grande (Sheet ocupando lateral inteira), não como um chatzinho discreto no canto.

## O que vai mudar

### 1. FAB de suporte abre chat direto
- Ao clicar no botão de suporte (ícone de salva-vidas), o **chat ao vivo abre imediatamente** no canto inferior direito.
- Remover o submenu intermediário com "Abrir ticket" / "Chat ao vivo".
- Manter um segundo botão menor (separado) para **Feedback / Sugestão / NPS**, já que é um fluxo diferente (não-conversacional).

### 2. Remover fluxo de tickets antigo
- Remover o componente `SupportTicketDialog` do FAB (não será mais acessível via UI).
- Os tickets antigos continuam no banco (histórico), mas o canal padrão de atendimento passa a ser o chat ao vivo.
- A página `/superadmin/atendimento` continua mostrando tickets antigos numa aba separada e o LiveChatBoard como aba principal.

### 3. Chat como widget flutuante no canto
- Trocar o `Sheet` lateral por um **popover/card flutuante** ancorado no canto inferior direito, acima do FAB.
- Tamanho: ~360px de largura × ~520px de altura no desktop; tela cheia no mobile.
- Mesmo conteúdo interno (cabeçalho com status do atendente, fila, mensagens, input, avaliação 1-5★ ao encerrar).
- Animação de fade-in + slide-up ao abrir.
- Botão de fechar (X) no cabeçalho minimiza o widget sem encerrar a sessão (a sessão continua na fila/ativa em segundo plano).
- Quando há mensagens não lidas e o widget está fechado, mostrar **badge vermelho com contador** sobre o FAB.

### 4. Estrutura final do FAB

```text
canto inferior direito:
  [ícone balão]  ← Suporte (abre chat direto)
  [ícone coração] ← Feedback (abre dialog)
```

Dois botões empilhados, sem menu intermediário.

## Arquivos afetados

- `src/components/admin/SupportFAB.tsx` — remover menu, abrir chat direto, manter botão de feedback separado.
- `src/components/admin/SupportChatWidget.tsx` — substituir `Sheet` por card flutuante (`fixed bottom-20 right-4`), responsivo, com badge de não-lidas.
- `src/hooks/useSupportChat.ts` — expor contagem de mensagens não lidas (mensagens recebidas enquanto widget fechado).
- `src/components/admin/SupportTicketDialog.tsx` — não é mais referenciado (pode ficar no repo como histórico, mas removido do FAB).

## Detalhes técnicos

- O widget flutuante usará `position: fixed` com z-index acima do FAB; o FAB ficará escondido enquanto o chat estiver aberto no desktop, ou o chat ocupará tela cheia no mobile (`w-screen h-[100dvh]` quando `< sm`).
- Contador de não-lidas: rastrear `lastSeenMessageId` em estado local; ao abrir o widget, marcar todas como lidas. Realtime já entrega novas mensagens via canal Supabase.
- Minimizar (X) ≠ encerrar: encerrar continua via botão "Encerrar atendimento" no rodapé, que dispara avaliação 1-5★.
- Sem mudanças no banco — RPCs `start_support_chat`, `claim_next_support_chat`, `end_support_chat` continuam iguais.