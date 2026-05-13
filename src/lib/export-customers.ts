import { format } from "date-fns";
import { CRMCustomer } from "@/hooks/useCRM";
import { downloadWorkbook, jsonToRows } from "./xlsx-helper";

export async function exportCustomersCSV(customers: CRMCustomer[], restaurantName: string) {
  const rows = customers.map(c => ({
    Nome: c.name,
    Telefone: c.phone,
    "Total Pedidos": c.totalOrders,
    "Total Gasto": c.totalSpent,
    "Ticket Médio": c.avgTicket,
    "Primeiro Pedido": c.firstOrder ? format(new Date(c.firstOrder), "dd/MM/yyyy") : "",
    "Último Pedido": c.lastOrder ? format(new Date(c.lastOrder), "dd/MM/yyyy") : "",
    Status: c.status === "new" ? "Novo" : c.status === "active" ? "Ativo" : "Inativo",
    "Tipos de Pedido": c.orderTypes.join(", "),
    "Produtos Favoritos": c.favoriteProducts.map(p => `${p.name} (${p.count}x)`).join(", "),
  }));
  await downloadWorkbook(
    [
      {
        name: "Clientes",
        rows: jsonToRows(rows),
        cols: [
          { wch: 25 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
          { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 20 }, { wch: 40 },
        ],
      },
    ],
    `clientes-${restaurantName.toLowerCase().replace(/\s/g, "-")}-${format(new Date(), "yyyy-MM-dd")}.xlsx`,
  );
}
