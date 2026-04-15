

## PDV (Ponto de Venda) Completo — Plano de Implementação

### Visão Geral

Criar um módulo de PDV integrado ao painel admin, permitindo vendas presenciais no balcão com controle de caixa, múltiplas formas de pagamento, perfis de operador e impressão de cupom via impressora térmica já existente. As vendas do PDV serão registradas como pedidos do tipo `counter` na tabela `orders`, aparecendo nos relatórios e no painel junto com delivery/mesa.

---

### 1. Banco de Dados (3 migrações)

**Migração 1 — Novo tipo de pedido e tabela de caixa:**
- Adicionar valor `counter` ao enum `order_type` (para vendas de balcão)
- Criar tabela `cash_registers`:
  - `id`, `restaurant_id`, `operator_id` (uuid → auth.users), `opened_at`, `closed_at`
  - `opening_amount` (valor de abertura), `closing_amount` (valor de fechamento real)
  - `expected_closing_amount` (calculado), `notes`, `status` (open/closed)
- RLS: admins do restaurante + operadores podem ler/gerenciar seus registros

**Migração 2 — Tabela de movimentações de caixa:**
- Criar tabela `cash_movements`:
  - `id`, `cash_register_id`, `type` (sangria/suprimento), `amount`, `reason`, `created_at`, `operator_id`
- RLS: admin do restaurante

**Migração 3 — Perfil de operador:**
- Adicionar valor `cashier` ao enum `app_role`
- Criar tabela `restaurant_operators`:
  - `id`, `restaurant_id`, `user_id`, `name`, `pin` (código de 4 dígitos para acesso rápido), `is_active`
- RLS: admin do restaurante gerencia; operador lê o próprio registro

---

### 2. Novas Páginas e Componentes

| Arquivo | Descrição |
|---|---|
| `src/pages/admin/POS.tsx` | Tela principal do PDV: grid de produtos com busca, carrinho lateral, seleção de pagamento (com split), botão de finalizar |
| `src/pages/admin/CashRegister.tsx` | Abertura/fechamento de caixa, histórico de movimentações (sangrias/suprimentos), resumo financeiro |
| `src/components/pos/POSProductGrid.tsx` | Grid de produtos por categoria com busca rápida, imagem e preço |
| `src/components/pos/POSCart.tsx` | Carrinho do PDV com +/-, observações, desconto manual, e total |
| `src/components/pos/PaymentDialog.tsx` | Dialog de pagamento: seleção de método(s), split entre formas, cálculo de troco para dinheiro |
| `src/components/pos/CashMovementDialog.tsx` | Dialog para registrar sangria ou suprimento |
| `src/components/pos/OperatorSelector.tsx` | Seleção/autenticação do operador por PIN ao abrir o PDV |

---

### 3. Alterações em Arquivos Existentes

| Arquivo | Mudança |
|---|---|
| `src/components/AdminSidebar.tsx` | Adicionar item "PDV" e "Caixa" no grupo "Operação" |
| `src/App.tsx` | Adicionar rotas `/admin/pos` e `/admin/cash-register` |
| `src/hooks/useReports.ts` | Incluir `counter` no mapeamento de tipos de pedido para que vendas do PDV apareçam nos relatórios |
| `src/lib/thermal-printer.ts` | Adaptar `printOrder` para suportar tipo `counter` (sem endereço, sem mesa — apenas lista de itens e pagamento) |
| `src/lib/export-orders.ts` | Incluir `counter` na exportação CSV |

---

### 4. Fluxo do Operador

```text
1. Admin cadastra operadores (nome + PIN de 4 dígitos)
2. Operador abre o PDV → seleciona seu perfil → digita PIN
3. Operador abre o caixa (informa valor inicial em espécie)
4. Venda: busca produto → adiciona ao carrinho → finaliza → escolhe forma(s) de pagamento
5. Sistema salva como order type=counter, imprime cupom automaticamente
6. Sangria/Suprimento: registra movimentação a qualquer momento
7. Fechamento: sistema mostra total esperado vs. informado, gera resumo
```

---

### 5. Funcionalidades do PaymentDialog

- Selecionar 1 ou mais formas de pagamento (PIX, dinheiro, cartão crédito, cartão débito, etc.)
- Para cada forma, informar o valor pago
- Se dinheiro: calcular troco automaticamente
- Validar que soma dos pagamentos ≥ total da venda
- Ao confirmar, criar o pedido com status `delivered` (venda imediata) e registrar no caixa

---

### Detalhes Técnicos

- Vendas do PDV são criadas com `order_type: 'counter'` e `status: 'delivered'` (já entregue)
- O campo `payment_method` armazena o método principal; um campo JSONB `payment_details` pode armazenar o split
- A impressão reutiliza o `ThermalPrinterContext` já existente
- O PIN do operador é hasheado no banco (não armazenado em texto plano)
- Os relatórios existentes (`useReports`) já filtram por `restaurant_id`, então basta adicionar o label "Balcão" para `counter`

