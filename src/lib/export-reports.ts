import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { format } from "date-fns";

interface ExportData {
  restaurantName: string;
  periodLabel: string;
  summary: {
    totalRevenue: number;
    netRevenue: number;
    avgTicket: number;
    totalOrders: number;
    cancelledCount: number;
    cancelledRate: number;
    conversionRate: number;
    ordersPerDay: number;
    totalDeliveryFees: number;
  };
  dailySales: { date: string; total: number; count: number }[];
  orderTypeBreakdown: { label: string; count: number; total: number; percentage: number }[];
  paymentBreakdown: { label: string; count: number; total: number; percentage: number }[];
  productRanking: { name: string; quantity: number; revenue: number; revenueShare: number }[];
  weekdayData: { day: string; count: number; total: number; avgTicket: number }[];
  hourlyData: { label: string; count: number; total: number }[];
  shifts: { operator: string; openedAt: string; closedAt: string | null; opening: number; expected: number; closing: number | null; diff: number | null; status: string }[];
  cashFlow: { date: string; type: string; amount: number; category: string; description: string }[];
  cashSummary: { totalEntries: number; totalExits: number; salesTotal: number; deposits: number; withdrawals: number };
  dre: {
    receitaBruta: number;
    cancelamentos: number;
    taxaCancelamento: number;
    taxasEntrega: number;
    receitaLiquida: number;
    totalExpenses: number;
    expensesByCategory: [string, number][];
    resultado: number;
    margemOperacional: number;
  };
  cashFlowStatement: {
    vendasDinheiro: number;
    vendasPix: number;
    vendasCartaoCredito: number;
    vendasCartaoDebito: number;
    vendasOutros: number;
    totalVendas: number;
    manualDeposits: number;
    manualWithdrawals: number;
    depositsByCategory: [string, number][];
    withdrawalsByCategory: [string, number][];
    totalOpening: number;
    saldoFinal: number;
  };
}

