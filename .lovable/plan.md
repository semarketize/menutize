
Objetivo: fazer o botão “Desconectar” realmente encerrar a sessão do WhatsApp na Z-API e refletir isso de forma consistente na UI, em vez de apenas limpar o banco local enquanto o provedor continua conectado.

1. Corrigir a causa raiz no backend
- Reescrever `supabase/functions/whatsapp-disconnect/index.ts` para executar a desconexão no provedor antes de atualizar o banco.
- Hoje a função só faz `update` em `whatsapp_integrations`, então a sessão continua ativa na Z-API.
- Implementar chamada HTTP para o endpoint de logout/disconnect da instância Z-API usando:
  - `provider_instance_id`
  - `provider_token`
  - `provider_client_token`
- Tratar explicitamente os cenários:
  - instância já desconectada
  - desconexão concluída com sucesso
  - provedor recusou ou falhou
  - credenciais da instância ausentes

2. Padronizar o contrato de resposta da desconexão
- Fazer a edge function retornar payload claro e confiável, por exemplo:
  - `success`
  - `provider_disconnected`
  - `connection_status`
  - `connected`
  - `last_error`
  - `info_message`
- Se a Z-API não confirmar o desligamento, não responder “success: true” como se tudo tivesse dado certo.
- Usar erros explícitos como:
  - `not_configured`
  - `forbidden`
  - `provider_disconnect_failed`
  - `provider_status_check_failed`
  - `db_error`

3. Validar a desconexão antes de persistir no banco
- Após chamar o endpoint de desconexão, consultar novamente o status da instância para confirmar que ela saiu do estado conectado.
- Só então limpar no banco:
  - `connection_status`
  - `status`
  - `connected_phone`
  - `display_phone_number`
  - `qr_code_base64`
  - `qr_code_url`
  - `qr_expires_at`
  - `connected_at`
- Se o provedor ainda reportar `connected = true`, manter erro técnico registrado em `last_error` em vez de forçar estado falso de desconectado.

4. Alinhar com o polling já existente
- O problema atual tende a se repetir porque `whatsapp-connection-status` continua consultando a Z-API e regrava o banco como conectado.
- Ajustar o fluxo para que `whatsapp-disconnect` e `whatsapp-connection-status` usem o mesmo entendimento de estado.
- Após desconectar com sucesso:
  - o polling deve passar a retornar `pending_qr`, `disconnected` ou equivalente real do provedor
  - nunca voltar para `connected` por causa de sessão ainda aberta

5. Ajustar a experiência da página `/admin/whatsapp-api`
- Em `src/hooks/useWhatsAppIntegration.ts`, manter a mutation de disconnect, mas tratar melhor o retorno:
  - mostrar sucesso só quando a edge function confirmar desconexão real
  - em erro, mostrar a mensagem do backend
- Após sucesso:
  - invalidar `whatsapp-integration`
  - invalidar `whatsapp-connection-status`
  - disparar refetch imediato do status
- Em `src/pages/admin/WhatsAppApi.tsx`, manter o botão responsivo:
  - loading visível durante a operação
  - mensagem clara se a sessão não puder ser encerrada
  - voltar para estado de “Conectar / Gerar QR” após sucesso real

6. Ajustar também a visão do Super Admin
- Atualizar `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` para seguir o mesmo contrato novo da edge function.
- O botão de desconectar do super admin também deve:
  - aguardar confirmação real do provedor
  - refazer a consulta de status
  - só mostrar “Sessão desconectada” quando o provedor realmente tiver encerrado a sessão

7. Melhorar observabilidade para depuração
- Adicionar logs úteis em `whatsapp-disconnect`:
  - restaurant_id
  - instance_id
  - endpoint chamado no provedor
  - status HTTP da Z-API
  - resposta resumida do provedor
  - status final após conferência
- Isso permite diferenciar:
  - clique sem request
  - request chegando mas falhando autorização
  - request concluindo no banco, mas não no provedor
  - provedor ignorando ou rejeitando o logout

8. Resultado esperado
- Ao clicar em “Desconectar”, a sessão é encerrada de verdade na Z-API.
- O número conectado some da interface.
- O painel deixa de mostrar “conectado” após o próximo refresh/polling.
- O restaurante volta para o fluxo de QR Code para reconectar.
- Não haverá mais falso sucesso de desconexão apenas por limpeza local do banco.

Arquivos principais
- `supabase/functions/whatsapp-disconnect/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/admin/WhatsAppApi.tsx`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`

Problema identificado
- A função `whatsapp-disconnect` atual não desconecta a instância na Z-API; ela apenas atualiza `whatsapp_integrations`.
- Como `whatsapp-connection-status` consulta o provedor real, a sessão continua aparecendo como conectada depois.
- Ou seja: o bug não está no botão em si, mas no backend que finge desconectar sem encerrar a sessão externa.

Verificação final
- Clicar em “Desconectar” na página admin.
- Confirmar que a edge function chama o provedor e recebe confirmação.
- Confirmar que o refetch retorna `connected = false`.
- Confirmar que o número deixa de aparecer como conectado.
- Confirmar que a tela volta para “Gerar QR”.
- Repetir a mesma checagem no painel de super admin.
