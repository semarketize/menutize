
Objetivo: reorganizar a integração do WhatsApp para ficar segura e operacional, separando claramente o que é configuração interna do que é uso do dono do restaurante.

1. Corrigir a separação de responsabilidades entre admin e superadmin
- Remover do painel `/admin/whatsapp-api` todos os campos técnicos hoje expostos:
  - Instance ID
  - Client-Token
  - Token da instância
  - dados técnicos de conexão
  - textos de “configuração avançada” que só fazem sentido internamente
- Manter esses dados apenas em uma área superadministrativa.
- Garantir que o dono do restaurante veja somente:
  - status da conexão
  - botão de iniciar conexão
  - QR Code quando houver
  - instruções simples de escaneamento
  - aviso de conectado / não conectado
  - bloqueio/liberação de automações e envio conforme status

2. Reestruturar o fluxo funcional correto
- Ajustar o comportamento para este fluxo:
  1. Superadmin cadastra previamente a instância Z-API do restaurante no sistema.
  2. O sistema salva isso no backend.
  3. No painel do restaurante, o cliente não digita credenciais.
  4. O cliente apenas clica em “Conectar WhatsApp” ou “Gerar QR”.
  5. O sistema busca o QR usando as credenciais já salvas.
  6. O cliente escaneia com o próprio número do restaurante.
  7. O status atualiza ao vivo.
  8. Só após status “connected” o sistema libera conversa manual, campanhas e automações.
- Esse passa a ser o fluxo oficial da integração.

3. Criar a área interna de configuração no superadmin
- Criar ou adaptar uma tela no superadmin para gerenciamento técnico por restaurante.
- Essa tela deve permitir ao superadmin:
  - selecionar o restaurante
  - cadastrar/editar as credenciais Z-API daquele restaurante
  - ver status técnico da instância
  - regenerar QR internamente quando necessário
  - ver últimos erros de conexão
- A área “Estratégia WhatsApp” continua sendo interna, mas a configuração operacional deve ficar em uma seção clara de gestão da integração, não misturada com o painel do cliente.

4. Ajustar o backend para trabalhar com credenciais já salvas
- Refatorar `whatsapp-direct-connect` para aceitar o modo principal baseado em credenciais já persistidas no backend.
- O painel admin não deve mais ser obrigado a enviar `instance_id`, `client_token` e `token` no clique de gerar QR.
- O backend deve:
  - localizar a integração do restaurante
  - validar se as credenciais existem
  - chamar a Z-API com `Client-Token`
  - retornar QR/status para o painel admin sem expor segredos
- Se as credenciais ainda não estiverem cadastradas pelo superadmin, o painel admin deve mostrar um aviso simples:
  - “A integração ainda não foi preparada pela equipe”
  - sem detalhes técnicos

5. Melhorar a UX do painel admin
- Reescrever `src/pages/admin/WhatsAppApi.tsx` para virar uma tela simples e não técnica.
- Estrutura sugerida:
  - card de status da integração
  - botão “Gerar QR” / “Atualizar status”
  - área do QR
  - instruções em linguagem simples
  - mensagem clara quando a integração ainda não estiver preparada
  - seção de automação por status visível apenas quando fizer sentido
- Remover textos que sugerem que o cliente precisa entender instância, token, webhook ou arquitetura da API.

6. Bloqueios de segurança e operação
- Manter o bloqueio já existente para envio manual, campanhas e automações enquanto `connected = false`.
- Fortalecer esse bloqueio também na UX:
  - botões desabilitados
  - aviso simples explicando que o WhatsApp precisa estar conectado
- Garantir que o backend continue validando conexão antes de enviar, para não depender só da interface.

7. Revisar a permissão da rota admin de WhatsApp
- Verificar se `/admin/whatsapp-api` deve continuar acessível para admin comum.
- Se continuar, ela deve ser apenas uma tela de uso/conexão via QR, sem dados internos.
- Se você preferir uma separação ainda mais rígida, a página admin pode virar só uma tela resumida de status, deixando configuração e manutenção exclusivamente no superadmin.

8. Corrigir a inconsistência de comunicação da integração
- Hoje o hook e a UI ainda carregam conceitos antigos como:
  - `publicConfig`
  - `exchangeCode`
  - “templates sincronizados”
  - referências herdadas do fluxo antigo
- Limpar esses resíduos para o produto não parecer “meio pronto”.
- Deixar o texto do painel coerente com o modelo real da Z-API:
  - conexão por QR
  - credenciais preparadas internamente
  - cliente só escaneia
  - envio liberado apenas quando conectado

9. Tratar o caso “nada configurado ainda”
- Implementar estado inicial explícito quando nenhum dado Z-API tiver sido cadastrado.
- Em vez de mostrar campos técnicos vazios, o painel deve mostrar algo como:
  - “Integração ainda não configurada”
  - “Assim que a equipe preparar a conexão, você poderá gerar o QR aqui”
- Isso evita sensação de erro e evita exposição de arquitetura interna.

10. Validar a experiência ponta a ponta
- Conferir os cenários:
  - restaurante sem integração preparada
  - restaurante com credenciais cadastradas e aguardando QR
  - QR gerado
  - QR escaneado
  - status conectado
  - status com erro
  - desconexão
  - bloqueio de envio antes da conexão
  - liberação completa após conexão

Arquivos principais a ajustar
- `src/pages/admin/WhatsAppApi.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` ou nova tela superadmin específica para configuração operacional
- `src/App.tsx` para rotas superadmin, se for criada nova página
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- possivelmente `supabase/functions/whatsapp-disconnect/index.ts`
- possivelmente migration se faltar campo para diferenciar “integração preparada pelo superadmin” vs “não configurada”

Decisão funcional proposta
- Você não vai cadastrar uma vez “para todos”.
- O correto é cadastrar uma instância Z-API por restaurante no backend, porque cada restaurante usa o próprio número.
- Depois disso, o cliente daquele restaurante não precisa preencher Instance ID, Client-Token nem Token.
- O cliente só acessa a tela simplificada e escaneia o QR do próprio número quando necessário.

Resultado esperado após a implementação
- Superadmin configura a integração técnica.
- Dono do restaurante nunca vê segredos nem campos internos.
- Dono do restaurante só vê o fluxo operacional: gerar QR, escanear, aguardar conectar.
- O sistema só libera mensagens e automações quando a conexão estiver ativa.
- A experiência fica organizada, segura e compatível com o uso real da Z-API.
