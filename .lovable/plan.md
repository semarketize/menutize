
Objetivo: corrigir a inconsistência em `/admin/whatsapp-api` para que nenhum número apareça como “conectado” antes da conexão real pelo QR Code.

1. Corrigir a origem do número falso
- Ajustar `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` para parar de salvar `connected_phone` e `display_phone_number` com base no telefone digitado/configurado antes da sessão estar conectada.
- Ao salvar credenciais da instância, manter esses campos como `null` até a confirmação real do provedor.
- Isso evita que o registro da integração “pareça conectado” só porque já existe um número cadastrado.

2. Corrigir o contrato do backend para estados não conectados
- Revisar `supabase/functions/whatsapp-direct-connect/index.ts` e `supabase/functions/whatsapp-connection-status/index.ts`.
- Quando `connected = false`, o retorno não deve promover `integration.connected_phone` / `integration.display_phone_number` como se fossem número validado da sessão.
- Regras:
  - `connected_phone` e `display_phone_number` só devem ser preenchidos a partir de `device.phone`, `device.phoneNumber` ou `device.number` quando a instância estiver realmente conectada.
  - Em estados `pending_qr`, `awaiting_sync`, `disconnected` e `error`, esses campos devem voltar `null` no payload de status.
- Também atualizar o `updated_fields` gravado na integração para limpar números antigos quando a sessão ainda não estiver conectada.

3. Corrigir a lógica da página admin
- Ajustar `src/pages/admin/WhatsAppApi.tsx` para exibir “Número conectado” somente quando houver conexão real.
- Em vez de confiar em qualquer fallback salvo no registro, usar uma regra explícita:
  - se `isConnected`, mostrar número retornado pelo provedor
  - se não estiver conectado, mostrar “Ainda não validado”
- O card e a caixa de sucesso devem depender do estado de conexão, não apenas da existência de `display_phone_number`/`connected_phone`.

4. Alinhar o hook com esse comportamento
- Atualizar `src/hooks/useWhatsAppIntegration.ts` para expor um campo derivado mais seguro, algo como:
  - `validatedConnectedPhone`
- Esse valor deve ser calculado somente quando `normalizedConnected` for verdadeiro.
- A página admin e a visão de super admin passam a usar esse valor derivado, evitando repetir fallback inseguro no componente.

5. Limpar inconsistências já gravadas
- Incluir um ajuste para que, quando o status vier como não conectado, a integração tenha `connected_phone` e `display_phone_number` limpos automaticamente.
- Assim restaurantes que já ficaram com número “fantasma” param de exibir esse dado sem depender de edição manual.

6. Ajustar a visão de Super Admin
- Em `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`, o rótulo “Número conectado” também deve obedecer ao mesmo critério.
- Se a instância não estiver conectada, mostrar “—” ou “Ainda não validado”, mesmo que exista número configurado no cadastro técnico.

7. Resultado esperado
- Antes de ler o QR: a tela mostra “Conectar”/“Aguardando QR”, sem número conectado.
- Depois da leitura e conexão real: o número aparece normalmente.
- Ao desconectar: o número some novamente da área de “Número conectado”.
- Não haverá mais a falsa impressão de que já existe um WhatsApp ativo antes da validação pelo QR.

Detalhes técnicos
- Arquivos principais:
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/hooks/useWhatsAppIntegration.ts`
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
  - `supabase/functions/whatsapp-direct-connect/index.ts`
  - `supabase/functions/whatsapp-connection-status/index.ts`
- Regra central:
  - número exibido = número confirmado pelo provedor
  - número configurado manualmente ≠ número conectado
