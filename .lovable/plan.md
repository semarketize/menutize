
Objetivo: deixar a informação de webhook explícita e operacional no painel Super Admin de WhatsApp API, para que fique claro se o webhook é único/global ou se cada instância/número precisa de um webhook próprio, além de permitir copiar, gerar e validar esse endereço por restaurante.

1. Tornar o modelo de webhook explícito na interface
- Adicionar uma seção de arquitetura no detalhe da unidade com resposta objetiva:
  - “Webhook único da plataforma” quando o endpoint for compartilhado.
  - “Webhook por instância” quando houver URL distinta por restaurante/instância.
- Exibir um texto curto explicando a regra atual do sistema:
  - o endpoint receptor é central
  - o roteamento da unidade acontece pelo `provider_instance_id`
  - o que muda por restaurante é a instância, não necessariamente a URL do endpoint
- Remover a ambiguidade atual do texto “webhook resolvido por instância” e substituir por uma explicação mais direta.

2. Trazer o webhook canônico para a tela do Super Admin
- Integrar a página `src/pages/superadmin/SuperWhatsAppAnalysis.tsx` com a edge function `whatsapp-config`, que já retorna `webhook_url`.
- Carregar esse valor no painel superadministrativo para mostrar:
  - webhook padrão da plataforma
  - passos de configuração
  - dica operacional sobre quando usar esse mesmo webhook em múltiplas instâncias
- Não depender apenas de `resolvedIntegration?.webhook_url`, porque isso mostra só o que foi salvo no registro da unidade e não esclarece qual URL deve ser usada.

3. Reorganizar a seção “Webhook e diagnóstico”
- Transformar essa área em um bloco mais didático com 3 camadas:
  - Resumo: modelo do webhook (global ou por instância)
  - URL operacional: endpoint que deve ser cadastrado/copiado
  - Estado da unidade: webhook salvo no registro daquela integração
- Mostrar lado a lado:
  - “Webhook recomendado”
  - “Webhook salvo nesta unidade”
  - “Provider Instance ID”
  - “Status da configuração”
- Se ambos forem iguais, exibir badge como “Usando webhook padrão”.
- Se estiver vazio ou divergente, exibir badge como “Precisa revisar” ou “Webhook não salvo”.

4. Adicionar ações práticas de operação
- Incluir botões no painel do superadmin:
  - Copiar webhook
  - Usar webhook padrão nesta unidade
  - Reaplicar webhook ao salvar credenciais
- Se o modelo continuar sendo webhook único, o botão principal deve simplesmente copiar/reaplicar a URL padrão.
- Se no futuro houver necessidade real de webhook distinto por restaurante, a UI já fica preparada para alternar esse comportamento sem redesenho grande.

5. Ajustar o fluxo de salvamento da instância
- Na mutation `saveConfig`, preencher `webhook_url` com o webhook canônico retornado por `whatsapp-config` quando o usuário não informar outro valor.
- Isso garante consistência:
  - restaurante novo já fica com o webhook correto salvo
  - o campo “Webhook salvo” deixa de aparecer vazio sem contexto
- Se já existir `webhook_url` na integração, preservar quando fizer sentido e destacar visualmente quando ele divergir do padrão.

6. Melhorar copy e UX de entendimento
- Atualizar textos do painel para perguntas reais do operador:
  - “Esse número precisa de webhook próprio?”
  - “Qual URL devo cadastrar na Z-API?”
  - “A unidade já está usando o webhook correto?”
- Adicionar alertas contextuais:
  - sem webhook salvo
  - webhook divergente do padrão
  - webhook alinhado
- Usar linguagem operacional, não técnica demais.

7. Melhorar a leitura por unidade
- No card “Resumo da unidade”, trocar a linha simples de webhook por algo mais útil:
  - status do webhook
  - última URL salva
  - indicação se está alinhado ao padrão
- No detalhe da unidade, deixar claro que:
  - a instância é individual por restaurante
  - o número é individual por restaurante
  - o webhook pode ser compartilhado ou específico, conforme a arquitetura configurada

8. Refinar a edge function de configuração se necessário
- Revisar `supabase/functions/whatsapp-config/index.ts` para retornar metadados mais claros ao frontend, por exemplo:
  - `webhook_mode: "shared" | "per_instance"`
  - `webhook_url`
  - `webhook_explanation`
  - `can_generate_per_instance_webhook`
- Se a arquitetura atual for realmente compartilhada, devolver isso explicitamente para a UI.
- Se houver base para URLs por instância, expor também um template ou URL resolvida por restaurante.

9. Validar coerência com a arquitetura atual
- O sistema atual já indica que o webhook central recebe eventos e resolve o restaurante por `provider_instance_id`.
- A implementação deve comunicar isso claramente sem mudar o comportamento funcional existente, a menos que seja realmente necessário criar URLs distintas.
- Ou seja: primeiro corrigir clareza e operação; só depois evoluir para múltiplos webhooks se houver necessidade técnica real.

10. Resultado esperado na experiência
- O superadmin entra na tela e entende imediatamente:
  - se o webhook é um só para todas as instâncias ou não
  - qual URL copiar
  - se aquela unidade já está com o webhook certo
  - se precisa apenas salvar credenciais ou também revisar webhook
- O painel deixa de mostrar “Webhook salvo” de forma isolada e passa a mostrar contexto, decisão e ação.

Detalhes técnicos
- Arquivos principais:
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
  - `supabase/functions/whatsapp-config/index.ts`
- Ajuste secundário:
  - possível refino em `src/hooks/useSuperAdmin.ts` apenas se for útil padronizar flags/status de webhook por unidade
- Aproveitar a estrutura já existente:
  - `whatsapp-config` já retorna `webhook_url`
  - `whatsapp-webhook` já roteia por `provider_instance_id`
  - `whatsapp_integrations.webhook_url` já existe no schema
- Não parece exigir mudança de banco neste momento; o principal é expor melhor os dados e padronizar o salvamento.

Resultado visual esperado
```text
WhatsApp API > Detalhe da unidade
├─ Resumo da unidade
│  ├─ Status
│  ├─ Instância provisionada
│  ├─ Número conectado
│  └─ Status do webhook
├─ Webhook e diagnóstico
│  ├─ Modelo do webhook: Compartilhado / Por instância
│  ├─ Webhook recomendado: [URL] [Copiar]
│  ├─ Webhook salvo nesta unidade: [URL]
│  ├─ Status: Alinhado / Divergente / Não salvo
│  └─ Ações: Aplicar padrão | Validar instância
└─ Diagnóstico bruto / eventos
```
