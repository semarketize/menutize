
Objetivo: corrigir a sincronização do status do WhatsApp quando a sessão for desconectada diretamente na Z-API, para que o painel admin e superadmin deixem de exibir “conectado” indevidamente e passem a mostrar um estado coerente como “pronto para QR” ou “QR pendente”, sem ficar presos em cache/stale state.

1. Fortalecer a leitura do status real vindo da Z-API
- Ajustar `supabase/functions/whatsapp-connection-status/index.ts` para tratar a desconexão remota como um estado operacional válido, não como erro fatal.
- Regra desejada:
  - se não há credenciais: `not_configured`
  - se há credenciais e `connected = true`: `connected`
  - se há credenciais e `connected = false`:
    - `pending_qr` quando o QR já puder ser regenerado/obtido
    - `ready_for_qr` quando a unidade está provisionada, mas ainda precisa solicitar/renovar QR
    - `awaiting_sync` apenas quando houver sinal real de leitura/sincronização
- Ao detectar desconexão remota, limpar qualquer resquício inconsistente de sessão anterior:
  - `connected_phone`
  - `display_phone_number`
  - `connected_at` quando fizer sentido no payload de status atual
  - QR expirado ou dados obsoletos que façam parecer sessão ativa

2. Evitar que “falha ao buscar QR” mascare uma desconexão válida
- Hoje a função de status tenta consultar `/qr-code/image` quando não está conectado; se isso falhar, o fluxo cai em `error`.
- Ajustar esse comportamento para não transformar toda desconexão em erro técnico.
- Nova lógica:
  - primeiro confirmar estado base via `/status`
  - se o número não está conectado, esse fato já deve derrubar imediatamente o estado “connected”
  - a busca do QR deve ser complementar; se falhar, a UI continua mostrando “pronto para gerar QR” ou “desconectado / pronto”, com aviso secundário sobre QR indisponível no momento
- Isso evita que o React Query preserve o último estado “connected” só porque a função falhou depois.

3. Padronizar o significado dos estados entre backend e frontend
- Hoje existem estados como `not_configured`, `pending_qr`, `awaiting_sync`, `connected`, `error`, e no superadmin também `ready_for_qr`.
- Consolidar a interpretação em todos os pontos:
  - `src/hooks/useWhatsAppIntegration.ts`
  - `src/hooks/useSuperAdmin.ts`
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- Regra funcional desejada:
  - desconectou diretamente no provedor mas a instância ainda existe = nunca continuar como “connected”
  - deve cair em estado “instância pronta / pronta para QR” ou “QR pendente”, dependendo do que a API devolver no momento
- Se necessário, fazer `whatsapp-connection-status` retornar explicitamente um campo como:
  - `session_state: "connected" | "disconnected_but_provisioned" | "qr_pending" | "awaiting_sync" | "not_configured" | "error"`
para simplificar a UI.

4. Eliminar stale state no admin quando a query de status falhar
- Em `src/hooks/useWhatsAppIntegration.ts`, revisar a composição entre:
  - query da tabela `whatsapp_integrations`
  - query da edge function `whatsapp-connection-status`
- Hoje, se a edge function falha e a query base ainda está com `connection_status = connected`, a tela pode continuar aparentando conexão.
- Ajustar a lógica para que:
  - uma falha de sincronização não mantenha automaticamente o estado “connected”
  - se a última validação remota falhou após detectar mudança, o painel priorize o estado mais conservador
- Opções de implementação:
  - invalidar e refetch da integração de tabela junto com o status remoto
  - guardar `last_status_at`/`last_synced_at` e considerar “conectado” apenas quando o status remoto recente confirmar
  - ou retornar da edge function um payload consistente mesmo em cenários degradados, evitando throw desnecessário

5. Melhorar a derivação visual no painel admin
- Ajustar `src/pages/admin/WhatsAppApi.tsx` para deixar mais claro quando ocorreu desconexão externa.
- Exemplo de copy:
  - “A sessão foi encerrada fora do painel. A instância continua provisionada e já pode gerar um novo QR.”
