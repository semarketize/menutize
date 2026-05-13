import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const esc = (v: unknown): string =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
};

interface OrderData {
  order_number: number;
  display_number?: number | null;
  created_at: string;
  order_type: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  table_number?: string | null;
  delivery_address?: string | null;
  items: any[];
  subtotal: number;
  delivery_fee?: number | null;
  total_amount: number;
  notes?: string | null;
  payment_method?: string | null;
  cutlery_requested?: boolean | null;
  cutlery_quantity?: number | null;
}

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  cash: "Dinheiro",
  other: "Outro",
};

export function printReceipt(order: OrderData, restaurantName?: string) {
  const items = order.items || [];
  const w = window.open("", "_blank", "width=320,height=700");
  if (!w) return;

  const itemsHtml = items
    .map(
      (i: any) =>
        `<tr>
          <td style="text-align:left">${esc(i.quantity)}x ${esc(i.name)}${
          i.options?.length
            ? `<br><small style="color:#666">${esc(i.options.map((o: any) => o.name).join(", "))}</small>`
            : ""
        }</td>
          <td style="text-align:right;white-space:nowrap">${fmt(
            (i.price + (i.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0)) * i.quantity
          )}</td>
        </tr>`
    )
    .join("");

  w.document.write(`<!DOCTYPE html>
<html><head><title>Comanda #${esc(order.display_number ?? order.order_number)}</title>
<style>
  @page { margin: 0; size: 80mm auto; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; font-size: 12px; width: 80mm; padding: 4mm; color: #000; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .divider { border-top: 1px dashed #000; margin: 6px 0; }
  .title { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
  .order-num { font-size: 22px; font-weight: bold; letter-spacing: 2px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 2px 0; vertical-align: top; font-size: 12px; }
  .total-row td { font-size: 14px; font-weight: bold; padding-top: 4px; }
  .info { font-size: 11px; }
  .info span { display: block; margin: 1px 0; }
  .footer { font-size: 10px; color: #666; margin-top: 8px; }
</style>
</head><body>
  <div class="center">
    ${restaurantName ? `<div class="title">${esc(restaurantName)}</div>` : ""}
    <div class="order-num">#${esc(order.display_number ?? order.order_number)}</div>
    <div style="font-size:11px;margin:2px 0">${format(new Date(order.created_at), "dd/MM/yyyy HH:mm")}</div>
    <div style="font-size:13px;font-weight:bold;margin:4px 0;padding:2px 8px;border:1px solid #000;display:inline-block">
      ${esc(orderTypeLabels[order.order_type] || order.order_type)}
      ${order.table_number ? ` · Mesa ${esc(order.table_number)}` : ""}
    </div>
  </div>
  
  <div class="divider"></div>
  
  <div class="info">
    ${order.customer_name ? `<span><b>Cliente:</b> ${esc(order.customer_name)}</span>` : ""}
    ${order.customer_phone ? `<span><b>Tel:</b> ${esc(order.customer_phone)}</span>` : ""}
    ${order.delivery_address ? `<span><b>Endereço:</b> ${esc(order.delivery_address)}</span>` : ""}
    ${order.payment_method ? `<span><b>Pagamento:</b> ${esc(paymentLabels[order.payment_method] || order.payment_method)}</span>` : ""}
  </div>
  
  ${order.customer_name || order.customer_phone || order.delivery_address ? '<div class="divider"></div>' : ""}
  
  <table>
    ${itemsHtml}
  </table>
  
  <div class="divider"></div>
  
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">${fmt(Number(order.subtotal))}</td></tr>
    ${order.delivery_fee && order.delivery_fee > 0 ? `<tr><td>Taxa entrega</td><td style="text-align:right">${fmt(Number(order.delivery_fee))}</td></tr>` : ""}
    <tr class="total-row"><td>TOTAL</td><td style="text-align:right">${fmt(Number(order.total_amount))}</td></tr>
  </table>
  
  ${order.notes ? `<div class="divider"></div><div class="info"><b>Obs:</b> ${esc(order.notes)}</div>` : ""}
  ${
    typeof order.cutlery_requested === "boolean"
      ? `<div class="divider"></div><div class="info"><b>Talheres:</b> ${
          order.cutlery_requested
            ? `Sim${order.cutlery_quantity ? ` (${order.cutlery_quantity})` : ""}`
            : "Não"
        }</div>`
      : ""
  }
  
  <div class="divider"></div>
  <div class="center footer">Obrigado pela preferência!</div>
</body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 250);
}
