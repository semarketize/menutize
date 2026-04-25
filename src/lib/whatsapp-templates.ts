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
  triggerType: "post_order" | "status_update",
  status: string,
  customTemplate: string | null | undefined,
): string {
  if (triggerType === "post_order") {
    const trimmed = (customTemplate || "").trim();
    return trimmed || POST_ORDER_DEFAULT_TEMPLATE;
  }

  return pickStatusMessageTemplate(status, customTemplate);
}
