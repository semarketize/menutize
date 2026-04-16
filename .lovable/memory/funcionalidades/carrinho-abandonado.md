---
name: Carrinho Abandonado
description: Salva carrinho quando cliente preenche telefone no checkout, marca como recuperado ao finalizar pedido
type: feature
---
- Tabela `abandoned_carts` com itens, telefone, status de recuperação
- Salva automaticamente no checkout ao digitar telefone (fire-and-forget)
- Marca como `recovered=true` quando pedido é finalizado com sucesso
- Tipo de automação `abandoned_cart` disponível no CRM para envio de WhatsApp
- Template padrão: lembrete com incentivo para finalizar
