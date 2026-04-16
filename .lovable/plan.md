

## Plano: Corrigir geração de PIX

### Causa raiz
1. **Asaas exige CPF** para cobrança PIX (mensagem clara no log: *"Para criar esta cobrança é necessário preencher o CPF ou CNPJ do cliente"*).
2. Carrinho é limpo cedo demais → ao falhar, o cliente vê "carrinho vazio".

### Mudanças

**1. Adicionar campo CPF no Checkout (quando PIX selecionado)**
- Novo campo no schema `deliverySchema` e `pickupSchema`: `customer_cpf` (opcional por padrão, **obrigatório só quando `payment_method === "pix"`**)
- Validação de formato (11 dígitos) com máscara automática (`maskCPF` em `src/lib/masks.ts`)
- Renderizar input "CPF (necessário para gerar PIX)" condicionalmente quando o método PIX for escolhido
- Persistir CPF no `customer_data_${restaurantId}` do localStorage para auto-preencher próximas compras
- Salvar CPF também no pedido (coluna nova `customer_cpf` em `orders` — migração SQL)

**2. Enviar CPF para a Edge Function**
- `Checkout.tsx`: ao chamar `asaas-create-pix-payment`, incluir `customer_cpf: values.customer_cpf`
- A função já trata o campo (`onlyDigits(body.customer_cpf)` na linha 78), só precisa receber

**3. Corrigir fluxo de "carrinho vazio"**
- Mover `clearCart()` para **depois** da geração bem-sucedida do PIX (ou após o `navigate`)
- No fluxo PIX: só limpar quando PIX for criado com sucesso e navegação iniciada
- No fluxo não-PIX: limpar antes do `navigate(/pedido/...)` como hoje

**4. Melhorar tratamento de erro da Edge Function**
- Mostrar mensagem amigável no toast: traduzir erros conhecidos do Asaas (ex: "CPF inválido", "Valor mínimo R$ 5", etc.)
- Manter o pedido criado em status `pending` + `payment_status: failed` quando PIX falhar, para o admin decidir
- Retornar `success: false` com `error` estruturado (a função já faz isso na linha 158, só melhorar a mensagem)

**5. Validação extra na Edge Function**
- Validar que `customer_cpf` veio (11 ou 14 dígitos) antes de chamar Asaas; retornar 400 com mensagem clara se faltar
- Garantir que mesmo em sandbox o CPF é enviado

### Arquivos afetados
- `src/lib/masks.ts` — adicionar `maskCPF`
- `src/pages/Checkout.tsx` — campo CPF condicional, ajustar `clearCart`, mandar CPF
- `supabase/functions/asaas-create-pix-payment/index.ts` — validação obrigatória de CPF, mensagens melhores
- Migração SQL — adicionar `customer_cpf text` em `orders` (opcional, para histórico)

### Resultado esperado
- Cliente seleciona PIX → aparece campo CPF → preenche → clica finalizar → tela de QR Code abre normalmente
- Se Asaas recusar (ex: CPF inválido), toast claro + carrinho preservado para corrigir e tentar de novo
- Sem mais "carrinho vazio" piscando

