
Objetivo: fazer as automações de WhatsApp de pedido realmente dispararem para o cliente quando houver criação de pedido e mudança de status, mesmo com a Z-API já conectada, removendo dependências indevidas do webhook e evitando que o envio dependa de telas paralelas do CRM.

1. Corrigir a lógica que hoje bloqueia o disparo automático
- Ajustar `src/pages/admin/Orders.tsx` para não depender de `canUseAutomation` no envio de status.
- Hoje o disparo automático só roda se `canUseAutomation = conectado + webhook_url`; isso bloqueia envio outbound mesmo quando a Z-API está conectada.
- Trocar a condição para usar capacidade real de envio (`canSendMessages` / `isConnected`) e não readiness de inbound/webhook.

2. Garantir automação de status sem depender do módulo CRM
- Extrair a busca/resolução da automação `status_update` para uma função utilitária compartilhada.
- Se não existir automação ativa para `status_update`, usar fallback interno com templates padrão por status.
- Assim o envio de “confirmado”, “preparando”, “pronto”, “saiu para entrega”, “entregue” e “cancelado” funciona mesmo que o restaurante nunca tenha aberto a tela de CRM.
- Continuar respeitando template customizado quando existir automação cadastrada.

3. Implementar o disparo automático logo após criação do pedido
- Revisar `src/pages/Checkout.tsx` para enviar a mensagem inicial de pedido recebido/criado após o insert do pedido ser confirmado.
- Usar o template `post_order` (ou fallback equivalente) com placeholders reais do pedido.
- Aplicar regra segura:
  - só tentar enviar se houver `customer_phone`
  - só em delivery/retirada, conforme o fluxo atual do sistema
  - falha no WhatsApp não pode quebrar a criação do pedido nem o redirect do checkout
- Registrar logs para que o pedido siga funcionando mesmo se o provedor rejeitar o envio.

4. Centralizar montagem das mensagens operacionais
- Extrair para helper compartilhado a composição dos placeholders usados em pedidos:
  - `{nome}`
  - `{numero_pedido}`
  - `{status_pedido}`
  - `{itens_pedido}`
  - `{valor_total}`
  - `{endereco_entrega}`
  - `{link_localizacao}`
  - `{tempo_estimado}`
  - `{link_rastreamento}`
  - `{nome_restaurante}`
  - `{telefone_restaurante}`
  - `{ultimo_produto}`
- Reutilizar esse helper tanto em `Checkout.tsx` quanto em `Orders.tsx` para evitar divergência entre mensagem de criação e mensagem de atualização.

5. Corrigir o contrato de “capacidade” no hook do WhatsApp
- Ajustar `src/hooks/useWhatsAppIntegration.ts` para separar claramente:
  - `canSendMessages`: sessão conectada
  - `canUseAutomation`: automações operacionais outbound liberadas quando conectado
  - `webhookReady`: apenas para inbound/histórico avançado
- Remover o acoplamento atual onde automação outbound depende de `webhook_url`.
- Se necessário, manter um estado separado para “chat bidirecional pronto”, sem bloquear automações de pedido.

6. Melhorar observabilidade do fluxo de envio
- Adicionar tratamento explícito de erro em `Orders.tsx` e `Checkout.tsx` com logs claros no console:
  - pedido criado, envio tentado
  - status alterado, envio tentado
  - motivo da falha retornado por `invokeWhatsAppSend`
- Preservar os registros em `whatsapp_messages_log` e `customer_messages` como fonte de auditoria.
- Exibir mensagens de erro mais claras quando a sessão estiver desconectada ou quando faltar telefone do cliente.

7. Refinar o comportamento funcional esperado
- Cenário 1: cliente faz pedido → sistema cria pedido → envia mensagem inicial “pedido recebido/confirmado de recebimento”.
- Cenário 2: admin muda status → sistema envia atualização correspondente.
- Cenário 3: Z-API conectada, mas sem webhook → mensagens outbound continuam funcionando.
- Cenário 4: automação customizada ausente → sistema usa template padrão do status.
- Cenário 5: erro no envio → pedido e atualização de status continuam salvos normalmente.

8. Arquivos principais a ajustar
- `src/pages/Checkout.tsx`
- `src/pages/admin/Orders.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/lib/whatsapp-templates.ts`
- criar um helper compartilhado para payload/mensagem operacional de pedido (ex.: `src/lib/whatsapp-order-messages.ts`)

9. Causa raiz identificada
- O envio automático de status hoje está preso a `canUseAutomation`, que exige webhook pronto, embora envio outbound pela Z-API não dependa disso.
- O envio “post_order” não está acoplado ao fechamento do checkout.
- A automação default de `status_update` é semeada no fluxo do CRM, então o módulo de pedidos pode ficar sem automação ativa se o CRM nunca foi aberto.

10. Resultado esperado
- As mensagens de pedido recebido e mudanças de status passam a chegar no cliente de forma consistente.
- O restaurante não precisa abrir o CRM para que automações operacionais básicas funcionem.
- O WhatsApp conectado via Z-API passa a operar como canal transacional real do pedido, não apenas como módulo manual.
