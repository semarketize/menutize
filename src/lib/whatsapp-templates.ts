// Templates inteligentes de WhatsApp para mudanças de status do pedido.
// Cada status tem uma mensagem própria, calorosa, com emoji, contexto e CTA.
// Usado em:
//  - src/pages/admin/Orders.tsx (envio automático ao avançar status)
//  - src/components/admin/AutomationDialog.tsx (preview/edição do template)

export const STATUS_MESSAGE_TEMPLATES: Record<string, string> = {
  confirmed:
    "Olá {nome}! ✅ Seu pedido *#{numero_pedido}* foi *confirmado* e já entrou na fila de produção.\n\n" +
    "📋 *Itens:*\n{itens_pedido}\n\n" +
    "💰 *Total:* {valor_total}{endereco_entrega}\n\n" +
    "⏱️ *Tempo estimado:* {tempo_estimado}\n" +
    "🔗 Acompanhe em tempo real: {link_rastreamento}\n\n" +
    "Qualquer dúvida é só chamar por aqui. 😊",

  preparing:
    "Olá {nome}! 👨‍🍳 Boa notícia — começamos a preparar o seu pedido *#{numero_pedido}* agora!\n\n" +
    "Estamos caprichando no seu {ultimo_produto}. Em breve estará pronto. 🔥\n\n" +
    "🔗 Acompanhe: {link_rastreamento}",

  ready:
    "Olá {nome}! 🎉 Seu pedido *#{numero_pedido}* está *pronto*!\n\n" +
    "📦 Pode vir buscar quando quiser — estamos te esperando.\n" +
    "🔗 Detalhes: {link_rastreamento}",

  out_for_delivery:
    "Olá {nome}! 🛵 Seu pedido *#{numero_pedido}* *saiu para entrega*!\n\n" +
    "Em breve chega aí. Deixe o telefone à mão caso o entregador precise ligar.\n\n" +
    "💰 *Total:* {valor_total}{endereco_entrega}\n" +
    "🔗 Acompanhe: {link_rastreamento}",

  delivered:
    "Olá {nome}! ✅ Seu pedido *#{numero_pedido}* foi *entregue*. Bom apetite! 🍽️\n\n" +
    "Se puder, deixe sua avaliação — leva só 10 segundos e nos ajuda muito:\n" +
    "{link_rastreamento}\n\n" +
    "Obrigado pela preferência! 💚",

  cancelled:
    "Olá {nome}. Infelizmente seu pedido *#{numero_pedido}* foi *cancelado*.\n\n" +
    "Se houve algum problema, é só responder aqui que resolvemos juntos. 🤝",

  pending:
    "Olá {nome}! ⏳ Recebemos seu pedido *#{numero_pedido}* e ele está aguardando confirmação.\n" +
    "Em instantes te avisamos. 🙌",
};

export const POST_ORDER_DEFAULT_TEMPLATE =
  "Olá {nome}! ✅ Recebemos seu pedido *#{numero_pedido}* com sucesso!\n\n" +
  "📋 *Itens:*\n{itens_pedido}\n\n" +
  "💰 *Total:* {valor_total}{endereco_entrega}\n\n" +
  "⏱️ *Tempo estimado:* {tempo_estimado}\n" +
  "🔗 Acompanhe seu pedido: {link_rastreamento}\n\n" +
  "Se precisar de algo, estamos por aqui. 😊";

// Template "fallback" usado quando o admin abre o dialog de automação status_update.
// Mostra todas as variáveis para o admin entender o que pode personalizar.
export const STATUS_UPDATE_DEFAULT_TEMPLATE =
  "Olá {nome}! 📦 Atualização do seu pedido *#{numero_pedido}*: *{status_pedido}*\n\n" +
  "💰 *Total:* {valor_total}{endereco_entrega}\n" +
  "⏱️ *Tempo estimado:* {tempo_estimado}\n\n" +
  "🔗 Acompanhe em tempo real: {link_rastreamento}";

// Templates padrão para os novos eventos de pagamento.
export const PIX_GENERATED_DEFAULT_TEMPLATE =
  "Olá {nome}! 💚 Seu pedido *#{numero_pedido}* na {nome_restaurante} está reservado.\n\n" +
  "💰 *Total:* {valor_total}\n" +
  "⏱️ *Validade do PIX:* {validade_pix}\n\n" +
  "📲 Pague pelo app do seu banco usando o código abaixo:\n\n" +
  "`{codigo_pix}`\n\n" +
  "🔗 Ou acompanhe e copie aqui: {link_pagamento}\n\n" +
  "Assim que cair, o pedido entra em produção. 🍳";

export const CARD_DECLINED_DEFAULT_TEMPLATE =
  "Oi {nome}! 😕 Sua compra de *{valor_total}* no pedido *#{numero_pedido}* não foi aprovada pela operadora do cartão.\n\n" +
  "Motivo: {motivo_recusa}\n\n" +
  "Você pode tentar novamente com outro cartão ou pagar via PIX (aprovação na hora):\n" +
  "👉 {link_pagamento}\n\n" +
  "Qualquer dúvida, é só responder aqui. 💚";

// Retorna o template apropriado para o status. Se o admin customizou o template
// (diferente do default), respeita o customizado. Caso contrário usa o template
// específico do status.
export function pickStatusMessageTemplate(
  status: string,
  customTemplate: string | null | undefined,
): string {
  const trimmed = (customTemplate || "").trim();
  // Se o admin customizou (diferente do default genérico) e usou alguma variável,
  // respeitamos o que ele escreveu.
  if (trimmed && trimmed !== STATUS_UPDATE_DEFAULT_TEMPLATE.trim()) {
    return trimmed;
  }
  return STATUS_MESSAGE_TEMPLATES[status] || STATUS_UPDATE_DEFAULT_TEMPLATE;
}

export function pickOrderAutomationTemplate(
  triggerType: "post_order" | "status_update" | "pix_generated" | "card_declined",
  status: string,
  customTemplate: string | null | undefined,
): string {
  const trimmed = (customTemplate || "").trim();

  if (triggerType === "post_order") {
    return trimmed || POST_ORDER_DEFAULT_TEMPLATE;
  }

  if (triggerType === "pix_generated") {
    return trimmed || PIX_GENERATED_DEFAULT_TEMPLATE;
  }

  if (triggerType === "card_declined") {
    return trimmed || CARD_DECLINED_DEFAULT_TEMPLATE;
  }

  return pickStatusMessageTemplate(status, customTemplate);
}