const fmtBRL = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function exportReportsPDF(d: ExportData) {
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  let y = 15;

  const addTitle = (text: string) => {
    if (y > 260) { doc.addPage(); y = 15; }
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 40, 40);
    doc.text(text, 14, y);
    y += 8;
  };

  const addSubtitle = (text: string) => {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    doc.text(text, 14, y);
    y += 5;
  };

  // Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 30, 30);
  doc.text("Relatório Financeiro", 14, y);
  y += 7;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text(d.restaurantName, 14, y);
  y += 5;
  doc.text(d.periodLabel, 14, y);
  y += 3;
  doc.setDrawColor(200, 200, 200);
  doc.line(14, y, pw - 14, y);
  y += 8;

  // Summary
  addTitle("Resumo Financeiro");
  autoTable(doc, {
    startY: y,
    head: [["Indicador", "Valor"]],
    body: [
      ["Faturamento Bruto", `R$ ${fmtBRL(d.summary.totalRevenue)}`],
      ["Faturamento Líquido", `R$ ${fmtBRL(d.summary.netRevenue)}`],
      ["Taxas de Entrega", `R$ ${fmtBRL(d.summary.totalDeliveryFees)}`],
      ["Ticket Médio", `R$ ${fmtBRL(d.summary.avgTicket)}`],
      ["Total de Pedidos", String(d.summary.totalOrders)],
      ["Cancelados", `${d.summary.cancelledCount} (${d.summary.cancelledRate.toFixed(1)}%)`],
      ["Taxa de Conversão", `${d.summary.conversionRate.toFixed(1)}%`],
      ["Pedidos/Dia", d.summary.ordersPerDay.toFixed(1)],
    ],
    theme: "grid",
    headStyles: { fillColor: [59, 130, 246], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Daily sales
  if (d.dailySales.length > 0) {
    addTitle("Evolução Diária");
    autoTable(doc, {
      startY: y,
      head: [["Data", "Vendas (R$)", "Pedidos"]],
      body: d.dailySales.map((s) => [s.date, fmtBRL(s.total), String(s.count)]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Order type
  if (d.orderTypeBreakdown.length > 0) {
    addTitle("Vendas por Canal");
    autoTable(doc, {
      startY: y,
      head: [["Canal", "Pedidos", "Total (R$)", "%"]],
      body: d.orderTypeBreakdown.map((o) => [o.label, String(o.count), fmtBRL(o.total), `${o.percentage.toFixed(1)}%`]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Payment
  if (d.paymentBreakdown.length > 0) {
    addTitle("Métodos de Pagamento");
    autoTable(doc, {
      startY: y,
      head: [["Método", "Pedidos", "Total (R$)", "%"]],
      body: d.paymentBreakdown.map((p) => [p.label, String(p.count), fmtBRL(p.total), `${p.percentage.toFixed(1)}%`]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Product ranking
  if (d.productRanking.length > 0) {
    addTitle("Top 10 Produtos");
    autoTable(doc, {
      startY: y,
      head: [["#", "Produto", "Qtd", "Receita (R$)", "%"]],
      body: d.productRanking.map((p, i) => [String(i + 1), p.name, String(p.quantity), fmtBRL(p.revenue), `${p.revenueShare.toFixed(1)}%`]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Weekday
  if (d.weekdayData.some((w) => w.count > 0)) {
    addTitle("Resumo por Dia da Semana");
    autoTable(doc, {
      startY: y,
      head: [["Dia", "Pedidos", "Receita (R$)", "Ticket Médio (R$)"]],
      body: d.weekdayData.map((w) => [w.day, String(w.count), fmtBRL(w.total), fmtBRL(w.avgTicket)]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Hourly
  if (d.hourlyData.some((h) => h.count > 0)) {
    addTitle("Análise por Horário");
    autoTable(doc, {
      startY: y,
      head: [["Faixa", "Pedidos", "Receita (R$)"]],
      body: d.hourlyData.map((h) => [h.label, String(h.count), fmtBRL(h.total)]),
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Cash summary
  addTitle("Resumo do Caixa");
  autoTable(doc, {
    startY: y,
    head: [["Indicador", "Valor"]],
    body: [
      ["Total de Vendas", `R$ ${fmtBRL(d.cashSummary.salesTotal)}`],
      ["Depósitos Manuais", `R$ ${fmtBRL(d.cashSummary.deposits)}`],
      ["Total Entradas", `R$ ${fmtBRL(d.cashSummary.totalEntries)}`],
      ["Total Saídas", `R$ ${fmtBRL(d.cashSummary.withdrawals)}`],
      ["Saldo", `R$ ${fmtBRL(d.cashSummary.totalEntries - d.cashSummary.totalExits)}`],
    ],
    theme: "grid",
    headStyles: { fillColor: [34, 197, 94], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Shifts
  if (d.shifts.length > 0) {
    addTitle("Turnos");
    autoTable(doc, {
      startY: y,
      head: [["Operador", "Abertura", "Fechamento", "Abertura (R$)", "Esperado (R$)", "Fechamento (R$)", "Diferença", "Status"]],
      body: d.shifts.map((s) => [
        s.operator, s.openedAt, s.closedAt || "—",
        fmtBRL(s.opening), fmtBRL(s.expected),
        s.closing !== null ? fmtBRL(s.closing) : "—",
        s.diff !== null ? fmtBRL(s.diff) : "—",
        s.status,
      ]),
      theme: "striped",
      headStyles: { fillColor: [34, 197, 94], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Cash flow entries (limited)
  if (d.cashFlow.length > 0) {
    addTitle("Movimentações de Caixa (últimas 50)");
    autoTable(doc, {
      startY: y,
      head: [["Data", "Tipo", "Categoria", "Valor (R$)", "Descrição"]],
      body: d.cashFlow.slice(0, 50).map((f) => [f.date, f.type, f.category, fmtBRL(f.amount), f.description]),
      theme: "striped",
      headStyles: { fillColor: [34, 197, 94], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: 14, right: 14 },
      columnStyles: { 4: { cellWidth: 50 } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // DRE
  addTitle("DRE - Demonstração do Resultado");
  const dreRows: string[][] = [
    ["RECEITA BRUTA DE VENDAS", `R$ ${fmtBRL(d.dre.receitaBruta)}`],
    ["(-) Cancelamentos", `${d.dre.cancelamentos} pedidos (${d.dre.taxaCancelamento.toFixed(1)}%)`],
    ["(-) Taxas de Entrega", `R$ ${fmtBRL(d.dre.taxasEntrega)}`],
    ["= RECEITA LÍQUIDA", `R$ ${fmtBRL(d.dre.receitaLiquida)}`],
  ];
  d.dre.expensesByCategory.forEach(([cat, total]) => {
    dreRows.push([`  (-) ${cat}`, `R$ ${fmtBRL(total)}`]);
  });
  dreRows.push(
    ["(-) TOTAL DESPESAS OPERACIONAIS", `R$ ${fmtBRL(d.dre.totalExpenses)}`],
    ["= RESULTADO OPERACIONAL", `R$ ${fmtBRL(d.dre.resultado)}`],
    ["Margem Operacional", `${d.dre.margemOperacional.toFixed(1)}%`],
  );
  autoTable(doc, {
    startY: y,
    head: [["Item", "Valor"]],
    body: dreRows,
    theme: "grid",
    headStyles: { fillColor: [139, 92, 246], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      const text = String(data.cell.raw || "");
      if (text.startsWith("=") || text.startsWith("RECEITA BRUTA") || text.includes("TOTAL DESPESAS") || text.includes("RESULTADO")) {
        data.cell.styles.fontStyle = "bold";
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Cash Flow Statement
  addTitle("Fluxo de Caixa - Demonstrativo");
  const cfsRows: string[][] = [
    ["Saldo Inicial (Abertura Caixas)", `R$ ${fmtBRL(d.cashFlowStatement.totalOpening)}`],
    ["(+) Vendas - Dinheiro", `R$ ${fmtBRL(d.cashFlowStatement.vendasDinheiro)}`],
    ["(+) Vendas - PIX", `R$ ${fmtBRL(d.cashFlowStatement.vendasPix)}`],
    ["(+) Vendas - Cartão Crédito", `R$ ${fmtBRL(d.cashFlowStatement.vendasCartaoCredito)}`],
    ["(+) Vendas - Cartão Débito", `R$ ${fmtBRL(d.cashFlowStatement.vendasCartaoDebito)}`],
    ["(+) Vendas - Outros", `R$ ${fmtBRL(d.cashFlowStatement.vendasOutros)}`],
    ["= TOTAL VENDAS", `R$ ${fmtBRL(d.cashFlowStatement.totalVendas)}`],
  ];
  d.cashFlowStatement.depositsByCategory.forEach(([cat, total]) => {
    cfsRows.push([`(+) Depósito: ${cat}`, `R$ ${fmtBRL(total)}`]);
  });
  cfsRows.push(["= TOTAL DEPÓSITOS", `R$ ${fmtBRL(d.cashFlowStatement.manualDeposits)}`]);
  d.cashFlowStatement.withdrawalsByCategory.forEach(([cat, total]) => {
    cfsRows.push([`(-) Saída: ${cat}`, `R$ ${fmtBRL(total)}`]);
  });
  cfsRows.push(
    ["= TOTAL SAÍDAS", `R$ ${fmtBRL(d.cashFlowStatement.manualWithdrawals)}`],
    ["= SALDO FINAL", `R$ ${fmtBRL(d.cashFlowStatement.saldoFinal)}`],
  );
  autoTable(doc, {
    startY: y,
    head: [["Item", "Valor"]],
    body: cfsRows,
    theme: "grid",
    headStyles: { fillColor: [139, 92, 246], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      const text = String(data.cell.raw || "");
      if (text.startsWith("=") || text.startsWith("Saldo Inicial")) {
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(160, 160, 160);
    doc.text(`Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")} — Página ${i}/${pageCount}`, 14, doc.internal.pageSize.getHeight() - 8);
  }

  doc.save(`relatorio-financeiro-${format(new Date(), "yyyy-MM-dd")}.pdf`);
}

export function exportReportsExcel(d: ExportData) {
  const wb = XLSX.utils.book_new();

  // Summary sheet
  const summaryData = [
    ["Relatório Financeiro", d.restaurantName],
    ["Período", d.periodLabel],
    [],
    ["Indicador", "Valor"],
    ["Faturamento Bruto", d.summary.totalRevenue],
    ["Faturamento Líquido", d.summary.netRevenue],
    ["Taxas de Entrega", d.summary.totalDeliveryFees],
    ["Ticket Médio", d.summary.avgTicket],
    ["Total de Pedidos", d.summary.totalOrders],
    ["Cancelados", d.summary.cancelledCount],
    ["Taxa Cancelamento (%)", d.summary.cancelledRate],
    ["Taxa de Conversão (%)", d.summary.conversionRate],
    ["Pedidos/Dia", d.summary.ordersPerDay],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary["!cols"] = [{ wch: 25 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumo");

  // Daily sales
  if (d.dailySales.length > 0) {
    const dailyData = [["Data", "Vendas (R$)", "Pedidos"], ...d.dailySales.map((s) => [s.date, s.total, s.count])];
    const wsDaily = XLSX.utils.aoa_to_sheet(dailyData);
    wsDaily["!cols"] = [{ wch: 12 }, { wch: 15 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, wsDaily, "Vendas Diárias");
  }

  // By channel
  if (d.orderTypeBreakdown.length > 0) {
    const chData = [["Canal", "Pedidos", "Total (R$)", "%"], ...d.orderTypeBreakdown.map((o) => [o.label, o.count, o.total, o.percentage])];
    const wsCh = XLSX.utils.aoa_to_sheet(chData);
    wsCh["!cols"] = [{ wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, wsCh, "Por Canal");
  }

  // Payment
  if (d.paymentBreakdown.length > 0) {
    const payData = [["Método", "Pedidos", "Total (R$)", "%"], ...d.paymentBreakdown.map((p) => [p.label, p.count, p.total, p.percentage])];
    const wsPay = XLSX.utils.aoa_to_sheet(payData);
    wsPay["!cols"] = [{ wch: 18 }, { wch: 10 }, { wch: 15 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, wsPay, "Pagamentos");
  }

  // Products
  if (d.productRanking.length > 0) {
    const prodData = [["#", "Produto", "Qtd", "Receita (R$)", "%"], ...d.productRanking.map((p, i) => [i + 1, p.name, p.quantity, p.revenue, p.revenueShare])];
    const wsProd = XLSX.utils.aoa_to_sheet(prodData);
    wsProd["!cols"] = [{ wch: 4 }, { wch: 30 }, { wch: 8 }, { wch: 15 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, wsProd, "Produtos");
  }

  // Weekday
  if (d.weekdayData.some((w) => w.count > 0)) {
    const wdData = [["Dia", "Pedidos", "Receita (R$)", "Ticket Médio (R$)"], ...d.weekdayData.map((w) => [w.day, w.count, w.total, w.avgTicket])];
    const wsWd = XLSX.utils.aoa_to_sheet(wdData);
    wsWd["!cols"] = [{ wch: 8 }, { wch: 10 }, { wch: 15 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsWd, "Dia da Semana");
  }

  // Hourly
  if (d.hourlyData.some((h) => h.count > 0)) {
    const hrData = [["Faixa", "Pedidos", "Receita (R$)"], ...d.hourlyData.map((h) => [h.label, h.count, h.total])];
    const wsHr = XLSX.utils.aoa_to_sheet(hrData);
    wsHr["!cols"] = [{ wch: 12 }, { wch: 10 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(wb, wsHr, "Por Horário");
  }

  // Cash summary + shifts
  const cashData: any[][] = [
    ["Resumo do Caixa"],
    ["Vendas", d.cashSummary.salesTotal],
    ["Depósitos", d.cashSummary.deposits],
    ["Total Entradas", d.cashSummary.totalEntries],
    ["Saídas", d.cashSummary.withdrawals],
    ["Saldo", d.cashSummary.totalEntries - d.cashSummary.totalExits],
    [],
    ["Turnos"],
    ["Operador", "Abertura", "Fechamento", "Abertura (R$)", "Esperado (R$)", "Fechamento (R$)", "Diferença", "Status"],
    ...d.shifts.map((s) => [s.operator, s.openedAt, s.closedAt || "—", s.opening, s.expected, s.closing ?? "—", s.diff ?? "—", s.status]),
  ];
  const wsCash = XLSX.utils.aoa_to_sheet(cashData);
  wsCash["!cols"] = [{ wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsCash, "Caixa");

  // Cash flow entries
  if (d.cashFlow.length > 0) {
    const flowData = [["Data", "Tipo", "Categoria", "Valor (R$)", "Descrição"], ...d.cashFlow.map((f) => [f.date, f.type, f.category, f.amount, f.description])];
    const wsFlow = XLSX.utils.aoa_to_sheet(flowData);
    wsFlow["!cols"] = [{ wch: 18 }, { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, wsFlow, "Movimentações");
  }

  // DRE sheet
  const dreData: any[][] = [
    ["DRE - Demonstração do Resultado"],
    ["Período", d.periodLabel],
    [],
    ["Item", "Valor (R$)"],
    ["RECEITA BRUTA DE VENDAS", d.dre.receitaBruta],
    ["(-) Cancelamentos", 0],
    ["(-) Taxas de Entrega", -d.dre.taxasEntrega],
    ["= RECEITA LÍQUIDA", d.dre.receitaLiquida],
    [],
    ["DESPESAS OPERACIONAIS"],
  ];
  d.dre.expensesByCategory.forEach(([cat, total]) => {
    dreData.push([`  (-) ${cat}`, -total]);
  });
  dreData.push(
    ["(-) TOTAL DESPESAS", -d.dre.totalExpenses],
    [],
    ["= RESULTADO OPERACIONAL", d.dre.resultado],
    ["Margem Operacional (%)", d.dre.margemOperacional],
  );
  const wsDre = XLSX.utils.aoa_to_sheet(dreData);
  wsDre["!cols"] = [{ wch: 35 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsDre, "DRE");

  // Cash Flow Statement sheet
  const cfsData: any[][] = [
    ["Fluxo de Caixa - Demonstrativo"],
    ["Período", d.periodLabel],
    [],
    ["Item", "Valor (R$)"],
    ["Saldo Inicial (Abertura Caixas)", d.cashFlowStatement.totalOpening],
    [],
    ["ENTRADAS OPERACIONAIS"],
    ["  Vendas - Dinheiro", d.cashFlowStatement.vendasDinheiro],
    ["  Vendas - PIX", d.cashFlowStatement.vendasPix],
    ["  Vendas - Cartão Crédito", d.cashFlowStatement.vendasCartaoCredito],
    ["  Vendas - Cartão Débito", d.cashFlowStatement.vendasCartaoDebito],
    ["  Vendas - Outros", d.cashFlowStatement.vendasOutros],
    ["= TOTAL VENDAS", d.cashFlowStatement.totalVendas],
    [],
    ["DEPÓSITOS MANUAIS"],
  ];
  d.cashFlowStatement.depositsByCategory.forEach(([cat, total]) => {
    cfsData.push([`  ${cat}`, total]);
  });
  cfsData.push(["= TOTAL DEPÓSITOS", d.cashFlowStatement.manualDeposits], [], ["SAÍDAS MANUAIS"]);
  d.cashFlowStatement.withdrawalsByCategory.forEach(([cat, total]) => {
    cfsData.push([`  ${cat}`, total]);
  });
  cfsData.push(
    ["= TOTAL SAÍDAS", d.cashFlowStatement.manualWithdrawals],
    [],
    ["= SALDO FINAL", d.cashFlowStatement.saldoFinal],
  );
  const wsCfs = XLSX.utils.aoa_to_sheet(cfsData);
  wsCfs["!cols"] = [{ wch: 35 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsCfs, "Fluxo Caixa");

  XLSX.writeFile(wb, `relatorio-financeiro-${format(new Date(), "yyyy-MM-dd")}.xlsx`);
}
