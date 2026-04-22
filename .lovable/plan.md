
Objetivo: repaginar o módulo de WhatsApp para um modelo SaaS de revenda, onde cada restaurante usa sua própria instância Z-API com UX simples no painel admin, enquanto o Super Admin acompanha tecnicamente todas as conexões sem misturar dados cadastrais com dados reais da sessão.

1. Corrigir a arquitetura conceitual do produto
- Separar explicitamente dois papéis:
  - Admin do restaurante: usa o WhatsApp como ferramenta operacional dele
  - Super Admin: gerencia a frota de instâncias e monitora saúde técnica
- Remover da experiência do restaurante qualquer dependência visual do “telefone cadastrado do restaurante” como se fosse o número conectado do WhatsApp.
- Tratar a conexão do WhatsApp como uma sessão da instância, não como um atributo do cadastro do restaurante.

2. Definir uma única fonte de verdade para conexão e webhook
- Padronizar o backend para usar um único critério de conexão real:
  - `/status` da Z-API
  - `/device` da Z-API
  - eventos recebidos via webhook
- Corrigir a divergência do webhook:
  - o webhook exibido no sistema deve vir sempre da mesma fonte canônica
  - parar de comparar “URL salva na integração” com “URL calculada separadamente” de forma que gere falso pendente
- Tratar webhook como configuração da plataforma/frota, não como algo manual do dono do restaurante toda hora.

3. Redesenhar totalmente `/admin/whatsapp-api` para o dono do restaurante
- Transformar a tela em um “WhatsApp do restaurante”, não em painel técnico.
- Nova hierarquia de UX:
  - Cabeçalho com status visual claro
  - Estado principal: Conectar / Conectado / Aguardando QR / Desconectado
  - Área central com QR quando necessário
  - Após conexão, foco em Conversas, Envios e Automações
- Esconder detalhes técnicos avançados atrás de uma seção secundária tipo “Diagnóstico”, sem poluir a operação diária.

4. Novo fluxo visual do restaurante
- Estados principais da tela:
  - Sem instância preparada
  - Instância pronta para conectar
  - QR disponível para leitura
  - Conectando
  - Conectado com sucesso
  - Instância com erro
- Em “conectado”, mostrar:
  - número realmente retornado pela sessão
  - horário da conexão
  - confirmação visual forte de sucesso
  - botão de desconectar
- Em “não conectado”, mostrar apenas o necessário:
  - QR
  - instrução curta
  - botão atualizar status
- Remover da área principal qualquer bloco que gere confusão entre número do cadastro e número da sessão.

5. Organizar a experiência como um WhatsApp interno de verdade
- Manter as abas operacionais, mas reorganizadas por prioridade do usuário:
  - Conversas
  - Enviar mensagem
  - Automações
  - Conexão
  - Diagnóstico
- A aba Conversas passa a ser o centro do módulo.
- A aba Conexão deve virar onboarding simples, não checklist técnico excessivo.
- A aba Diagnóstico fica apenas como apoio, com linguagem mais clara.

6. Corrigir a modelagem visual dos números
- Exibir no admin apenas estes conceitos:
  - Número conectado agora
  - Status da sessão
  - Última atualização
- Se necessário, o “telefone do restaurante” fica somente em Configurações do restaurante, nunca como protagonista no WhatsApp.
- No Super Admin, pode continuar existindo visão comparativa entre:
  - telefone cadastrado
  - número conectado pela instância
  - mas isso não deve aparecer misturado no painel operacional do dono.

7. Ajustar o fluxo de provisioning entre Super Admin e restaurante
- Super Admin:
  - vê todas as instâncias/restaurantes
  - vê quem está conectado ou não
  - vê eventos, falhas e credenciais
  - pode preparar ou revisar a integração de cada restaurante
- Restaurante:
  - só vê sua própria experiência de uso
  - conecta via QR
  - conversa com clientes
  - acompanha envios
  - usa automações
- Se a estratégia for instância pré-criada pelo Super Admin:
  - o admin do restaurante não precisa ver tokens
  - só recebe QR e feedback de conexão
- Se a estratégia for self-service completo:
  - deixar credenciais em um bloco avançado separado, nunca no fluxo principal

8. Revisar o comportamento de webhook por instância
- O endpoint de webhook é único da plataforma, mas os eventos precisam ser resolvidos por `provider_instance_id`.
- Ajustar a UI para refletir isso corretamente:
  - não dizer que “o webhook do restaurante está pendente” se a URL global já é a correta
  - o que importa é:
    - URL canônica configurada na Z-API
    - eventos dessa instância chegando
