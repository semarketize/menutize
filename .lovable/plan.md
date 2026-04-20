
Objetivo: corrigir a quebra de build da tela `/admin/whatsapp-api` e alinhar o fluxo de Embedded Signup com a implementação oficial da Meta para eliminar o erro persistente do JSSDK.

1. Limpar a página `src/pages/admin/WhatsAppApi.tsx`
- Remover qualquer trecho legado de conexão manual que ainda referencie `directConnect`, `handleConnect`, `code`, `setCode`, `wabaId`, `setWabaId`, `phoneId`, `setPhoneId`, `Plug` e `ExternalLink`.
- Manter apenas o fluxo atual com `<WhatsAppEmbeddedSignup isConnecting={exchangeCode.isPending} onConnected={(vars) => exchangeCode.mutate(vars)} />`.
- Ajustar imports para conter somente os ícones e componentes realmente usados.
- Se ainda existir UI antiga parcialmente mesclada, consolidar a página para o estado já compatível com o componente novo.

2. Padronizar `src/components/admin/WhatsAppEmbeddedSignup.tsx` com o exemplo oficial da Meta
- Inicializar o SDK com o formato oficial:
  - `appId`
  - `autoLogAppEvents: true`
  - `xfbml: true`
  - `version`
- Simplificar a chamada `FB.login` para o payload documentado:
  - `config_id`
  - `response_type: "code"`
  - `override_default_response_type: true`
  - `extras: { setup: {} }`
- Remover parâmetros extras não documentados (`featureType`, `sessionInfoVersion`) para evitar incompatibilidade.
- Trocar a validação de origem do `postMessage` para `event.origin.endsWith("facebook.com")`, como na documentação.
- Melhorar o tratamento de erro quando o popup não retorna `code`, quando faltam `waba_id`/`phone_number_id`, ou quando o usuário cancela.

3. Tornar o erro diagnosticável no frontend
- Exibir feedback claro quando o SDK estiver carregado mas a Meta recusar a abertura do fluxo.
- Adicionar logs diagnósticos temporários do tipo:
  - origem atual da página
  - `app_id`
  - `config_id`
  - retorno bruto do `FB.login` sem expor tokens
- Mostrar um aviso na tela quando o problema for claramente de configuração externa, em vez de parecer erro interno do app.

4. Ajustar a checagem da configuração externa exigida pela Meta
- Validar o app em `Facebook Login for Business > Settings > Client OAuth settings` com todos estes toggles em `Yes`:
  - Client OAuth login
  - Web OAuth login
  - Enforce HTTPS
  - Embedded Browser OAuth Login
  - Use Strict Mode for Redirect URIs
  - Login with the JavaScript SDK
- Corrigir `Allowed domains for the JavaScript SDK` para usar origem/domínio, não rota com `/admin/whatsapp-api`.
  Exemplo:
  - `https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app`
  - `https://tasty-tables-now.lovable.app`
- Manter `Valid OAuth Redirect URIs` com as URLs exatas usadas no fluxo, incluindo preview e produção.
- Confirmar que o `config_id` foi criado em `Facebook Login for Business > Configurations` com a variação `WhatsApp Embedded Signup` e não em outro tipo de configuração.
- Se necessário, recriar a configuração a partir do template oficial “WhatsApp Embedded Signup Configuration With 60 Expiration Token”.

5. Reduzir ambiguidade entre código e backend
- Revisar `src/hooks/useWhatsAppIntegration.ts` e decidir um único caminho:
  - ou manter `directConnect` apenas como utilitário não usado,
  - ou removê-lo do retorno do hook para evitar confusão futura.
- Não são necessárias mudanças de schema nem de RLS para este ajuste.
- `supabase/functions/whatsapp-config/index.ts` e `supabase/config.toml` já estão coerentes com uma função pública; apenas confirmar que continuam inalterados.

6. Validação final
- Recompilar para confirmar que os erros TypeScript da página desapareceram.
- Testar o botão em:
  - preview
  - URL publicada
- Confirmar o fluxo completo:
  1. abrir popup da Meta
  2. concluir seleção da conta/número
  3. receber `code`, `waba_id` e `phone_number_id`
  4. executar `whatsapp-exchange-code`
  5. exibir badge “Conectado”

Detalhes técnicos
- Arquivos principais:
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/components/admin/WhatsAppEmbeddedSignup.tsx`
  - `src/hooks/useWhatsAppIntegration.ts`
- Sem mudanças em banco de dados.
- Sem mudanças no cliente gerado de backend.
- O foco é:
  - limpeza de código legado que está quebrando o build
  - aderência estrita ao fluxo oficial da Meta
  - diagnóstico claro do erro externo do JSSDK
