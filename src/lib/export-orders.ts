import { format } from "date-fns";

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
  counter: "Balcão",
};

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Pronto",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  cash: "Dinheiro",
  other: "Outro",
};

export function exportOrdersCSV(orders: any[]) {
  const headers = [
    "Número",
    "Data",
    "Hora",
    "Tipo",
    "Status",
    "Cliente",
    "Telefone",
    "Mesa",
    "Itens",
    "Subtotal",
    "Taxa Entrega",
    "Total",
    "Pagamento",
    "Observações",
  ];

  const rows = orders.map((o) => {
    const items = (o.items as any[]) || [];
    const itemsStr = items.map((i: any) => `${i.quantity}x ${i.name}`).join("; ");
    return [
      `#${o.order_number}`,
      format(new Date(o.created_at), "dd/MM/yyyy"),
      format(new Date(o.created_at), "HH:mm"),
      orderTypeLabels[o.order_type] || o.order_type,
      statusLabels[o.status] || o.status,
      o.customer_name || "",
      o.customer_phone || "",
      o.table_number || "",
      itemsStr,
      Number(o.subtotal).toFixed(2).replace(".", ","),
      Number(o.delivery_fee || 0).toFixed(2).replace(".", ","),
      Number(o.total_amount).toFixed(2).replace(".", ","),
      paymentLabels[o.payment_method] || o.payment_method || "",
      o.notes || "",
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const BOM = "\uFEFF";
  const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pedidos_${format(new Date(), "yyyy-MM-dd_HHmm")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
