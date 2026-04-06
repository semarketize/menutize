

## Melhorias no Modo Garcom - Logica de Mesa e Visibilidade Admin

### Problemas Identificados

1. **Admin nao ve detalhes das mesas**: A pagina `WaiterMode.tsx` so mostra grid de mesas livre/ocupada, sem poder clicar e ver pedidos/itens
2. **Fechar mesa nao libera**: `TableAccount.tsx` muda status para "delivered" mas o componente `TableSelector` e `WaiterMode` continuam mostrando como ocupada porque o refetch nao propaga corretamente
3. **Cada envio cria um pedido separado**: O `handleSubmit` em `WaiterPublic.tsx` sempre faz INSERT de um novo pedido. Deveria acumular itens em um unico pedido da mesa (ou pelo menos agrupar como "conta da mesa")
4. **Logica conceitual errada**: Mesa = sessao de um cliente. Itens adicionados sao acumulados na conta da mesa, nao pedidos independentes

### Plano de Alteracoes

#### 1. Logica de pedido unico por mesa (`WaiterPublic.tsx`)

Mudar `handleSubmit` para:
- Verificar se ja existe um pedido ativo (pending/confirmed/preparing/ready) para aquela mesa
- Se existir: fazer UPDATE no pedido existente, adicionando os novos itens ao array `items` e recalculando `subtotal`/`total_amount`
- Se nao existir: INSERT de novo pedido (comportamento atual)
- Isso faz com que a mesa tenha um unico pedido acumulando todos os itens

**Problema com RLS**: UPDATE publico nao e permitido pelas policies atuais. Precisamos de uma nova policy ou edge function.

**Solucao**: Criar uma migration com policy permitindo UPDATE publico em orders quando `order_type = 'dine_in'` e o status esta em (pending, confirmed, preparing, ready). Limitado a campos: items, subtotal, total_amount, customer_name.

Alternativa mais segura: criar uma database function `security definer` que recebe o order_id e os novos itens, e faz o merge internamente.

#### 2. Fechar mesa corretamente (`TableAccount.tsx`)

- Ao fechar, mudar status para "delivered" (ja faz isso)
- Apos o update, chamar `refetch` e tambem invalidar a query `waiter-active-orders` para que o `TableSelector` atualize
- Usar `queryClient.invalidateQueries` para forcar refresh de todas as queries relacionadas

#### 3. Admin ve detalhes das mesas (`WaiterMode.tsx`)

- Tornar cada mesa clicavel quando ocupada
- Ao clicar numa mesa ocupada, abrir um Dialog/Sheet mostrando:
  - Numero da mesa e nome do cliente
  - Lista de itens do pedido (acumulados)
  - Total da mesa
  - Hora de abertura
  - Botao "Fechar mesa" (mesma logica do garcom)
- Buscar pedidos com `select("*")` em vez de so `select("table_number")`

#### 4. Migration: permitir UPDATE publico em orders para dine_in

Criar function `add_items_to_table_order` como security definer:
```sql
CREATE OR REPLACE FUNCTION public.add_items_to_table_order(
  _order_id uuid,
  _new_items jsonb,
  _new_subtotal numeric,
  _new_total numeric,
  _customer_name text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.orders
  SET 
    items = items || _new_items,
    subtotal = _new_subtotal,
    total_amount = _new_total,
    customer_name = COALESCE(_customer_name, customer_name),
    updated_at = now()
  WHERE id = _order_id
    AND order_type = 'dine_in'
    AND status IN ('pending', 'confirmed', 'preparing', 'ready');
END;
$$;
```

### Arquivos Afetados

| Arquivo | Acao |
|---------|------|
| Migration SQL | Nova function `add_items_to_table_order` |
| `src/pages/WaiterPublic.tsx` | Logica de acumular itens em pedido existente |
| `src/components/waiter/TableAccount.tsx` | Invalidar queries ao fechar mesa |
| `src/pages/admin/WaiterMode.tsx` | Mesas clicaveis com detalhes do pedido |