- Adicionar um estado visual intermediário específico para isso, em vez de reaproveitar somente “conectado” ou “erro”.
- Manter o CTA principal coerente:
  - se a instância está provisionada e sem sessão => mostrar “Gerar QR”
  - se conectada => mostrar “Desconectar”
  - se houve inconsistência recente => mostrar alerta informativo + “Atualizar status”/“Gerar novo QR”

6. Melhorar a sincronização no painel superadmin
- Em `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`, refletir a mesma regra operacional:
  - desconectou na Z-API = unidade não pode seguir como “Conectado”
  - precisa voltar para “Pronto para QR” ou “QR pendente”
- Atualizar os badges, workflow e “Próxima ação” para esse caso:
  - próxima ação: “Gerar novo QR da unidade”
  - saúde operacional: “Sessão encerrada, instância ainda provisionada”
- Se houver `last_error`, diferenciar:
  - erro real do provedor
  - sessão desconectada/removida
  - QR indisponível temporariamente

7. Ajustar persistência no registro `whatsapp_integrations`
- Sempre que a sincronização remota identificar desconexão, persistir no banco campos coerentes com o novo estado.
- Em especial revisar:
  - `connection_status`
  - `status`
  - `connected_phone`
  - `display_phone_number`
  - `qr_code_base64`
  - `qr_expires_at`
  - `last_error`
  - `last_status_at`
  - `last_synced_at`
- O objetivo é impedir que consultas locais continuem mostrando uma sessão antiga como ativa.

8. Refinar polling e atualização manual
- Manter polling mais curto quando a unidade estiver em ativação/desconectada e mais longo quando estiver conectada.
- Após uma transição de `connected` para desconectado detectada remotamente, forçar atualização dos dados relacionados:
  - `whatsapp-integration`
  - `whatsapp-connection-status`
  - `super-whatsapp-operations`
  - `super-whatsapp-connection-status`
- Isso reduz a janela em que uma tela ainda mostra o estado antigo.

9. Melhorar a copy de status para o caso específico
- Trocar mensagens genéricas por textos operacionais claros:
  - “Sessão conectada” somente quando houver confirmação remota recente
  - “Sessão encerrada fora do painel”
  - “Instância pronta para novo QR”
  - “QR pendente de leitura”
- Isso evita a impressão de que o sistema está travado ou desatualizado.

10. Validação final
- Validar o fluxo completo em ambos os painéis:
  - unidade conectada aparece como conectada
  - desconexão feita diretamente na Z-API
  - próximo refresh/poll derruba imediatamente o status de conectado
  - admin passa a ver “pronto para QR” ou equivalente
  - superadmin mostra a unidade em ativação/desconectada, não conectada
  - botão principal volta para “Gerar QR”
- Confirmar também que erros reais do provedor continuam visíveis, sem confundir com desconexão operacional normal.

Detalhes técnicos
- Arquivos principais a ajustar:
  - `supabase/functions/whatsapp-connection-status/index.ts`
  - `src/hooks/useWhatsAppIntegration.ts`
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/hooks/useSuperAdmin.ts`
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- Ponto principal do bug atual:
  - a função de status mistura “não conectado” com tentativa obrigatória de obter QR
  - quando essa segunda etapa falha, o frontend pode manter dados antigos e continuar parecendo conectado
- Direção ideal:
  - separar “estado da sessão” de “disponibilidade imediata do QR”
  - considerar desconexão remota como estado sincronizado válido, não como exceção fatal

Resultado esperado
```text
Desconectado direto na Z-API
├─ Painel admin
│  ├─ não mostra mais "Sessão conectada"
│  ├─ mostra "Instância pronta para novo QR" ou "QR pendente"
│  └─ CTA principal volta para "Gerar QR"
└─ Painel superadmin
   ├─ restaurante sai da coluna/estado "Conectado"
   ├─ volta para "Pronto para QR" ou "QR pendente"
   └─ próxima ação passa a ser reconectar a unidade
```
