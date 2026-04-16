

## Plano: Corrigir erro de valor mínimo PIX e melhorar mensagens

### Causa raiz
1. **Asaas exige valor mínimo de R$ 5,00 para PIX** — pedido de R$ 1,00 foi rejeitado
2. **Mensagem de erro chegou genérica** no frontend ("non-2xx status code") em vez da mensagem amigável que a Edge Function já gera
3. **Falta validação preventiva** no checkout — o cliente só descobre o problema depois de criar o pedido

### Mudanças

**1. Validação preventiva no Checkout (`src/pages/Checkout.tsx`)**
- Antes de chamar `asaas-create-pix-payment`, verificar se `total >= 5.00`
- Se valor < R$ 5,00 e PIX selecionado: mostrar toast claro *"Pedido mínimo para PIX é R$ 5,00. Adicione mais itens ou escolha outro método."* e **não criar o pedido**
- Considerar exibir aviso sutil ao lado da opção "PIX" no seletor de pagamento quando o total estiver abaixo de R$ 5

**2. Capturar mensagem real da Edge Function (`src/pages/Checkout.tsx`)**
- Quando `supabase.functions.invoke()` falha, o `error` contém a resposta com `error.context` ou similar; precisamos extrair o body da resposta (que tem `{ success: false, error: "mensagem amigável" }`) em vez de cair no fallback "non-2xx status code"
- Padrão correto: tentar `await error.context?.json?.()` ou usar `fetch` direto pra ter acesso ao body em caso de erro
- Mostrar a mensagem real no toast (ex: "Valor mínimo para PIX é R$ 5,00", "CPF inválido", etc.)

**3. Cancelar/limpar pedido quando PIX falha**
- Se o pedido foi criado mas a cobrança PIX falhou, marcar `payment_status: 'failed'` e `status: 'cancelled'` para não poluir o painel admin
- Ou então: criar o pedido **só depois** que a cobrança PIX for gerada com sucesso (mais limpo, evita pedidos órfãos)

**4. Reforçar mensagem amigável na Edge Function (`asaas-create-pix-payment`)**
- A função `friendlyAsaasError` já trata "valor mínimo", mas vou garantir o match (regex mais amplo: detectar "R$ 5,00", "menor que", etc.)
- Validar no início: se `order.total_amount < 5`, retornar 400 com mensagem clara antes mesmo de chamar Asaas

### Arquivos afetados
- `src/pages/Checkout.tsx` — validação preventiva + extração correta do erro da Edge Function
- `supabase/functions/asaas-create-pix-payment/index.ts` — validação de valor mínimo + ajuste no `friendlyAsaasError` + marcar pedido como cancelled em caso de falha
- (Opcional) `src/components/menu/CartSidebar.tsx` — exibir aviso "Mínimo R$ 5 para PIX" quando aplicável

### Resultado esperado
- Pedido R$ 1,00 + PIX → toast claro **antes** de criar o pedido: *"PIX exige pedido mínimo de R$ 5,00"*
- Outros erros do Asaas (CPF inválido, etc.) → mensagem específica, nunca mais "non-2xx status code"
- Sem pedidos órfãos com payment_status indefinido no admin

