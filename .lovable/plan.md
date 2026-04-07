## Melhorias no Checkout — Conversão + Visual + UX

### Resumo das melhorias

1. **Botão fixo "Finalizar Pedido"** no rodapé (sticky) — sempre visível
2. **Auto-preenchimento por telefone** — ao digitar o telefone, busca nome e endereço de pedidos anteriores
3. **API de CEP (ViaCEP)** — preenche rua, bairro e cidade automaticamente
4. **Endereço separado em campos** — rua, número, complemento, bairro (em vez de campo único)
5. **Redesign visual** — layout mais limpo, steps visuais, ícones nos métodos de pagamento

---

### Detalhes técnicos

#### 1. Botão fixo sticky no rodapé

- Remover o botão de dentro do form card
- Criar uma barra fixa `sticky bottom-0` com o total e o botão "Confirmar Pedido"
- Mostra o valor total ao lado do botão para reforçar a decisão
- O form continua usando `form.handleSubmit` via `form` ref

#### 2. Auto-preenchimento por telefone (pedidos anteriores)

- Após o usuário digitar o telefone completo (11 dígitos), fazer uma query na tabela `orders` buscando o último pedido desse `customer_phone` no mesmo `restaurant_id`
- Preencher automaticamente `customer_name`, campos de endereço e CEP
- Não requer nova tabela — usa dados existentes dos pedidos
- Mostrar um toast sutil "Dados preenchidos do seu último pedido"

#### 3. Integração com API ViaCEP

- Ao digitar CEP completo (8 dígitos), chamar `https://viacep.com.br/ws/{cep}/json/`
- Preencher automaticamente: rua (`logradouro`), bairro, cidade
- Focar automaticamente no campo "Número" após preenchimento
- API pública, sem necessidade de chave

#### 4. Separar campos de endereço

- **Migração no banco**: adicionar colunas `delivery_street`, `delivery_number`, `delivery_complement`, `delivery_neighborhood` na tabela `orders`
- Manter `delivery_address` existente como fallback (concatenar os campos ao salvar)
- Schema zod atualizado com campos separados
- Layout em grid: rua (full), número + complemento (lado a lado), bairro (full)

#### 5. Redesign visual

- Remover cards separados — usar seções com divisórias mais leves
- Adicionar ícones nos métodos de pagamento (PIX, cartão, dinheiro)
- Resumo do pedido em formato compacto com collapse/expand
- Background com gradiente sutil no topo

---

### Arquivos alterados

1. `src/pages/Checkout.tsx` — refatoração completa do layout e lógica
2. `src/lib/masks.ts` — manter como está
3. **Migração SQL** — adicionar colunas de endereço separadas na tabela `orders`

### Migração SQL necessária

```sql
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_street text,
  ADD COLUMN IF NOT EXISTS delivery_number text,
  ADD COLUMN IF NOT EXISTS delivery_complement text,
  ADD COLUMN IF NOT EXISTS delivery_neighborhood text;
```