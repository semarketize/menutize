
Objetivo: transformar o módulo atual em um WhatsApp operacional de verdade para o restaurante, com setup claro, chat/histórico utilizável, testes reais e diagnóstico técnico confiável da Z-API.

1. Reposicionar a experiência do WhatsApp no painel admin
- A página `/admin/whatsapp-api` deixará de ser só uma tela de “status/QR”.
- Ela passará a ser o hub principal do WhatsApp do restaurante, com abas claras:
  - Visão geral
  - Conectar número
  - Conversas
  - Envios e automações
  - Eventos / diagnóstico
- O restaurante não terá que “adivinhar” que parte do histórico está no CRM. O chat e o histórico ficarão visíveis nessa própria área de WhatsApp.

2. Separar “telefone do restaurante” de “telefone conectado na Z-API”
- Hoje está confuso porque o número exibido pode ser apenas o que foi salvo manualmente no Super Admin.
- Ajustar a lógica e a UI para deixar explícito:
  - telefone cadastrado do restaurante
  - telefone realmente conectado pela instância
  - data/hora da última sincronização
  - data/hora da conexão
  - origem da informação (cadastro interno vs retorno real da API `/status` e `/device`)
- Se o número for apenas cadastrado, sem confirmação da API, isso deve aparecer como “não validado”.

3. Criar um onboarding passo a passo dentro da tela
- Adicionar um checklist visual de configuração Z-API:
  - salvar Instance ID
  - salvar Token
  - salvar Client-Token
  - validar credenciais
  - gerar QR
  - escanear com o celular
  - confirmar instância conectada
  - configurar webhook
  - testar envio
  - confirmar recebimento de eventos
- Cada passo mostrará status real: pendente, válido, erro, concluído.
- Isso elimina a sensação atual de que “talvez conectou, talvez não”.

4. Tornar a configuração de webhook explícita e guiada
- Hoje o sistema tem função de webhook, mas isso não está claro no fluxo do usuário.
- A tela de WhatsApp precisa mostrar:
  - URL exata do webhook do projeto
  - se existe webhook salvo na integração
  - instruções objetivas do que configurar na Z-API
  - aviso claro quando o webhook ainda não foi configurado
- Enquanto webhook não estiver configurado, a UI deve informar que:
  - histórico inbound pode não chegar
  - status de entrega/leitura pode não atualizar
  - o chat não estará completo

5. Trazer o chat/histórico para dentro do módulo WhatsApp
- Reaproveitar a base já existente de `customer_messages` e a UI de `ConversationsTab`.
- Em vez de obrigar o usuário a descobrir isso dentro do CRM, incorporar uma aba “Conversas” no WhatsApp.
- Essa aba deve permitir:
  - ver todas as conversas
  - abrir uma conversa específica
  - responder manualmente
  - ver histórico inbound/outbound
  - identificar tipo da mensagem (manual, campanha, automação, resposta)
  - ver horário e status
- O CRM pode continuar usando a mesma base, mas o WhatsApp vira a interface principal de operação.

6. Criar uma aba de “Envios e automações”
- Consolidar numa área visível:
  - últimos envios manuais
  - mensagens enviadas por campanhas
  - mensagens enviadas por automações
  - notificações de pedido enviadas automaticamente
- Exibir dados de `whatsapp_messages_log` com status:
  - queued / sent / delivered / read / failed
  - erro, quando houver
  - telefone de destino
  - horário
  - origem do disparo (manual, campanha, automação, pedido)
- Isso resolve a falta de visibilidade sobre “o que está funcionando de fato”.

7. Adicionar ferramentas reais de teste na interface
- Criar ações de teste dentro da página:
  - validar instância
  - consultar dados do celular
  - gerar QR
  - testar envio para um número informado
  - atualizar status agora
- Resultado esperado do teste:
  - sucesso/erro bem explicado
  - payload resumido da Z-API
  - registro salvo no histórico
- Se o teste falhar, mostrar exatamente em qual etapa falhou:
  - credencial inválida
  - instância desconectada
  - QR não lido
  - webhook ausente
  - erro de envio da Z-API

8. Melhorar o backend para refletir estado real da integração
- Ajustar as edge functions existentes para suportar melhor o fluxo operacional:
  - `whatsapp-connection-status`
  - `whatsapp-direct-connect`
  - `whatsapp-instance-diagnostics`
  - `whatsapp-send`
  - `whatsapp-webhook`
- Regras principais:
  - não considerar “número salvo” como sinônimo de “instância conectada”
  - derivar conexão real de `/status`
  - derivar dados do aparelho de `/device`
  - persistir informações de sincronização e diagnóstico de forma consistente
  - diferenciar erro de configuração, erro de conexão e ausência de webhook

9. Melhorar a rastreabilidade dos eventos recebidos
- Hoje há histórico parcial em `customer_messages` e `whatsapp_messages_log`, mas falta clareza operacional.
- A primeira entrega deve organizar a visualização com as tabelas atuais.
- Se necessário durante a implementação, prever segunda etapa com log bruto de webhooks recebidos para auditoria mais completa.
- A tela deve exibir algo como:
  - último evento recebido
  - tipo do evento
  - data/hora
  - mensagem resumida
  - restaurante relacionado

10. Corrigir a navegação e a nomenclatura
- O item “WhatsApp” no admin deve levar à área realmente útil de operação.
- A interface deve explicar claramente:
  - “Conectar número”
  - “Conversas”
  - “Histórico de envios”
  - “Webhook”
  - “Diagnóstico”
- Isso reduz a confusão atual entre:
  - WhatsApp no admin
  - CRM Conversas
  - dados configurados no Super Admin
  - estado real da instância

11. Resultado esperado após a implementação
- O restaurante conseguirá:
  - entender o setup passo a passo
  - saber se a instância está mesmo conectada
  - ver qual número está realmente conectado
  - gerar QR quando aplicável
  - testar envio dentro da plataforma
  - acompanhar histórico de mensagens
  - ver mensagens automáticas e campanhas
  - identificar se o webhook está ou não funcionando
- O Super Admin continua com a visão técnica global, mas o admin do restaurante passa a ter uma experiência funcional e compreensível.

Arquivos principais a ajustar
- `src/pages/admin/WhatsAppApi.tsx`
- `src/components/admin/ConversationsTab.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/hooks/useCRM.ts` ou um novo hook específico para chat/operação WhatsApp
- `src/pages/admin/CRM.tsx` (para remover duplicidade/confusão de acesso)
- `supabase/functions/whatsapp-connection-status/index.ts`
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-instance-diagnostics/index.ts`
- `supabase/functions/whatsapp-send/index.ts`
- `supabase/functions/whatsapp-webhook/index.ts`

Detalhes técnicos
- A documentação da Z-API confirma que:
  - `/status` informa `connected` e `smartphoneConnected`
  - `/device` retorna dados do celular/sessão
- O sistema já possui base para chat e logs:
  - `customer_messages`
  - `whatsapp_messages_log`
  - `whatsapp_integrations`
- A implementação deve priorizar reaproveitar o que já existe, reorganizando a experiência antes de criar infraestrutura nova.
- Se for necessário para auditoria completa de webhook, a próxima evolução pode incluir tabela dedicada de eventos brutos, com RLS restrita a admin do restaurante e super admin.

Entrega em fases
1. Reestruturar `/admin/whatsapp-api` como hub operacional.
2. Integrar conversas e histórico na própria área de WhatsApp.
3. Adicionar checklist de setup + webhook + testes.
4. Ajustar edge functions para refletir estado real da instância.
5. Refinar mensagens de erro e indicadores de funcionamento.

