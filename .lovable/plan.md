
Objetivo: encerrar a investigação do Embedded Signup e corrigir a causa real do erro “A opção JSSDK não está ativada”, priorizando o que está quebrando hoje antes de considerar trocar para Z-API.

Diagnóstico confirmado
- O app que o frontend está usando em runtime não é o mesmo app que você configurou no painel da Meta.
- Pelas evidências atuais:
  - No painel da Meta anexado por você, a configuração está no app ID `836703908824082`.
  - No runtime do projeto, a chamada `whatsapp-config` está retornando `app_id = 4382828092045838` e `config_id = 2484293558722988`.
  - O popup de erro do Facebook também mostra `app_id=4382828092045838`.
- Isso explica o erro: o JSSDK pode estar ativado no app `8367...`, mas quem está tentando abrir o login é o app `4382...`.

O que será feito
1. Alinhar a configuração do backend com o app correto da Meta
- Atualizar os secrets usados pela função `whatsapp-config` para que `META_APP_ID` e `META_WHATSAPP_CONFIG_ID` pertençam ao mesmo app da Meta.
- Corrigir o valor do `META_APP_ID` para o app onde:
  - o `config_id` foi criado;
  - o “Login com o SDK do JavaScript” está ativado;
  - os domínios permitidos foram cadastrados.
- Validar também se o `META_APP_SECRET` pertence a esse mesmo app, para não quebrar a troca do `code` depois.

2. Endurecer a checagem no código para impedir esse tipo de divergência silenciosa
- Ajustar o fluxo para exibir, na própria tela `/admin/whatsapp-api`, um bloco de diagnóstico com:
  - `origin` atual
  - `app_id` em uso
  - `config_id` em uso
  - ambiente atual (preview/publicado)
- Deixar explícito quando há inconsistência entre configuração carregada e configuração esperada, para evitar nova depuração “no escuro”.

3. Melhorar a UX de erro do Embedded Signup
- Refinar `src/components/admin/WhatsAppEmbeddedSignup.tsx` para distinguir claramente:
  - erro de app/configuração Meta;
  - cancelamento do usuário;
  - falta de `waba_id`/`phone_number_id`;
  - erro posterior na troca do `code`.
- Manter logs diagnósticos sem expor token.

4. Validar preview e publicado separadamente
- Testar a conexão com o app corrigido nos dois ambientes:
  - Preview URL
  - Published URL
- Se o publicado funcionar e o preview continuar falhando, tratar o preview como discrepância de ambiente de desenvolvimento e não mexer novamente no fluxo OAuth.

5. Fechar a validação end-to-end
- Confirmar a sequência completa:
  1. abrir popup da Meta sem erro de JSSDK;
  2. escolher conta/Business/telefone;
  3. receber `code`, `waba_id` e `phone_number_id`;
  4. executar `whatsapp-exchange-code`;
  5. salvar a integração;
  6. exibir status “Conectado”.

Arquivos e áreas afetadas
- `supabase/functions/whatsapp-config/index.ts` — manter a função, mas validar os secrets corretos por trás dela
- `supabase/functions/whatsapp-exchange-code/index.ts` — conferir coerência entre `APP_ID`, `APP_SECRET` e o app real da Meta
- `src/components/admin/WhatsAppEmbeddedSignup.tsx` — melhorar diagnóstico e mensagens
- `src/pages/admin/WhatsAppApi.tsx` — adicionar painel de diagnóstico visível para suporte

Sem mudanças necessárias
- Sem alteração de banco de dados
- Sem mudança de schema ou RLS
- Sem trocar a arquitetura para Z-API neste momento, porque já existe uma causa concreta identificada para o erro atual

Resultado esperado
- O botão “Conectar com Facebook” passará a abrir o Embedded Signup com o app Meta correto.
- O restaurante conseguirá selecionar o número do WhatsApp Business e concluir a conexão direto pelo painel.
- Caso reste algum problema, ele ficará diagnosticável na interface com os IDs reais em uso, sem depender só de prints externos.
