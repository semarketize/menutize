## Objetivo
Permitir que o cliente informe, no checkout, se quer talheres e quantos — replicando o padrão usado por iFood/Rappi. O dono do restaurante decide se essa pergunta aparece (alguns negócios não fornecem talheres) e se quer pedir a quantidade ou só sim/não.

---

## 1. Banco de dados (migration)

### `restaurants` — 2 colunas novas
- `cutlery_enabled boolean DEFAULT true` — se a pergunta aparece no checkout
- `cutlery_ask_quantity boolean DEFAULT true` — se pede quantos talheres ou só sim/não

Default `true` em ambas para que restaurantes existentes já recebam a feature ativa (pode ser desligada).

### `orders` — 2 colunas novas
- `cutlery_requested boolean` — sim/não que o cliente respondeu (null = não perguntado)
- `cutlery_quantity integer` — quantos talheres (null quando o restaurante só pergunta sim/não, ou quando a resposta foi não)

Sem CHECK constraints rígidos (regra é validada no front via Zod) para não engessar.

---

## 2. Configuração no painel admin

**Arquivo:** `src/pages/admin/Restaurant.tsx`

Adicionar nova seção **"Talheres"** dentro de Informações (perto de Tempos de Entrega/Retirada), com:
- Switch **"Perguntar sobre talheres no checkout"** → controla `cutlery_enabled`
- Switch (visível só se o anterior estiver ligado) **"Permitir que o cliente escolha a quantidade"** → controla `cutlery_ask_quantity`
- Texto explicativo curto: *"Quando ativada, uma pergunta aparece no fim do checkout para pedidos de delivery e retirada. Não aparece em consumo no local."*

---

## 3. Checkout — campo novo

**Arquivo:** `src/pages/Checkout.tsx`

### Schema (Zod)
Adicionar nos schemas `deliverySchema` e `pickupSchema` (não no `dineInSchema` — não faz sentido perguntar talheres na mesa):
```ts
cutlery_requested: z.boolean().optional(),
cutlery_quantity: z.coerce.number().int().min(1).max(20).optional(),
```

### UI
Logo acima do campo "Observações" (linha 1283), renderizar **só se `restaurant.cutlery_enabled === true` e `!isDineIn`**:

- Card pequeno com ícone `UtensilsCrossed` e título **"Talheres"**
- RadioGroup: ⦿ Sim, preciso · ⦾ Não, obrigado
- Se respondeu Sim **e** `restaurant.cutlery_ask_quantity === true`: aparece um stepper compacto (− 1 +) limitado entre 1 e 20, default 1
- Mensagem auxiliar: *"Ajuda o restaurante a preparar o pedido sem desperdício."*

Default do RadioGroup: nenhuma opção marcada (deixa explícito que é uma escolha do cliente — evita "consentimento implícito").

### Submit
Em `orderData` (linha 514+), passar:
```ts
cutlery_requested: isDineIn ? null : (values.cutlery_requested ?? null),
cutlery_quantity: values.cutlery_requested && restaurant.cutlery_ask_quantity 
  ? (values.cutlery_quantity || 1) 
  : null,
```

---

## 4. Exibição em todos os pontos de visualização do pedido

A informação de talheres precisa aparecer em **todos os lugares** onde o restaurante vê o pedido, senão o garçom/cozinha não sabe. Vou reaproveitar o padrão visual do campo `notes` que já é renderizado nesses lugares:

| Local | Arquivo | O que mostrar |
|---|---|---|
| Comprovante térmico (impressão 80mm) | `src/lib/print-receipt.ts` (linha 109) | Linha "🍴 Talheres: 3" ou "🍴 Sem talheres" |
| Card do KDS / cozinha | `src/components/kitchen/KitchenOrderCard.tsx` (linha 201) | Badge no rodapé com ícone `UtensilsCrossed` |
| Detalhe do pedido (admin Pedidos) | `src/pages/admin/Pedidos.tsx` | Linha extra na seção "Observações do cliente" |
| Mensagem WhatsApp de confirmação | `src/lib/whatsapp-order-messages.ts` | Linha "🍴 Talheres: Sim (3)" |
| Acompanhamento do cliente (Order Tracking) | `src/pages/OrderTracking.tsx` | Linha discreta no resumo |
| Tipos | `src/components/kitchen/KitchenOrderCard.tsx` interface, etc. | adicionar `cutlery_requested` e `cutlery_quantity` |

Em todos os pontos: só mostrar se `cutlery_requested !== null` (pedidos antigos não exibem nada).

---

## 5. Memória do projeto

Adicionar `mem://funcionalidades/talheres-no-checkout.md` documentando:
- Configuração em 2 níveis (perguntar / pedir quantidade)
- Aparece só em delivery e retirada (não em dine_in)
- Default ativo, com escolha do cliente sem default selecionado
- Renderizado em comprovante, KDS, admin, WhatsApp, tracking

---

## Decisões a confirmar (opcional)

Tudo acima é o caminho recomendado. Se quiser ajustar algo antes de eu implementar, me diga — senão sigo com esse plano.

1. **Mostrar talheres em consumo no local (`dine_in`)?** Recomendação: **não** (cliente já está no salão, garçom traz talher por padrão). Posso mudar se quiser.
2. **Default do toggle no admin para restaurantes existentes:** ativo (já perguntando). Posso deixar inativo se preferir migração mais conservadora.
3. **Limite máximo de talheres:** 20 (suficiente pra pedidos grandes; impede abuso/erro de digitação).