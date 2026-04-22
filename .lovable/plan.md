
Objetivo: corrigir o falso erro da Z-API quando a instância já está conectada, para o painel não exibir falha vermelha indevida e refletir corretamente o estado real da conexão.

1. Normalizar a leitura do status da Z-API no backend
- Ajustar `supabase/functions/whatsapp-direct-connect/index.ts` e `supabase/functions/whatsapp-connection-status/index.ts`.
- Regra nova:
  - se `statusResponse.ok === true` e `statusJson.connected === true`, considerar a instância conectada mesmo que o payload venha com `error` ou mensagem residual como “You are already connected.”
  - nesse caso, limpar `last_error` e manter `connection_status = "connected"`.
- Evitar persistir erro técnico residual quando a conexão está saudável.

2. Corrigir a lógica de “Gerar QR”
- No `whatsapp-direct-connect`, quando a instância já estiver conectada:
  - não tentar fluxo de QR
  - retornar resposta explícita de sucesso com algo como:
    - `connected: true`
    - `connection_status: "connected"`
    - `message: "Instância já está conectada."`
- Isso evita transformar um estado normal em erro operacional.

3. Separar “mensagem informativa” de “erro real”
- Hoje o sistema usa `last_error` para qualquer texto retornado pela API.
- Ajustar para diferenciar:
  - erro real: credenciais inválidas, instância inexistente, token incorreto, falha HTTP da API
  - mensagem informativa: instância já conectada, QR desnecessário, sessão ativa
- Só gravar em `last_error` quando for realmente uma falha.

4. Corrigir o painel superadmin
- Ajustar `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` para:
  - não mostrar o alerta vermelho “Último erro da instância” quando `currentStatus.connected === true`
  - mostrar, no máximo, um aviso neutro/informativo se a API disser que a instância já está conectada
  - priorizar o estado visual “Conectado” sobre qualquer texto residual da API
- Manter o card técnico, mas sem passar sensação de falha quando está tudo certo.

5. Corrigir a tela admin do restaurante
- Ajustar `src/pages/admin/WhatsAppApi.tsx` com a mesma regra:
  - se `connected === true`, esconder alerta destrutivo baseado em `last_error`
  - manter liberados envio manual e automações
- Assim o restaurante não verá um erro falso mesmo com a integração operacional.

6. Melhorar o diagnóstico técnico
- Ajustar a exibição do resultado de `whatsapp-instance-diagnostics` em `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`:
  - destacar claramente:
    - conectado: sim/não
    - smartphone conectado: sim/não
    - sessão ativa
  - se o JSON vier com `error` junto de `connected: true`, tratar isso visualmente como observação técnica, não como falha crítica
- O objetivo é tornar o diagnóstico confiável para suporte.

7. Revisar o mapeamento de status no hook
- Revisar `src/hooks/useWhatsAppIntegration.ts` para garantir que:
  - `canSendMessages`
  - `canUseAutomation`
  - `isConnected`
  dependam do `connected` normalizado e não de `last_error`.
- Isso evita bloqueios indevidos por mensagens residuais da Z-API.

8. Cenários para validar após a correção
- Instância conectada + retorno com texto “already connected”:
  - deve aparecer como conectada, sem erro vermelho
- Instância desconectada:
  - deve permitir gerar QR normalmente
- Credenciais erradas:
  - deve aparecer erro real
- Instância não configurada:
  - deve aparecer estado “não preparada”
- Conectada no superadmin:
  - painel admin do restaurante deve liberar envio e automações

Arquivos a ajustar
- `supabase/functions/whatsapp-direct-connect/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- `src/pages/admin/WhatsAppApi.tsx`
- `src/hooks/useWhatsAppIntegration.ts`

Resultado esperado
- Se os 3 dados estiverem corretos e a instância estiver conectada, o sistema vai parar de mostrar erro falso.
- O painel passará a mostrar “conectado” de forma consistente.
- Só erros reais continuarão aparecendo como falha.
