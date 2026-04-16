

# Automações Transacionais Ativadas por Padrão

## Problema

As automações atuais (post_order, status_update) existem apenas como regras manuais no CRM — o dono precisa criar, ativar e executar manualmente. O usuário quer que mensagens de confirmação de pedido e atualização de status sejam enviadas **automaticamente** via WhatsApp assim que o evento acontece, sem intervenção.

## Solução

Duas frentes: (1) criar automações padrão ao cadastrar restaurante, e (2) disparar mensagens automaticamente quando pedidos são criados ou têm status alterado.

## O Que Será Feito

### 1. Seed de automações padrão por restaurante

Ao criar um restaurante (ou na primeira vez que o admin acessar o CRM), inserir automaticamente 2 automações pré-configuradas e ativas:

- **Confirmação de Pedido** (`post_order`): "Olá {nome}! ✅ Seu pedido #{numero_pedido} foi recebido! Acompanhe pelo link: {link_rastreamento}"
- **Atualização de Status** (`status_update`): "Olá {nome}! 📦 Seu pedido #{numero_pedido} está agora: {status_pedido}"

Lógica: No `useCRM.ts`, ao carregar automações, se não existir nenhuma automação do tipo `post_order` ou `status_update`, criar automaticamente.

### 2. Disparo automático na mudança de status (Orders.tsx)

No `updateStatus` mutation do `Orders.tsx`, após atualizar o status com sucesso:
- Buscar automações ativas do tipo `status_update` para o restaurante
- Se existir, montar a mensagem com o template, substituir variáveis (`{nome}`, `{numero_pedido}`, `{status_pedido}`)
- Abrir `wa.me` com a mensagem pronta (mesmo padrão atual)
- Registrar em `customer_messages`

### 3. Disparo automático na criação do pedido

No fluxo de checkout (`Checkout.tsx`), após criar o pedido com sucesso:
- O sistema não tem acesso às automações no contexto público
- Alternativa: No `Orders.tsx`, ao detectar pedido novo com status `pending` → verificar automação `post_order` e disparar

**Abordagem mais prática**: Usar o Realtime que já existe no painel admin. Quando um novo pedido chega (já tem listener), verificar automações `post_order` ativas e sugerir envio automático.

### 4. Novas variáveis de template

Adicionar ao `replaceVariables` e ao composer:
- `{numero_pedido}` — número do pedido
- `{status_pedido}` — status traduzido (Confirmado, Preparando, etc.)
- `{link_rastreamento}` — URL de rastreamento do pedido

### 5. Configuração no painel

Na aba Automações, as regras `post_order` e `status_update` terão um badge "Padrão" e não poderão ser excluídas (apenas desativadas). O admin pode editar o template da mensagem.

## Arquivos a Criar/Modificar

1. **`src/hooks/useCRM.ts`** — Auto-seed de automações padrão, novas variáveis de template
2. **`src/pages/admin/Orders.tsx`** — Disparar mensagem WhatsApp ao mudar status (se automação ativa)
3. **`src/components/admin/AutomationsTab.tsx`** — Badge "Padrão", impedir exclusão das automações default
4. **`src/components/admin/AutomationDialog.tsx`** — Novas variáveis `{numero_pedido}`, `{status_pedido}`, `{link_rastreamento}`

## Detalhes Técnicos

- O disparo no `Orders.tsx` abre `wa.me` automaticamente e registra em `customer_messages` (igual ao fluxo manual)
- Se o pedido não tiver telefone do cliente, pula o envio silenciosamente
- As automações padrão são criadas com flag `is_default: true` no `trigger_config` para identificá-las como padrão do sistema
- Sem alteração de schema — usa `trigger_config.is_default = true` como marcador

