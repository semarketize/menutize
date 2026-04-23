
Objetivo: criar o webhook oficial de produção da Pagar.me para o projeto e alinhar o checkout PIX white-label para usar esse fluxo com atualização automática de status.

1. O que já existe hoje
- O projeto já tem estrutura de pagamentos online por restaurante:
  - `restaurant_payment_settings`
  - `restaurant_payment_recipients`
  - `payment_transactions`
  - view pública `restaurant_payment_public`
- O checkout já decide entre online e offline com fallback quando a configuração não está aprovada.
- As telas públicas de PIX e cartão existem, mas hoje ainda estão acopladas ao fluxo antigo de Mercado Pago:
  - `src/pages/PixPayment.tsx`
  - `src/pages/CardPayment.tsx`
  - `src/pages/Checkout.tsx`
- Hoje não existe uma Edge Function de webhook da Pagar.me no repositório. Só existe webhook de Mercado Pago.

2. O que será implementado
- Criar a função de backend `pagarme-webhook`.
- Criar a função de backend de consulta/sincronização de status para PIX da Pagar.me.
- Adaptar a criação do PIX para salvar:
  - ID externo da cobrança/transação
  - QR code
  - código copia e cola
  - expiração
  - provider = `pagarme`
- Atualizar a tela `PixPayment` para consumir os campos/status da Pagar.me.
- Garantir atualização automática por 2 caminhos:
  - webhook oficial da Pagar.me
  - polling de contingência na tela enquanto estiver `awaiting_payment`
- Manter fallback offline quando o restaurante não estiver aprovado ou com pagamento online desativado.

3. URL oficial do webhook de produção
Depois da criação da função, a URL única de produção a cadastrar na Pagar.me será:

`https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/pagarme-webhook`

Essa será a URL central para todos os eventos necessários do fluxo de cobrança.

4. Como ficará a configuração da Pagar.me
Na tela de criação do webhook da imagem anexada, a configuração recomendada será:

- Webhook: ativado
- Nome: `marketize-pagarme-production`
- URL: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/pagarme-webhook`
- Método: `POST`
- Formato: `JSON`
- Ambiente: produção
- Assinatura/secret do webhook: gerar e copiar para salvar como secret do projeto
- Estratégia: usar um único webhook oficial para todos os eventos relevantes de cobrança

5. Eventos que serão selecionados
Para evitar dúvida e garantir cobertura, o webhook será preparado para receber muitos eventos, mas processará com foco nos que alteram o estado financeiro do pedido.

Selecionar no painel da Pagar.me todos os eventos relacionados a:
- orders
- charges
- transactions
- payments
- pix

Prioridade de processamento no backend:
- pagamento criado
- pagamento pendente
- pagamento processando
- pagamento pago
- pagamento falhou
- pagamento cancelado
- pagamento expirado
- pagamento estornado/reembolsado
- chargeback, se disponível no conjunto de eventos

Regra de implementação:
- o backend aceitará eventos extras sem quebrar
- eventos irrelevantes serão apenas logados e ignorados
- o estado final do pedido será atualizado só quando o evento for compatível com o pagamento daquele pedido

6. Mapeamento de status no sistema
O webhook fará o mapeamento entre status da Pagar.me e status internos do projeto.

Exemplo de destino interno:
- pendente/processando -> `awaiting_payment`
- pago -> `paid`
- falhou -> `failed`
- cancelado -> `cancelled` ou `failed` conforme o fluxo já usado no app
- expirado -> `expired`
- reembolsado -> `refunded`
- chargeback -> `chargeback`

Também atualizará timestamps e colunas relacionadas em `orders`, como:
- `paid_at`
- `payment_failed_at`
- `payment_cancelled_at`
- `payment_refunded_at`
- `payment_chargeback_at`

E gravará histórico técnico em:
- `payment_webhooks_log`
- `payment_transactions`

7. Segurança e validação
A implementação do webhook vai incluir:
- validação da assinatura da Pagar.me
- rejeição de payload inválido
- log técnico de tentativas
- proteção contra processamento duplicado por `event_id`/IDs externos
- atualização idempotente do pedido
- correlação por `order_id`/ID externo salvo na criação do PIX

8. Secrets necessários
Para a integração completa da Pagar.me, o projeto precisará destes secrets de runtime:
- `PAGARME_SECRET_KEY`
- `PAGARME_PUBLIC_KEY` se o checkout/cartão exigir no frontend
- `PAGARME_ACCOUNT_ID` se for necessário em chamadas da conta
- `PAGARME_WEBHOOK_SECRET`

Como hoje eles não existem no projeto, a implementação incluirá o pedido seguro desses secrets antes de ativar o fluxo.

9. Ajustes de frontend
Arquivos a ajustar:
- `src/pages/Checkout.tsx`
- `src/pages/PixPayment.tsx`
- possivelmente `src/pages/CardPayment.tsx`
- hooks/utilitários de pagamento Pagar.me

Mudanças principais:
- ao escolher PIX online, o checkout criará a cobrança da Pagar.me
- o pedido será salvo com provider `pagarme`
- a tela PIX exibirá QR code e copia e cola vindos da Pagar.me
- a tela ficará acompanhando o status automaticamente
- quando pago, redirecionará para acompanhamento do pedido
- se a configuração do restaurante não estiver aprovada, o app continuará usando pagamento offline

10. Passo a passo final que você usará na Pagar.me
Depois que eu implementar e publicar o backend, o cadastro ficará assim:

- Acesse Webhooks na Pagar.me
- Clique em criar/adicionar webhook
- Nome: `marketize-pagarme-production`
- URL de destino:
  `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/pagarme-webhook`
- Método: `POST`
- Formato: `JSON`
- Ative o webhook
- Marque os eventos de orders/charges/transactions/payments/pix
- Salve
- Copie o secret/token de assinatura gerado
- Me informe ou cadastre esse secret no projeto para validação do webhook

11. QA que será feito após implementar
- testar criação de PIX
- validar QR code exibido
- validar copia e cola
- confirmar atualização automática por polling
- confirmar atualização automática por webhook
- validar redirecionamento para pedido pago
- validar expiração/falha
- validar que restaurantes não aprovados continuam em fallback offline

12. Detalhes técnicos
- Nova função: `supabase/functions/pagarme-webhook/index.ts`
- Possível nova função: `supabase/functions/pagarme-check-payment/index.ts`
- Provável migration complementar para campos/índices de rastreio específicos da Pagar.me, se necessário
- Não será alterado `src/integrations/supabase/client.ts`
- O fluxo seguirá provider-agnostic, mas com Pagar.me como implementação ativa desta fase

Resultado esperado
- 1 webhook oficial de produção
- 1 URL definitiva para cadastro na Pagar.me
- PIX white-label com QR code + copia e cola
- atualização automática até pagamento
- fallback offline preservado
- logs e segurança adequados para produção
