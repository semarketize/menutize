

# Funcionalidades Faltantes — Prioridade de Implementacao

Baseado na analise do Cardapio Web, estas sao as funcionalidades que faltam no seu sistema, ordenadas por impacto e viabilidade:

## Prioridade 1 — Alto impacto, viavel agora

### 1. Agendamento de Pedidos
O cliente escolhe data e horario para receber o pedido no checkout. O admin configura dias/horarios disponiveis e intervalo entre agendamentos.
- **Onde:** Checkout.tsx (campo de data/hora), Orders.tsx (coluna de agendamento), Restaurant.tsx (config de slots)
- **Banco:** Colunas `scheduled_date` e `scheduled_time` na tabela `orders`; config `scheduling_config` na tabela `restaurants`

### 2. Recuperador de Carrinho Abandonado
Detectar quando o cliente adiciona itens e sai sem finalizar. Enviar WhatsApp automatico apos X minutos.
- **Onde:** Nova tabela `abandoned_carts` (phone, items, created_at), nova automacao tipo `abandoned_cart` no CRM
- **Logica:** No Checkout, ao preencher telefone, salvar carrinho no banco. Se pedido nao for criado em X min, marcar como abandonado. No admin, automacao dispara WhatsApp

### 3. KDS (Kitchen Display System)
Tela dedicada para a cozinha mostrando pedidos em fila, organizados por tempo de espera, com botoes para marcar como "preparando" e "pronto".
- **Onde:** Nova pagina `/admin/kds`, usa Realtime para atualizar em tempo real
- **UI:** Cards de pedidos em colunas (Pendente → Preparando → Pronto), cronometro, alertas visuais

### 4. Controle de Fiado
Registrar vendas fiadas por cliente, com saldo devedor, historico de pagamentos parciais e alerta de divida.
- **Onde:** Nova tabela `customer_tabs` (phone, balance, restaurant_id), nova aba no CRM ou pagina dedicada
- **Logica:** Ao fechar pedido no PDV, opcao "Fiado" como metodo de pagamento. Registra divida, permite pagamento parcial

## Prioridade 2 — Importante, mas mais complexo

### 5. Gestao de Entregadores
Cadastro de entregadores, atribuicao de pedidos, status de entrega em tempo real.
- **Onde:** Nova tabela `delivery_drivers`, nova pagina `/admin/drivers`
- **Logica:** Ao marcar pedido como "saiu para entrega", selecionar entregador. Rastreamento basico via status

### 6. Pagamento Online (Pix/Cartao)
Integrar gateway de pagamento para o cliente pagar direto no checkout.
- **Implementacao:** Usar Lovable Payments (Stripe) para processar pagamentos no checkout
- **Complexidade:** Media-alta, requer configuracao de webhooks e fluxo de confirmacao

### 7. Emissao de Nota Fiscal
Integracao com API de NF-e/NFC-e para emitir notas automaticamente.
- **Complexidade:** Alta — requer integracao com certificado digital e API de emissao (ex: Nuvem Fiscal, Focus NF-e)
- **Recomendacao:** Implementar como integracao futura via Edge Function

## Recomendacao

Sugiro comecarmos pela **Prioridade 1** (Agendamento, Recuperador de Carrinho, KDS e Fiado), que sao as funcionalidades mais impactantes e totalmente viaveis de implementar agora. Qual dessas voce quer que eu implemente primeiro?

