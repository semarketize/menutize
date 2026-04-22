
Objetivo: fechar a causa real do erro do Embedded Signup e remover a ambiguidade entre configuração da Meta, runtime do app e URL de preview/publicação.

Resposta curta sobre o `META_WHATSAPP_CONFIG_ID`
- Sim: é exatamente nessa tela da sua imagem.
- Caminho: Meta Developers → seu app → Facebook Login for Business → Configurações → “Todas as configurações”.
- O valor correto é o campo “Identificação da configuração”.
- Pela imagem anexada, o `config_id` mostrado é `2484293558722988`.

Diagnóstico atual
- O erro “A opção JSSDK não está ativada” não é causado pela Graph API v25.0. Esse erro acontece antes das chamadas da Graph API, ainda na abertura do login do SDK do Facebook.
- O ponto mais provável continua sendo divergência entre:
  1. o app Meta onde o JSSDK foi ativado,
  2. o `config_id` criado nesse app,
  3. os secrets carregados pelo backend,
  4. e o domínio exato usado no preview/publicação.
- Seu print confirma que o `config_id` existe no app certo.
- O próximo risco forte é domínio/origem cadastrado de forma diferente do runtime real, ou app/configuração ainda misturados com o outro projeto da Vitrine Digital.

O que será feito
1. Confirmar a origem exata usada pelo runtime
- Validar na interface qual é o `origin` real do ambiente:
  - Preview: `https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app`
  - Publicado: `https://tasty-tables-now.lovable.app`
- Comparar caractere por caractere com o que está cadastrado na Meta.
- Corrigir qualquer diferença de hífen, barra final, subdomínio ou UUID.

2. Confirmar alinhamento total entre App ID e Config ID
- Verificar se o `META_APP_ID`, `META_APP_SECRET` e `META_WHATSAPP_CONFIG_ID` pertencem ao mesmo app Meta.
- Se houver resquício do app da Vitrine Digital, substituir tudo para apontar só para um app oficial desta integração.
- Garantir que o `config_id` `2484293558722988` esteja vinculado exatamente ao app cujo JSSDK está ativo.

3. Endurecer o diagnóstico no app
- Exibir na tela `/admin/whatsapp-api` um painel claro com:
  - origin atual,
  - App ID em runtime,
  - Config ID em runtime,
  - Graph version em runtime,
  - ambiente atual (preview/publicado).
- Adicionar mensagem explícita quando houver incompatibilidade entre app/configuração/domínio.
- Isso evita novas tentativas “no escuro”.

4. Revisar a configuração Meta com foco no que realmente afeta esse erro
- Confirmar no mesmo app:
  - Client OAuth Login = Sim
  - Web OAuth Login = Sim
  - Login with the JavaScript SDK = Sim
  - Use Strict Mode for Redirect URIs = Sim
- Confirmar os domínios permitidos do SDK com a origem exata.
- Confirmar os redirect URIs válidos com a rota correta usada no fluxo.
- Se houver dúvida sobre legado/conflito, recriar uma nova configuração limpa de WhatsApp Embedded Signup no mesmo app e usar o novo `config_id`.

5. Remover possibilidade de conflito com outro app/projeto
- Revisar se o app Meta atual está servindo múltiplos projetos.
- Se isso estiver confundindo domínios/configurações, separar a integração em um único app Meta para este produto.
- Manter apenas os domínios realmente necessários para este projeto, ou pelo menos validar que o app usado em runtime é o mesmo da tela configurada.

6. Validar o fluxo completo depois do alinhamento
- Testar em preview e em publicado.
- Confirmar a sequência:
  1. abre popup sem erro de JSSDK;
  2. usuário escolhe conta/empresa/número;
  3. frontend recebe `code`, `waba_id` e `phone_number_id`;
  4. backend troca o `code`;
  5. integração é salva;
  6. tela mostra “Conectado”.

Detalhes técnicos
- Arquivos principais:
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/components/admin/WhatsAppEmbeddedSignup.tsx`
  - `src/hooks/useWhatsAppIntegration.ts`
  - `supabase/functions/whatsapp-config/index.ts`
  - `supabase/functions/whatsapp-exchange-code/index.ts`
- Sem mudança de banco ou RLS.
- A Graph API pode permanecer em `v25.0`; isso não explica o erro atual de JSSDK.
- O principal é garantir consistência absoluta entre App ID, Config ID e domínio.

Resultado esperado
- O `META_WHATSAPP_CONFIG_ID` ficará confirmado no lugar certo da Meta.
- O app passará a usar um único app Meta coerente, sem conflito com outro projeto.
- O botão “Conectar com Facebook” abrirá o Embedded Signup corretamente para o dono do restaurante concluir a conexão do número.