- No admin do restaurante, trocar “Webhook pendente” por mensagens orientadas ao resultado:
  - “Aguardando primeiro evento”
  - “Mensagens recebidas ativas”
  - “Status de entrega ativo”

9. Melhorar o agrupamento de histórico por número/instância
- Organizar conversas e logs sempre pelo contexto do restaurante atual.
- Garantir que tudo exibido na tela do restaurante venha apenas da instância vinculada a ele.
- No Super Admin, permitir visão consolidada por restaurante/instância para auditoria global.
- Evitar qualquer leitura de campos salvos manualmente que simulem conexão real sem confirmação da Z-API.

10. Ajustar backend para remover ambiguidade de dados
- Revisar:
  - `whatsapp-config`
  - `whatsapp-connection-status`
  - `whatsapp-direct-connect`
  - `whatsapp-instance-diagnostics`
  - `whatsapp-webhook`
- Principais correções:
  - webhook canônico único
  - conexão baseada em `/status` e `/device`
  - `connected_phone` atualizado apenas a partir do provedor
  - não usar número administrativo salvo como prova de conexão
  - status operacional baseado em evento real + sessão real
- Se necessário, incluir campos de apoio para separar:
  - dados provisionados
  - dados efetivamente validados pela sessão

11. Repaginar o Super Admin com visão de operação em escala
- Reforçar o Super Admin como painel da frota:
  - restaurantes conectados
  - restaurantes aguardando QR
  - falhas de sessão
  - último evento por instância
  - webhook funcionando por instância
- Deixar credenciais e detalhes técnicos apenas nessa camada.
- Melhorar UX/UI do Super Admin para leitura rápida:
  - cards de saúde
  - tabela por restaurante
  - filtros por status
  - ações rápidas de validar, gerar QR, desconectar, copiar webhook

12. Ajustar os hooks para refletirem o novo contrato de UX
- Evoluir `useWhatsAppIntegration` para expor estados de produto mais claros:
  - `isReadyForQr`
  - `isWaitingQrRead`
  - `isConnected`
  - `hasLiveInbound`
  - `hasDeliveryTracking`
  - `connectedDisplayPhone`
  - `lastConnectionAt`
- Parar de usar `crm.restaurant.phone` como referência operacional do WhatsApp.
- Separar dados de:
  - cadastro do restaurante
  - integração provisionada
  - sessão conectada

13. Resultado esperado após a implementação
- Para o dono do restaurante:
  - entra no WhatsApp
  - escaneia o QR
  - vê confirmação clara de conexão
  - começa a mandar mensagens
  - acompanha conversas e histórico
  - usa automações sem confusão
- Para o Super Admin:
  - acompanha todas as instâncias
  - monitora saúde da frota
  - audita eventos e credenciais
- Para o produto:
  - experiência SaaS pronta para revenda
  - sem mistura entre telefone cadastrado e sessão conectada
  - sem falso “webhook pendente”
  - com UX profissional, limpa e orientada a operação real

Arquivos principais a ajustar
- `src/pages/admin/WhatsAppApi.tsx`
- `src/components/admin/ConversationsTab.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- `src/hooks/useSuperAdmin.ts`
- `supabase/functions/whatsapp-config/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-instance-diagnostics/index.ts`
- `supabase/functions/whatsapp-webhook/index.ts`

Detalhes técnicos
- Hoje há dois problemas centrais no código:
  1. o painel admin ainda usa o telefone do restaurante (`crm.restaurant.phone`) como referência visual relevante no WhatsApp
  2. o webhook mostrado e o webhook salvo não funcionam como uma fonte única de verdade, o que gera status confuso
- A correção deve tratar o webhook como infraestrutura compartilhada da plataforma e a sessão do WhatsApp como entidade operacional por instância.
- A UI do restaurante deve ser orientada a uso; a UI do Super Admin deve ser orientada a monitoramento técnico.

Fases de entrega
1. Corrigir contrato de dados e estados de conexão.
2. Repaginar o painel admin para fluxo simples de conexão e uso.
3. Reorganizar conversas, envios e automações como WhatsApp operacional.
4. Refinar o Super Admin como gestão da frota de instâncias.
5. Ajustar mensagens, feedbacks visuais e diagnóstico final.
