
Objetivo: deixar o WhatsApp pronto para uso em escala por donos de restaurante, com fluxo self-service de conexão do número, envio manual, automações funcionando e visibilidade clara do que está ou não operacional.

1. Tornar o fluxo 100% orientado ao restaurante
- Ajustar `/admin/whatsapp-api` para assumir explicitamente que cada restaurante conecta seu próprio número.
- Reorganizar a página em blocos que respondam às dúvidas principais do dono:
  - Meu número está realmente conectado?
  - Posso enviar mensagens agora?
  - As automações estão liberadas?
  - O webhook está pronto?
  - Quais mensagens já saíram e quais chegaram?

2. Separar “cadastro do restaurante” de “número realmente conectado”
- Manter na UI dois campos distintos:
  - Telefone do restaurante (cadastro interno)
  - Número validado pela instância (retorno real da Z-API via `/status` e `/device`)
- Mostrar também:
  - data da última verificação
  - data da conexão
  - origem da informação
- Se não houver confirmação da API, exibir “não validado”, mesmo que exista número salvo internamente.

3. Fechar o setup self-service dentro da própria tela
- Criar um checklist operacional claro com estados reais:
  - credenciais salvas
  - credenciais validadas
  - QR gerado
  - celular conectado
  - instância conectada
  - webhook configurado
  - envio testado
  - eventos recebidos
- Cada etapa precisa ter ação direta na interface, sem depender do Super Admin para operar o dia a dia.

4. Deixar o webhook realmente pronto para operação
- Hoje a tela já mostra a URL, mas falta transformar isso em configuração operacional clara.
- Ajustar `whatsapp-config` e a UI para exibir:
  - URL exata do webhook do projeto
  - verify token esperado
  - instruções objetivas de configuração na Z-API
  - status: não configurado / configurado / aguardando teste / recebendo eventos
- Enquanto webhook não estiver confirmado, o sistema deve avisar que:
  - mensagens inbound podem não aparecer
  - status delivered/read/failed pode não atualizar
  - o chat ficará incompleto

5. Melhorar a recepção e auditoria de eventos
- Revisar `supabase/functions/whatsapp-webhook/index.ts` para tratar os formatos da Z-API de forma mais robusta e previsível.
- Persistir melhor o rastro técnico dos eventos recebidos, incluindo:
  - tipo do evento
  - telefone
  - status
  - payload bruto resumido
  - horário
  - restaurante relacionado
- Se a estrutura atual for insuficiente, adicionar uma tabela dedicada de log bruto de webhook com RLS para admin do restaurante e super admin.
- Isso permite testar de verdade se a instância está recebendo callbacks.

6. Transformar a aba de conversas em canal operacional principal
- Reaproveitar `ConversationsTab`, mas ajustar a experiência para funcionar como “WhatsApp interno” do restaurante.
- Garantir:
  - lista de conversas confiável
  - histórico inbound/outbound
  - resposta manual no mesmo fluxo
  - atualização em tempo real
  - distinção entre mensagem manual, automação, campanha e status de pedido
- A área de WhatsApp vira o lugar principal de operação; o CRM passa a ser complementar.

7. Melhorar o envio manual e o teste operacional
- Fortalecer `useWhatsAppIntegration` e `whatsapp-send` para validar antes do envio:
  - credenciais presentes
  - instância conectada
  - número de destino normalizado
  - erro da Z-API traduzido para mensagem útil
- Na página admin, incluir um bloco de teste real:
  - informar número
  - enviar mensagem
  - mostrar resultado
  - registrar no histórico imediatamente
- O restaurante precisa conseguir comprovar sozinho que a integração está viva.

8. Integrar automações com estado real da conexão
- Revisar os pontos que disparam mensagens automáticas, especialmente:
  - `src/pages/admin/Orders.tsx`
  - `src/components/admin/AutomationsTab.tsx`
  - `src/components/admin/CampaignDialog.tsx`
- Regras:
  - automações só disparam quando a instância estiver realmente conectada
  - se falhar, o motivo precisa aparecer no histórico/log
  - logs precisam indicar origem do disparo: manual, automação, campanha, pedido/status
- Isso deixa o produto revendedor pronto para operação sem comportamento “silencioso”.

9. Ajustar os hooks para visão consolidada de operação
- Evoluir `src/hooks/useWhatsAppIntegration.ts` para centralizar:
  - integração salva
  - status normalizado
  - webhook readiness
  - conversas
  - logs de envio
  - eventos recebidos
  - capacidade real de envio e automação
- Evitar dependência em sinais fracos como texto solto de erro ou apenas número salvo.

10. Melhorar a comunicação visual da tela admin
- Trocar mensagens genéricas por estados claros:
  - “Conectado e pronto para enviar”
  - “Credenciais salvas, mas celular ainda não conectado”
  - “Webhook pendente: histórico incompleto”
  - “Teste de envio falhou”
  - “Eventos recebidos com sucesso”
- A meta é que qualquer dono de restaurante entenda a situação sem suporte técnico.

11. Ajustes de backend necessários
- Revisar estas funções:
  - `supabase/functions/whatsapp-connection-status/index.ts`
  - `supabase/functions/whatsapp-direct-connect/index.ts`
  - `supabase/functions/whatsapp-instance-diagnostics/index.ts`
  - `supabase/functions/whatsapp-send/index.ts`
  - `supabase/functions/whatsapp-webhook/index.ts`
  - `supabase/functions/whatsapp-config/index.ts`
- Foco:
  - refletir o estado real da Z-API
  - não confundir número salvo com conexão ativa
  - expor configuração necessária do webhook
  - registrar melhor o fluxo de entrada e saída

12. Possível ajuste de banco
- Se necessário para auditoria completa, criar tabela dedicada para eventos/webhooks recebidos.
- Aplicar RLS com isolamento por `restaurant_id`, mantendo Super Admin com visão global e admin do restaurante vendo apenas seus próprios eventos.

Arquivos principais a ajustar
- `src/pages/admin/WhatsAppApi.tsx`
- `src/components/admin/ConversationsTab.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/components/admin/AutomationsTab.tsx`
- `src/components/admin/CampaignDialog.tsx`
- `src/pages/admin/Orders.tsx`
- `supabase/functions/whatsapp-config/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-instance-diagnostics/index.ts`
- `supabase/functions/whatsapp-send/index.ts`
- `supabase/functions/whatsapp-webhook/index.ts`

Resultado esperado
- Cada restaurante poderá conectar seu próprio número com clareza.
- O painel mostrará se a instância está realmente conectada ou não.
- O restaurante conseguirá testar envio e enxergar histórico real.
- As automações só rodarão quando a integração estiver pronta.
- O webhook deixará de ser implícito e passará a ser parte visível do setup.
- O produto ficará pronto para revenda com operação self-service muito mais confiável.
