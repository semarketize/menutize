
Objetivo: reorganizar a área de WhatsApp no painel superadministrativo para operar por restaurante/unidade, com provisionamento manual centralizado de instâncias Z-API, lista completa de restaurantes cadastrados, status de pendência/configuração por unidade e reflexo automático no painel admin do restaurante para liberar o QR Code.

1. Reestruturar a experiência do SuperAdmin para operar por restaurante
- Substituir a tela atual de “API WhatsApp” baseada em abas técnicas genéricas por uma central operacional focada em filas e unidades.
- Transformar a página em dois blocos principais:
  - Resumo executivo: total de restaurantes, configurados, pendentes, conectados, com erro.
  - Operação por unidade: lista/tabela de todos os restaurantes com busca, filtros e seleção.
- Exibir todos os restaurantes cadastrados, inclusive os que ainda não possuem registro em `whatsapp_integrations`.
- Destacar visualmente estados como:
  - Pendente de provisionamento
  - Provisionado / pronto para QR
  - QR pendente
  - Aguardando sincronização
  - Conectado
  - Erro
- Renomear textos e navegação para algo mais aderente ao fluxo, como “Provisionamento WhatsApp” ou “Instâncias WhatsApp”.

2. Ajustar a camada de dados do superadmin para consolidar restaurantes + integrações
- Refatorar `useSuperWhatsAppOperations()` para partir da lista completa de restaurantes e fazer merge com `whatsapp_integrations`, criando registros sintéticos para restaurantes sem integração.
- Incluir no resultado:
  - status derivado por restaurante
  - flag `isProvisioned`
  - flag `isPending`
  - flag `isConnected`
  - datas de última atualização
  - webhook salvo
  - identificadores da instância
- Manter contadores consistentes de pendentes/configurados/conectados/erro usando essa visão consolidada, não só os restaurantes já presentes em `whatsapp_integrations`.

3. Reorganizar o layout da página do SuperAdmin
- Na lateral/esquerda: lista de restaurantes com:
  - nome
  - slug
  - badge de status
  - indicador de ativo/inativo
  - filtro “pendentes”, “configurados”, “com erro”, “conectados”
- Na área principal: painel detalhado do restaurante selecionado com:
  - dados da unidade
  - formulário de provisionamento
  - status operacional
  - QR técnico/estado da sessão
  - webhook e diagnósticos apenas como apoio, não como navegação principal
- Remover a sensação atual de “visão geral global de credenciais do perfil logado” e deixar explícito que o superadmin está gerenciando instâncias por restaurante.

4. Adaptar o formulário de provisionamento para o modelo desejado
- Fazer o formulário gravar credenciais por restaurante:
  - `provider_instance_id`
  - `provider_token`
  - `provider_client_token`
  - webhook/url técnica associada
  - telefone/identificação auxiliar se necessário
- Considerar o `provider_client_token` como valor compartilhado/repetido entre restaurantes no UX, mas continuar permitindo edição manual por segurança operacional.
- Exibir claramente:
  - qual campo é compartilhado/global da conta Z-API
  - quais campos são exclusivos da instância daquele restaurante
- Melhorar a ação de salvar para criar ou atualizar a integração daquele restaurante sem depender de existir registro prévio.

5. Garantir que restaurantes sem integração apareçam como pendentes e possam ser provisionados
- Hoje a lógica já permite selecionar restaurantes sem integração, mas a experiência está centrada em abas técnicas.
- A implementação deve tratar explicitamente o caso “sem linha em `whatsapp_integrations`” como:
  - restaurante existente
  - instância ainda não provisionada
  - pronto para cadastro manual pelo superadmin
- Após salvar, invalidar queries e refletir imediatamente:
  - no painel superadmin: status vira “pronto para QR” ou equivalente
  - no painel admin da unidade: tela passa a liberar geração do QR

