---
name: Automações de Pagamento
description: 3 automações padrão para o ciclo PIX/cartão (lembrete, recuperação de carrinho, recusa) com mensagens em duas partes e link de pagamento
type: feature
---
- **PIX em 2 mensagens**: ao gerar PIX, envia (1) intro com valor + link e (2) o código copia-e-cola puro, para o cliente copiar com 1 toque. Idempotency keys separados.
- **`pix_pending_reminder`** (cron `*/5 * * * *`): após N minutos (default 5), reenvia lembrete + código para PIX ainda não pagos e não expirados. Edge: `pix-pending-reminder-cron`.
- **`payment_link_recovery`** (cron `*/10 * * * *`): para `abandoned_carts.recovered=false` com idade ≥ N min (default 30), envia link `/menu/<slug>?recover=<cart_id>`. O `CartRecoveryHandler` no MenuLayout popula o carrinho automaticamente. Edge: `cart-recovery-cron`.
- **`payment_failed_recovery`**: aparece no painel para o dono ver/editar; o disparo real continua via webhook Pagar.me (`buildCardRefusedMessage`).
- Variável nova `{link_pagamento}` disponível no AutomationDialog.
- Todas seguem padrão `is_default: true`: ativas por padrão, switch travado, mensagem editável.
