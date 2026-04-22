
Objetivo: adaptar o módulo de WhatsApp para funcionar com Z-API usando o próprio número de cada restaurante, mantendo a base preparada para no futuro coexistir com outro provedor sem reescrever tudo.

1. Modelo de integração preparado para múltiplos provedores
- Evoluir a estrutura atual de `whatsapp_integrations` para suportar `provider`.
- Definir `provider = 'zapi'` como caminho ativo agora, mas modelar os campos para futuro suporte a outro provedor.
- Adicionar colunas específicas da Z-API, separando:
  - identificação da instância
  - client token
  - token/secreto exigido pela API
  - status de conexão
  - telefone conectado
  - país/DDI/DDD/número
  - URL do QR Code / conexão pendente
  - timestamps de última sincronização / último erro
- Manter `whatsapp_messages_log` como trilha de auditoria, ajustando semântica para não depender de `meta_message_id`.

2. Novo fluxo de configuração no painel do restaurante
- Substituir o onboarding atual da Meta em `src/pages/admin/WhatsAppApi.tsx` por um fluxo Z-API simples e operacional.
- A tela do restaurante mostrará apenas:
  - passo a passo
  - status da conexão
  - botão para iniciar conexão
  - QR Code quando necessário
  - telefone conectado
  - webhook em “Configurações avançadas”
  - configurações de automação por status
- Não exibir IDs técnicos, tokens, nomes internos ou detalhes de implementação.
- Como você pediu “só QR Code”, o fluxo será desenhado para priorizar leitura do QR; se a Z-API realmente exigir algum dado adicional inevitável, isso ficará escondido no backend e só será exposto ao superadmin quando indispensável.

3. Backend Z-API para conexão e envio
- Criar/ajustar funções backend para:
  - iniciar conexão Z-API
  - consultar status da instância
  - obter/renovar QR Code
  - desconectar instância
  - enviar texto
  - enviar imagem
  - receber webhook de mensagens/eventos
- Em todas as requisições da Z-API, incluir `Client-Token` como você pediu.
- Validar autenticação do usuário no backend e garantir que cada restaurante só manipule sua própria integração.

4. Envio de texto para automações, campanhas e conversa manual
- Substituir os `window.open(wa.me/...)` hoje usados em:
  - `src/pages/admin/Orders.tsx`
  - `src/components/admin/AutomationsTab.tsx`
  - `src/components/admin/ConversationsTab.tsx`
- Em vez de abrir WhatsApp Web, passar a enviar pela Z-API via backend.
- Continuar registrando histórico em `customer_messages` e `whatsapp_messages_log`.
- Preservar placeholders já existentes (`{nome}`, `{numero_pedido}`, `{status_pedido}`, etc.).

5. Envio de imagem com duas formas de uso
- Implementar no painel duas opções para imagem:
  - URL pública da imagem + caption
  - upload de imagem + caption
- Reaproveitar o padrão do `ImageUpload` com bucket público existente (`restaurant-assets`), gerando URL pública quando houver upload.
- No backend, centralizar o envio de imagem pela Z-API usando:
  - URL pública quando a origem for upload
  - URL digitada manualmente quando o usuário preferir
- Permitir isso tanto em mensagens manuais quanto em campanhas/automações que venham a suportar mídia.

6. Cadastro do telefone no formato correto
- Ajustar a UX para capturar telefone com:
  - país (DDI)
  - DDD
  - número
- Persistir o telefone normalizado em formato internacional.
- Usar essa normalização em:
  - conexão da instância
  - campanhas
  - automações
  - mensagens manuais
  - logs

7. Automações de status do pedido pela Z-API
- Reaproveitar a configuração de `whatsapp_status_config` e a área de status no painel.
- Trocar o comportamento atual de “sincronizar templates” por lógica compatível com Z-API:
  - mensagens livres por status
  - envio automático real pelo backend
- Em `Orders.tsx`, quando o status mudar, o sistema deverá:
  - montar a mensagem final
  - enviar pela função Z-API
  - registrar sucesso/erro em log
  - opcionalmente refletir o resultado no histórico de conversas

8. Campanhas/CRM pela Z-API
- Manter a lógica de segmentação existente em `useCRM`.
- Alterar a execução das campanhas/automações para disparar via backend, sem abrir abas.
- Registrar por destinatário:
  - tentativa
  - sucesso
  - falha
  - mensagem enviada
- Isso permitirá escala real de campanha e rastreio por restaurante.

9. Conversas e webhook
- Adaptar o módulo de conversas para usar a Z-API como canal de saída real.
- Planejar o webhook para:
  - mensagens recebidas
  - status de envio/entrega/leitura, se a Z-API expuser isso
  - eventos de conexão/desconexão
- Persistir mensagens inbound em `customer_messages` para alimentar a aba de conversas já existente.

10. Área superadministrativa
- Criar uma visão interna para superadmin com:
  - provedor ativo por restaurante
  - status das instâncias
  - últimos erros
  - QR pendente / conectado
  - trilha técnica mínima
- Manter essa parte invisível para o dono do restaurante.
- A aba “Estratégia WhatsApp” pode ser atualizada depois para refletir que a operação ativa passou a usar Z-API, mas isso fica separado da experiência do cliente.

11. Ajustes de compatibilidade e migração
- Preservar o hook `useWhatsAppIntegration`, mas refatorá-lo para um formato neutro de provedor.
- Remover do admin dependências conceituais da Meta como:
  - Embedded Signup
  - templates oficiais
  - app/config ids
  - sincronização da Meta
- Manter a arquitetura preparada para uma futura opção de provedor, conforme você pediu.

12. Validação final
- Verificar o fluxo completo:
  - conectar por QR
  - salvar integração por restaurante
  - disparar mensagem manual
  - disparar mensagem de status
  - disparar automação/campanha
  - enviar imagem por URL
  - enviar imagem por upload
  - receber webhook e atualizar histórico

Se eu implementar esse plano, os principais arquivos envolvidos devem ser:
- `src/pages/admin/WhatsAppApi.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/admin/Orders.tsx`
- `src/components/admin/AutomationsTab.tsx`
- `src/components/admin/ConversationsTab.tsx`
- `src/components/ImageUpload.tsx` ou um componente derivado para mídia do WhatsApp
- novas funções backend em `supabase/functions/...`
- nova migration em `supabase/migrations/...`

Detalhes técnicos
- Banco:
  - migrar `whatsapp_integrations` para modelo provider-aware
  - possivelmente ajustar `whatsapp_messages_log` para IDs/status genéricos do provedor
  - manter RLS por `restaurant_id`
- Segurança:
  - credenciais Z-API por restaurante ficam no backend, nunca expostas na UI do restaurante
  - chamadas de envio e conexão feitas só via backend autenticado
- Upload de imagem:
  - usar o bucket público já existente
  - armazenar somente a URL pública final para envio
- Compatibilidade futura:
  - `provider` e abstração no hook evitam retrabalho se depois você quiser oferecer “Z-API” e “oficial” lado a lado
