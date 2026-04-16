# Automacao de Campanhas por Gatilho no CRM

## Visao Geral

Criar um sistema de regras de automacao que dispara campanhas WhatsApp automaticamente com base em eventos/condicoes dos clientes. As regras ficam salvas no banco e sao avaliadas client-side ao carregar o CRM, gerando alertas de clientes que se enquadram em cada gatilho.

## Gatilhos Disponiveis

1. **Pos-primeiro pedido** — cliente fez 1 pedido, enviar boas-vindas
2. **Cliente inativo** — sem pedido ha X dias (configuravel)
3. **Queda de frequencia** — cliente frequente que reduziu ritmo de compra
4. **Aniversario de cliente** — X meses/1 ano desde o primeiro pedido
5. **VIP sem compra recente** — top clientes que nao compram ha X dias
6. **Após pedidos** — mensagem após a confirmação do pedido com um resumo do pedido
7. **Atualização de status do pedido** — atualização do status do pedido

## O Que Sera Criado

### 1. Tabela `campaign_automations`

Nova tabela para persistir as regras de automacao:

- `id`, `restaurant_id`, `name`, `trigger_type` (enum dos gatilhos acima)
- `trigger_config` (jsonb: dias de inatividade, etc.)
- `message_template` (texto com variaveis `{nome}`, `{dias_ausente}`, etc.)
- `coupon_id` (opcional, cupom a anexar)
- `is_active` (boolean)
- `last_run_at` (timestamp, para evitar reenvios)
- RLS por `restaurant_id`

### 2. Nova aba "Automacoes" no CRM

Interface para gerenciar regras:

- Lista de automacoes ativas/inativas com toggle
- Dialog para criar/editar automacao (nome, gatilho, config, mensagem, cupom)
- Para cada automacao ativa, mostrar quantos clientes se enquadram agora
- Botao "Executar Agora" que abre WhatsApp para os clientes elegíveis (mesmo fluxo das campanhas manuais)

### 3. Logica de Avaliacao de Gatilhos

No `useCRM.ts`, funcao que avalia cada automacao contra a base de clientes:

- Filtra clientes que atendem ao gatilho
- Exclui clientes que ja receberam essa automacao (via `customer_campaign_logs`)
- Retorna lista de clientes elegíveis por automacao

### 4. Componentes

`**AutomationDialog.tsx**` — Dialog para criar/editar regra:

- Selecao de gatilho com descricao
- Config especifica do gatilho (ex: "dias sem comprar" para inatividade)
- Template de mensagem com variaveis (reutiliza o pattern do CampaignDialog)
- Selecao de cupom opcional
- Preview da mensagem

`**AutomationsTab.tsx**` — Aba no CRM:

- Cards por automacao com status, gatilho, clientes elegíveis
- Toggle ativar/desativar
- Botao executar (abre WhatsApp em lote)

## Arquivos a Criar/Modificar

1. **Migration SQL** — Tabela `campaign_automations` com RLS
2. `**src/components/admin/AutomationDialog.tsx**` (novo) — Dialog de criacao/edicao
3. `**src/components/admin/AutomationsTab.tsx**` (novo) — Aba de automacoes
4. `**src/hooks/useCRM.ts**` — Query de automacoes, funcao de avaliacao de gatilhos
5. `**src/pages/admin/CRM.tsx**` — Adicionar aba "Automacoes" nas tabs

## Detalhes Tecnicos

- Avaliacao dos gatilhos e 100% client-side usando dados de pedidos ja carregados
- Execucao via `wa.me` links (mesmo mecanismo das campanhas manuais)
- Logs de envio registrados em `customer_campaign_logs` para evitar duplicatas
- Sem cron jobs ou Edge Functions — o dono avalia e dispara manualmente ao acessar o CRM
- Templates de mensagem reutilizam `replaceVariables` existente