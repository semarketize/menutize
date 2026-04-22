
Objetivo: reescrever o fluxo de geração e exibição do QR do WhatsApp para que exista um contrato único e confiável entre backend e frontend, eliminando de vez o retorno malformado e qualquer dependência de “normalização gambiarra” no componente.

1. Corrigir a causa raiz no backend
- Reescrever `supabase/functions/whatsapp-direct-connect/index.ts` e `supabase/functions/whatsapp-connection-status/index.ts` para padronizar o QR antes de responder.
- Criar uma rotina única de parsing do retorno da Z-API que aceite:
  - base64 puro
  - data URI completa
  - JSON com `value`
  - JSON aninhado/stringificado
- O backend deve sempre devolver estes campos em formato canônico:
  - `qr_code_base64_raw`: somente base64 limpo
  - `qr_code_data_url`: `data:image/png;base64,...`
  - `connection_status`
  - `connected`
  - `smartphone_connected`
  - `last_error`
- Parar de salvar no banco payloads híbridos como:
  - `data:image/png;base64,{"value":"data:image/png;base64,..."}`
- Salvar apenas o valor canônico já saneado.

2. Unificar a lógica de QR em uma função compartilhada
- Extrair a lógica de limpeza/normalização para helper reutilizável entre as duas edge functions.
- Regras da função:
  - remover aspas externas
  - detectar JSON stringificado
  - extrair `value`, `data` ou `qr_code_base64`
  - remover prefixo `data:image...` quando necessário
  - validar se sobrou base64 real
  - remontar uma única data URL válida
- Quando a Z-API não devolver imagem válida, retornar erro explícito de geração em vez de “sucesso sem QR”.

3. Tornar o contrato do frontend simples e resiliente
- Atualizar `src/hooks/useWhatsAppIntegration.ts` para consumir primeiro `qr_code_data_url` e só usar fallback do registro salvo se existir.
- Expor estados claros:
  - `canGenerateQr`
  - `hasQrCode`
  - `qrCodeSrc`
  - `isWaitingQr`
  - `isConnected`
  - `connectionError`
- Invalidar/refetch do status logo após gerar QR e continuar polling enquanto o estado for `pending_qr` ou `awaiting_sync`.

4. Simplificar a página `/admin/whatsapp-api`
- Reescrever `src/pages/admin/WhatsAppApi.tsx` para depender do novo contrato do hook, não de parsing manual complexo na tela.
- Fluxo visual:
  - Conectar: botão “Gerar QR”
  - Aguardando QR: imagem do QR + instruções + atualizar status
  - Conectado: sucesso + número conectado + botão desconectar
  - Erro: mensagem clara + ação para gerar novo QR
- A imagem deve usar somente `qrCodeSrc` validado pelo hook.
- Remover a lógica atual que tenta corrigir payloads quebrados no JSX.

5. Garantir sincronização com o banco
- Ao gerar QR:
  - atualizar `qr_code_base64` com valor limpo
  - limpar `last_error`
  - atualizar `qr_expires_at`
  - manter `connection_status = pending_qr` ou `awaiting_sync`
- Ao conectar:
  - limpar QR salvo
  - preencher `connected_phone` apenas com dados do provedor
  - marcar `connection_status = connected`

6. Melhorar observabilidade para depuração definitiva
- Padronizar respostas de erro nas edge functions com códigos claros:
  - `not_configured`
  - `status_error`
  - `qr_invalid_payload`
  - `qr_generation_failed`
  - `forbidden`
- Adicionar logs úteis nas edge functions para registrar:
  - formato recebido da Z-API
  - se o parser conseguiu extrair base64
  - tamanho do base64 final
  - motivo exato da falha

7. Ajustar a visão do Super Admin para o mesmo contrato
- Atualizar `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` para usar o mesmo `qr_code_data_url` canônico.
- Assim o técnico e o dono do restaurante enxergam exatamente o mesmo QR e o mesmo estado.

8. Verificação final
- Validar no preview:
  - clicar em “Gerar QR”
  - confirmar que a resposta do backend já traz `qr_code_data_url` válida
  - confirmar que a tela entra em `Aguardando QR`
  - confirmar que a imagem renderiza sem parsing adicional
- Validar também:
  - refetch automático do status
  - troca para `Conectado` após leitura
  - botão de desconectar
  - estado de erro quando a Z-API devolver payload inválido

Arquivos principais
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/admin/WhatsAppApi.tsx`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`

Problema identificado
- O backend está devolvendo `qr_code_base64` malformado, misturando prefixo `data:image/png;base64,` com JSON aninhado.
- O frontend tenta “consertar” isso tarde demais.
- A correção definitiva é padronizar o QR na origem e fazer a UI consumir apenas dados válidos.

Resultado esperado
- Ao clicar em “Gerar QR”, o QR aparece imediatamente e consistentemente.
- O restaurante vê apenas estados claros de onboarding.
- O sistema deixa de depender de normalização frágil no componente.