6. Refinar o vínculo automático com o painel administrativo do restaurante
- Manter o fluxo já existente em `src/pages/admin/WhatsAppApi.tsx` e `useWhatsAppIntegration`, mas alinhar mensagens/estados com a nova central.
- Confirmar a regra:
  - sem credenciais salvas pelo superadmin => admin vê “instância não preparada”
  - com credenciais válidas => admin vê botão de gerar QR
  - após leitura => admin vê estado conectado/sincronizando
- Ajustar textos e possíveis badges para refletir melhor o novo fluxo operacional.

7. Revisar webhook e modelo operacional por instância
- Validar na UI a origem do webhook por restaurante:
  - se o webhook for único/plataforma, mostrar isso claramente
  - se existir necessidade operacional de URL por instância, armazenar/exibir por registro
- Como o código atual usa `webhook_url` por integração e o webhook público central resolve restaurante por `provider_instance_id`, a interface deve comunicar essa arquitetura de forma clara sem confundir o superadmin.
- Exibir o webhook salvo da unidade apenas no detalhe do restaurante, não como aba principal da tela.

8. Melhorar UX para operação em escala
- Adicionar busca por nome/slug.
- Adicionar cards de priorização no topo:
  - “Pendentes de provisionamento”
  - “Aguardando leitura do QR”
  - “Com erro”
  - “Conectados”
- Adicionar empty states úteis:
  - nenhum restaurante
  - nenhum pendente
  - nenhum com erro
- Opcional na mesma entrega: ordenar a lista priorizando pendentes e erros antes dos conectados.

9. Ajustes de copy e navegação
- Atualizar sidebar/título/subtítulo para deixar claro que esta é uma central de provisionamento por restaurante.
- Remover/encolher as abas atuais “Visão geral / Credenciais / Webhook / Eventos / Restaurantes configurados” se a nova tela resolver isso numa única experiência operacional.
- Preservar diagnóstico técnico e eventos, mas em seções secundárias/expansíveis, não como estrutura principal.

10. Validação final
- Verificar o fluxo completo:
  - restaurante novo aparece na central como pendente
  - superadmin seleciona restaurante e salva instância
  - status muda para provisionado
  - admin daquela unidade passa a poder gerar QR
  - geração de QR e status continuam funcionando
  - contadores de pendentes/configurados/conectados batem com a base total de restaurantes

Detalhes técnicos
- Arquivos principais a ajustar:
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
  - `src/hooks/useSuperAdmin.ts`
  - possivelmente `src/components/SuperAdminSidebar.tsx`
  - ajustes menores em `src/pages/admin/WhatsAppApi.tsx` e `src/hooks/useWhatsAppIntegration.ts`
- A base atual já suporta o modelo por restaurante:
  - `whatsapp_integrations` é 1:1 com `restaurant_id`
  - edge functions já recebem `restaurant_id`
  - `whatsapp-connection-status`, `whatsapp-direct-connect`, `whatsapp-disconnect` e `whatsapp-instance-diagnostics` já operam por restaurante
- Não parece necessário mudar schema para o fluxo principal; a maior necessidade é refatoração de UI/queries e consolidação de estados.
- Se durante a implementação ficar claro que falta um metadado operacional por instância (ex.: nome interno da instância, observação, responsável, ou distinção explícita de webhook por unidade), aí entra uma migração pontual.

Resultado esperado
```text
SuperAdmin > WhatsApp
├─ Cards: Total | Pendentes | Provisionados | Conectados | Erro
├─ Filtros + busca
├─ Lista de todos os restaurantes
│  ├─ Restaurante A — Pendente
│  ├─ Restaurante B — Pronto para QR
│  ├─ Restaurante C — Conectado
│  └─ Restaurante D — Erro
└─ Detalhe do restaurante selecionado
   ├─ Dados da unidade
   ├─ Formulário da instância Z-API
   ├─ Salvar / Provisionar
   ├─ Atualizar status / Gerar QR / Desconectar
   └─ Diagnóstico + webhook + eventos (secundário)
```
