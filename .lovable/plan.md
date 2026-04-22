
Objetivo: criar no Super Admin uma área realmente organizada para operação técnica da integração, separando a configuração da API do restante e centralizando credenciais, status, webhook e histórico técnico.

1. Reorganizar a área de WhatsApp do Super Admin
- Transformar a tela atual `/superadmin/whatsapp-strategy` em um painel operacional com seções claras.
- Como você deixou “tanto faz”, a implementação mais consistente será manter a rota atual e dividir o conteúdo em abas:
  - Visão geral
  - Credenciais da API
  - Webhook
  - Eventos recebidos
  - Restaurantes configurados
- A parte estratégica/comparativa que hoje está misturada com operação ficará isolada em “Visão geral” ou em bloco secundário, para não competir com o uso técnico diário.

2. Criar uma aba “Credenciais da API”
- Reunir em um card técnico os dados da integração por restaurante:
  - Provider
  - Instance ID
  - Client-Token
  - Token da instância
  - webhook_url
  - phone_number_id
  - waba_id
  - access_token
  - status / connection_status
  - connected_phone / display_phone_number
  - last_status_at / last_synced_at / connected_at
- Exibir de forma legível e segura:
  - valores mascarados por padrão para segredos
  - botão de mostrar/ocultar
  - botão de copiar campo
- Manter edição apenas para o que realmente precisa ser editável no fluxo Z-API.

3. Criar uma aba “Restaurantes configurados”
- Montar uma tabela de visão operacional com todos os restaurantes que já possuem integração preparada.
- Colunas recomendadas:
  - restaurante
  - provider
  - preparado/não preparado
  - conexão ativa/inativa
  - número conectado
  - último status
  - último sync
  - último erro
- Permitir selecionar rapidamente um restaurante da tabela para abrir os detalhes técnicos dele no painel.

4. Criar uma aba “Webhook”
- Mostrar de forma clara a configuração do webhook usada pela integração:
  - URL do webhook recebida pelo sistema
  - provider atual
  - restaurante selecionado
  - instruções objetivas do que deve ser configurado no provedor
- Incluir indicadores de consistência:
  - webhook salvo ou vazio
  - integração preparada ou incompleta
  - ambiente pronto para receber eventos
- Se houver campo útil no banco para URL/configuração do webhook, exibir o valor real salvo; se estiver vazio, mostrar isso explicitamente.

5. Criar uma aba “Eventos recebidos”
- Adicionar uma visualização dos últimos eventos técnicos ligados ao WhatsApp.
- Priorizar fontes já existentes no projeto:
  - `whatsapp_messages_log` para entregas/falhas/status de mensagens
  - `customer_messages` para mensagens inbound/outbound
- Exibir últimos registros com filtros básicos:
  - restaurante
  - tipo (entrada/saída)
  - status
  - período recente
- Campos úteis:
  - data/hora
  - telefone
  - direction
  - status/provider_status
  - error_code / error_message
  - provider_message_id
  - trecho do payload/raw_response
- Isso resolve sua necessidade de “ver os últimos webhooks que foram recebidos” usando o rastro técnico atualmente persistido pelo sistema.

6. Melhorar o diagnóstico técnico já existente
- Aproveitar o botão “Validar instância” e o bloco de diagnóstico atual.
- Organizar melhor o retorno de:
  - `/instance/status`
  - `/instance/device`
- Mostrar isso em formato estruturado:
  - conexão da instância
  - celular conectado
  - sessão ativa
  - nome do aparelho / dados do device quando existirem
- Manter o JSON bruto só como detalhe avançado, não como informação principal.

7. Ajustar a experiência visual do Super Admin
- Aplicar padrão consistente de cards + tabela + abas usando os componentes já existentes (`Tabs`, `Table`, `Card`, `Alert`, `Badge`).
- Dar hierarquia visual clara:
  - topo: seleção do restaurante + status geral
  - meio: abas operacionais
  - abaixo: ações técnicas (salvar, gerar QR, validar instância, atualizar status, desconectar)
- Reduzir a sensação de tela “misturada” que hoje junta operação, QR e conteúdo estratégico.

8. Backend e consultas necessárias
- Revisar o que já existe para abastecer essa nova organização sem expor nada no painel admin do cliente.
- Reaproveitar:
  - tabela `whatsapp_integrations`
  - edge functions de status, QR, diagnóstico e envio
  - logs já persistidos em `whatsapp_messages_log` e `customer_messages`
- Se durante a implementação ficar claro que “webhooks recebidos” precisam de rastreamento bruto dedicado, prever uma segunda etapa com tabela própria de log de webhook. Nesta primeira entrega, a base será o que já está sendo salvo pelo sistema.

9. Resultado esperado
- No Super Admin você terá uma área técnica limpa e separada para:
  - ver todas as credenciais da integração
  - ver restaurantes já configurados
  - ver status e dados do aparelho
  - conferir webhook/configuração
  - acompanhar os últimos eventos técnicos recebidos
- O painel do cliente continua simplificado e sem exposição de segredos.
- A operação fica mais segura, mais auditável e muito mais fácil de usar no dia a dia.

Arquivos principais a ajustar
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- `src/components/SuperAdminSidebar.tsx` (apenas se for necessário renomear melhor o item do menu)
- `src/hooks/useSuperAdmin.ts` ou novo hook específico para consultas operacionais do WhatsApp
- possivelmente novas consultas de apoio no frontend para listar logs recentes

Detalhes técnicos
- Não editar os arquivos gerados da integração.
- Manter a separação já existente:
  - Super Admin vê credenciais e operação técnica
  - Admin do restaurante vê apenas fluxo operacional simplificado
- Os dados virão principalmente de:
  - `whatsapp_integrations`
  - `whatsapp_messages_log`
  - `customer_messages`
- Se o volume de eventos exigir, a próxima evolução pode incluir paginação e filtros mais avançados.
