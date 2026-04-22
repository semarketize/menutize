
Objetivo: transformar a conexão do WhatsApp em um onboarding realmente utilizável para o dono do restaurante, corrigindo o ponto em que hoje o login acontece mas a seleção/ativação do número não conclui, sem abandonar a API oficial.

Diagnóstico confirmado
- O problema atual não é mais o JSSDK.
- O login com a Meta já acontece, mas o fluxo para antes da etapa que devolve os dados finais do número (`waba_id` e `phone_number_id`).
- Hoje a interface já tenta “esperar o fim”, porém depende de um retorno muito específico do Embedded Signup e não trata bem os cenários em que:
  - a Meta abre nova aba em vez de popup,
  - o usuário para antes da confirmação final,
  - o número existente entra em um caminho de onboarding/coexistência diferente,
  - a Meta devolve estado intermediário em vez do payload final esperado.
- Também existe um problema de produto: a tela explica demais tecnicamente e guia de menos operacionalmente.

Direção recomendada
- Manter a API oficial.
- Modelar a experiência no estilo Manychat/Kommo: mesma base oficial da Meta, mas com um fluxo guiado, estados claros, checklist prévio, validações e mensagens de progresso.
- Não prometer “apenas popup”, porque isso não é garantido pelo navegador/Meta. O produto deve funcionar bem tanto em popup quanto em nova aba.
- Tratar “coexistência” como cenário oficial suportado quando a Meta oferecer esse caminho para o número existente, sem depender de QR code.

O que será implementado

1. Reestruturar a jornada de conexão em etapas claras
- Substituir o bloco atual por um onboarding com estados:
  1. Preparar conta
  2. Entrar com Facebook
  3. Escolher/confirmar número
  4. Conectar à plataforma
  5. Sincronizar templates e conversas
- Mostrar visualmente em qual etapa o usuário está.
- Trocar textos genéricos por instruções operacionais curtas:
  - “Escolha a empresa”
  - “Selecione ou cadastre o número”
  - “Conclua a verificação do número”
  - “Só feche a janela após a confirmação final”

2. Fortalecer o componente `WhatsAppEmbeddedSignup`
- Revisar o listener do `postMessage` para suportar melhor estados intermediários e capturar mais contexto do assistente.
- Persistir um estado de onboarding mais rico no frontend, em vez de depender apenas de:
  - retorno do `FB.login`
  - evento `FINISH`
- Adicionar logs diagnósticos explícitos para:
  - callback com `code`
  - eventos de progresso/cancelamento/finalização
  - ausência de `phone_number_id`
  - ausência de `waba_id`
- Diferenciar:
  - login concluído
  - onboarding do número em andamento
  - número não selecionado
  - número selecionado mas ainda não validado
  - conexão concluída

3. Melhorar o tratamento do caso “login feito, mas número não conectado”
- Em vez de apenas exibir erro, mostrar uma tela de continuação orientada:
  - “Sua conta foi autenticada, mas o número ainda não foi finalizado”
  - ações sugeridas
  - o que falta exatamente
- Se a Meta não devolver os IDs finais, a interface deve explicar o bloqueio em linguagem de negócio, não técnica.
- O objetivo é eliminar a sensação de “deu certo, mas não conectou e não sei por quê”.

4. Adaptar a experiência para coexistência/número já existente
- Deixar a UI preparada para dois cenários do restaurante:
  - já tem número WhatsApp Business
  - ainda vai cadastrar um número
- Explicar dentro da tela que o número do próprio restaurante pode ser conectado pelo assistente oficial, inclusive quando a Meta levar por etapas adicionais.
- Se a Meta exigir um fluxo diferente para número existente/coexistência, refletir isso na UX com textos e estado específicos, em vez de tratar tudo como falha genérica.

5. Revisar a troca de `code` no backend para cenários reais de onboarding
- Endurecer a edge function `whatsapp-exchange-code` para retornar erros mais úteis quando:
  - o `code` veio, mas o número não está pronto,
  - o número escolhido ainda não devolveu metadata completa,
  - a conta foi autenticada mas ainda não ficou apta para uso.
- Salvar mensagens de erro legíveis em `last_error` para aparecerem no painel.
- Se necessário, complementar a validação consultando metadados adicionais do número/WABA antes de marcar como `connected`.

6. Ajustar a tela `/admin/whatsapp-api` para parecer produto, não painel técnico
- Reduzir o destaque do bloco técnico e mover diagnóstico avançado para área colapsável.
- Manter na área principal apenas:
  - benefício,
  - passos,
  - status atual,
  - próximo passo,
  - sucesso real da conexão.
- Mostrar claramente quando o número já está conectado e pronto para:
  - automações,
  - templates,
  - conversas.

7. Confirmar o comportamento esperado de popup vs nova aba
- Não tentar “forçar” uma promessa de popup único.
- Tratar ambas as aberturas como oficiais e válidas.
- Ajustar a copy para remover a expectativa errada de que abrir nova aba significa defeito.
- O foco será continuidade do fluxo, não o tipo de janela.

8. Validar o pós-conexão completo
- Depois da conexão bem-sucedida, a tela deve executar a sequência:
  1. marcar integração como conectada,
  2. exibir número e negócio conectados,
  3. oferecer sincronização de templates,
  4. confirmar que as automações usarão o número do restaurante,
  5. preparar a base para o uso em conversas.
- Isso alinha a funcionalidade com o objetivo real do produto: o restaurante conectar o próprio número e operar automações e atendimento por ele.

Arquivos principais
- `src/components/admin/WhatsAppEmbeddedSignup.tsx`
- `src/pages/admin/WhatsAppApi.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `supabase/functions/whatsapp-exchange-code/index.ts`

Sem mudanças planejadas
- Sem alteração no cliente gerado de backend
- Sem troca para Z-API nesta rodada
- Sem mudança de schema/RLS nesta primeira correção, a menos que a revisão do fluxo mostre necessidade real para armazenar estado intermediário do onboarding

Resultado esperado
- O restaurante entende exatamente como conectar o próprio número.
- O fluxo deixa de parecer “login ok, mas conexão falhou sem motivo”.
- A experiência fica no padrão recomendado para API oficial: guiada, previsível e clara.
- Quando o número for realmente concluído no assistente da Meta, ele ficará conectado no painel para automações, templates e conversas.
