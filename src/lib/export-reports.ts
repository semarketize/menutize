import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { downloadWorkbook, type SheetSpec } from "./xlsx-helper";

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
  dre?: {
    receitaBruta: number;
    cancelamentos: number;
    taxasEntrega: number;
    receitaLiquida: number;
    cmvIdeal: number;
    lucroBruto: number;
    margemBruta: number;
    despesasOperacionais: number;
    despesasPorCategoria: { label: string; value: number }[];
    retiradasCaixa: number;
    retiradasPorCategoria: { label: string; value: number }[];
    depositosCaixa: number;
    resultadoOperacional: number;
    margemOperacional: number;
  };
  cashFlowStatement?: {
    saldoInicial: number;
    vendasDinheiro: number;
    vendasPix: number;
    vendasCartaoCredito: number;
    vendasCartaoDebito: number;
    vendasOutros: number;
    totalVendas: number;
    depositos: number;
    retiradas: number;
    despesasOperacionais: number;
    despesasPorCategoria: { label: string; value: number }[];
    saldoFinal: number;
  };
  onlinePayments?: {
    summary: {
      totalGross: number;
      gatewayFees: number;
      platformFees: number;
      netReceived: number;
      refundedTotal: number;
      chargebackTotal: number;
      paidCount: number;
      refundedCount: number;
      chargebackCount: number;
      pendingCount: number;
      failedCount: number;
      totalCount: number;
    };
    byMethod: { label: string; count: number; total: number }[];
    transactions: {
      date: string;
      orderNumber: string;
      customer: string;
      method: string;
      provider: string;
      status: string;
      gross: number;
      gatewayFee: number;
      platformFee: number;
      net: number;
    }[];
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

  // DRE
  if (d.dre) {
    addTitle("Demonstração do Resultado (DRE)");
    const dreBody: string[][] = [
      ["RECEITA BRUTA DE VENDAS", `R$ ${fmtBRL(d.dre.receitaBruta)}`],
      [`(-) Cancelamentos`, `${d.dre.cancelamentos} pedidos`],
      [`(-) Taxas de Entrega`, `R$ ${fmtBRL(d.dre.taxasEntrega)}`],
      ["= RECEITA LÍQUIDA", `R$ ${fmtBRL(d.dre.receitaLiquida)}`],
    ];
    if (d.dre.cmvIdeal > 0) {
      dreBody.push(
        ["", ""],
        ["(-) CMV — Custo de Mercadoria Vendida", `R$ ${fmtBRL(d.dre.cmvIdeal)}`],
        ["= LUCRO BRUTO", `R$ ${fmtBRL(d.dre.lucroBruto)}`],
        ["Margem Bruta (%)", `${d.dre.margemBruta.toFixed(1)}%`],
      );
    }
    dreBody.push(
      ["", ""],
      ["DESPESAS OPERACIONAIS (Registradas)", `R$ ${fmtBRL(d.dre.despesasOperacionais)}`],
      ...d.dre.despesasPorCategoria.map(c => [`  ${c.label}`, `R$ ${fmtBRL(c.value)}`]),
      ["", ""],
      ["SAÍDAS DE CAIXA (Retiradas)", `R$ ${fmtBRL(d.dre.retiradasCaixa)}`],
      ...d.dre.retiradasPorCategoria.map(c => [`  ${c.label}`, `R$ ${fmtBRL(c.value)}`]),
    );
    if (d.dre.depositosCaixa > 0) {
      dreBody.push(["", ""], ["(+) OUTRAS RECEITAS (Depósitos)", `R$ ${fmtBRL(d.dre.depositosCaixa)}`]);
    }
    dreBody.push(
      ["", ""],
      ["= RESULTADO OPERACIONAL", `R$ ${fmtBRL(d.dre.resultadoOperacional)}`],
      ["Margem Operacional", `${d.dre.margemOperacional.toFixed(1)}%`],
    );
    autoTable(doc, {
      startY: y,
      head: [["Item", "Valor"]],
      body: dreBody,
      theme: "grid",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
      didParseCell: (data) => {
        const text = String(data.cell.raw || "");
        if (text.startsWith("=") || text === "RECEITA BRUTA DE VENDAS" || text.includes("DESPESAS") || text.includes("SAÍDAS") || text.includes("OUTRAS RECEITAS") || text.includes("CMV") || text.includes("LUCRO BRUTO")) {
          data.cell.styles.fontStyle = "bold";
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Cash Flow Statement
  if (d.cashFlowStatement) {
    addTitle("Fluxo de Caixa");
    const cfBody: string[][] = [
      ["SALDO INICIAL", `R$ ${fmtBRL(d.cashFlowStatement.saldoInicial)}`],
      ["", ""],
      ["(+) ENTRADAS OPERACIONAIS", ""],
      ["  Vendas em Dinheiro", `R$ ${fmtBRL(d.cashFlowStatement.vendasDinheiro)}`],
      ["  Vendas em PIX", `R$ ${fmtBRL(d.cashFlowStatement.vendasPix)}`],
      ["  Vendas em Cartão Crédito", `R$ ${fmtBRL(d.cashFlowStatement.vendasCartaoCredito)}`],
      ["  Vendas em Cartão Débito", `R$ ${fmtBRL(d.cashFlowStatement.vendasCartaoDebito)}`],
    ];
    if (d.cashFlowStatement.vendasOutros > 0) {
      cfBody.push(["  Vendas em Outros", `R$ ${fmtBRL(d.cashFlowStatement.vendasOutros)}`]);
    }
    cfBody.push(["  Total de Vendas", `R$ ${fmtBRL(d.cashFlowStatement.totalVendas)}`]);
    if (d.cashFlowStatement.depositos > 0) {
      cfBody.push(["", ""], ["(+) DEPÓSITOS MANUAIS", `R$ ${fmtBRL(d.cashFlowStatement.depositos)}`]);
    }
    if (d.cashFlowStatement.retiradas > 0) {
      cfBody.push(["", ""], ["(-) SAÍDAS / RETIRADAS", `R$ ${fmtBRL(d.cashFlowStatement.retiradas)}`]);
    }
    if (d.cashFlowStatement.despesasOperacionais > 0) {
      cfBody.push(["", ""], ["(-) DESPESAS OPERACIONAIS", `R$ ${fmtBRL(d.cashFlowStatement.despesasOperacionais)}`]);
      d.cashFlowStatement.despesasPorCategoria.forEach(c => {
        cfBody.push([`  ${c.label}`, `R$ ${fmtBRL(c.value)}`]);
      });
    }
    cfBody.push(["", ""], ["= SALDO FINAL", `R$ ${fmtBRL(d.cashFlowStatement.saldoFinal)}`]);
    autoTable(doc, {
      startY: y,
      head: [["Item", "Valor"]],
      body: cfBody,
      theme: "grid",
      headStyles: { fillColor: [34, 197, 94], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
      didParseCell: (data) => {
        const text = String(data.cell.raw || "");
        if (text.startsWith("=") || text.startsWith("SALDO") || text.startsWith("(+)") || text.startsWith("(-)") || text === "Total de Vendas") {
          data.cell.styles.fontStyle = "bold";
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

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

  // Cash flow (limited)
  if (d.cashFlow.length > 0) {
    addTitle("Fluxo de Caixa Detalhado (últimas 50)");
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
  }

  // Online payments
  if (d.onlinePayments) {
    const op = d.onlinePayments;
    doc.addPage();
    y = 15;
    addTitle("Pagamentos Online");
    autoTable(doc, {
      startY: y,
      head: [["Indicador", "Valor"]],
      body: [
        ["Total bruto recebido", `R$ ${fmtBRL(op.summary.totalGross)}`],
        ["(-) Taxas do gateway", `R$ ${fmtBRL(op.summary.gatewayFees)}`],
        ["(-) Taxa da plataforma", `R$ ${fmtBRL(op.summary.platformFees)}`],
        ["= Valor líquido recebido", `R$ ${fmtBRL(op.summary.netReceived)}`],
        ["", ""],
        ["Estornos (valor)", `R$ ${fmtBRL(op.summary.refundedTotal)}`],
        ["Chargebacks (valor)", `R$ ${fmtBRL(op.summary.chargebackTotal)}`],
        ["", ""],
        ["Transações pagas", String(op.summary.paidCount)],
        ["Transações estornadas", String(op.summary.refundedCount)],
        ["Transações com chargeback", String(op.summary.chargebackCount)],
        ["Transações pendentes", String(op.summary.pendingCount)],
        ["Transações com falha", String(op.summary.failedCount)],
        ["Total de transações", String(op.summary.totalCount)],
      ],
      theme: "grid",
      headStyles: { fillColor: [99, 102, 241], fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 8;

    if (op.byMethod.length > 0) {
      addTitle("Por método (online)");
      autoTable(doc, {
        startY: y,
        head: [["Método", "Transações", "Total (R$)"]],
        body: op.byMethod.map((m) => [m.label, String(m.count), fmtBRL(m.total)]),
        theme: "striped",
        headStyles: { fillColor: [99, 102, 241], fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        margin: { left: 14, right: 14 },
      });
      y = (doc as any).lastAutoTable.finalY + 8;
    }

    if (op.transactions.length > 0) {
      addTitle(`Transações (${op.transactions.length})`);
      autoTable(doc, {
        startY: y,
        head: [["Data", "Pedido", "Cliente", "Método", "Status", "Bruto", "Taxas", "Líquido"]],
        body: op.transactions.slice(0, 500).map((t) => [
          t.date,
          t.orderNumber,
          t.customer,
          t.method,
          t.status,
          fmtBRL(t.gross),
          fmtBRL(t.gatewayFee + t.platformFee),
          fmtBRL(t.net),
        ]),
        theme: "striped",
        headStyles: { fillColor: [99, 102, 241], fontSize: 7 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 },
      });
    }
  }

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

  // DRE sheet
  if (d.dre) {
    const dreRows: any[][] = [
      ["DRE - Demonstração do Resultado"],
      ["Período", d.periodLabel],
      [],
      ["Item", "Valor (R$)"],
      ["RECEITA BRUTA DE VENDAS", d.dre.receitaBruta],
      ["(-) Cancelamentos", `${d.dre.cancelamentos} pedidos`],
      ["(-) Taxas de Entrega", d.dre.taxasEntrega],
      ["= RECEITA LÍQUIDA", d.dre.receitaLiquida],
    ];
    if (d.dre.cmvIdeal > 0) {
      dreRows.push(
        [],
        ["(-) CMV — Custo de Mercadoria Vendida", d.dre.cmvIdeal],
        ["= LUCRO BRUTO", d.dre.lucroBruto],
        ["Margem Bruta (%)", d.dre.margemBruta],
      );
    }
    dreRows.push(
      [],
      ["DESPESAS OPERACIONAIS (Registradas)", d.dre.despesasOperacionais],
      ...d.dre.despesasPorCategoria.map(c => [`  ${c.label}`, c.value]),
      [],
      ["SAÍDAS DE CAIXA (Retiradas)", d.dre.retiradasCaixa],
      ...d.dre.retiradasPorCategoria.map(c => [`  ${c.label}`, c.value]),
    );
    if (d.dre.depositosCaixa > 0) {
      dreRows.push([], ["(+) OUTRAS RECEITAS (Depósitos)", d.dre.depositosCaixa]);
    }
    dreRows.push(
      [],
      ["= RESULTADO OPERACIONAL", d.dre.resultadoOperacional],
      ["Margem Operacional (%)", d.dre.margemOperacional],
    );
    const wsDRE = XLSX.utils.aoa_to_sheet(dreRows);
    wsDRE["!cols"] = [{ wch: 35 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsDRE, "DRE");
  }

  // Cash Flow Statement sheet
  if (d.cashFlowStatement) {
    const cfRows: any[][] = [
      ["Fluxo de Caixa"],
      ["Período", d.periodLabel],
      [],
      ["Item", "Valor (R$)"],
      ["SALDO INICIAL", d.cashFlowStatement.saldoInicial],
      [],
      ["(+) ENTRADAS OPERACIONAIS", ""],
      ["  Vendas em Dinheiro", d.cashFlowStatement.vendasDinheiro],
      ["  Vendas em PIX", d.cashFlowStatement.vendasPix],
      ["  Vendas em Cartão Crédito", d.cashFlowStatement.vendasCartaoCredito],
      ["  Vendas em Cartão Débito", d.cashFlowStatement.vendasCartaoDebito],
    ];
    if (d.cashFlowStatement.vendasOutros > 0) {
      cfRows.push(["  Vendas em Outros", d.cashFlowStatement.vendasOutros]);
    }
    cfRows.push(["  Total de Vendas", d.cashFlowStatement.totalVendas]);
    if (d.cashFlowStatement.depositos > 0) {
      cfRows.push([], ["(+) DEPÓSITOS MANUAIS", d.cashFlowStatement.depositos]);
    }
    if (d.cashFlowStatement.retiradas > 0) {
      cfRows.push([], ["(-) SAÍDAS / RETIRADAS", d.cashFlowStatement.retiradas]);
    }
    if (d.cashFlowStatement.despesasOperacionais > 0) {
      cfRows.push([], ["(-) DESPESAS OPERACIONAIS", d.cashFlowStatement.despesasOperacionais]);
      d.cashFlowStatement.despesasPorCategoria.forEach(c => {
        cfRows.push([`  ${c.label}`, c.value]);
      });
    }
    cfRows.push([], ["= SALDO FINAL", d.cashFlowStatement.saldoFinal]);
    const wsCF = XLSX.utils.aoa_to_sheet(cfRows);
    wsCF["!cols"] = [{ wch: 35 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsCF, "Fluxo Caixa");
  }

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

  // Cash flow detail
  if (d.cashFlow.length > 0) {
    const flowData = [["Data", "Tipo", "Categoria", "Valor (R$)", "Descrição"], ...d.cashFlow.map((f) => [f.date, f.type, f.category, f.amount, f.description])];
    const wsFlow = XLSX.utils.aoa_to_sheet(flowData);
    wsFlow["!cols"] = [{ wch: 18 }, { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, wsFlow, "Fluxo Detalhado");
  }

  // Online payments
  if (d.onlinePayments) {
    const op = d.onlinePayments;
    const rows: any[][] = [
      ["Pagamentos Online"],
      ["Período", d.periodLabel],
      [],
      ["Resumo", "Valor"],
      ["Total bruto recebido", op.summary.totalGross],
      ["(-) Taxas do gateway", op.summary.gatewayFees],
      ["(-) Taxa da plataforma", op.summary.platformFees],
      ["= Valor líquido recebido", op.summary.netReceived],
      [],
      ["Estornos (valor)", op.summary.refundedTotal],
      ["Chargebacks (valor)", op.summary.chargebackTotal],
      [],
      ["Transações pagas", op.summary.paidCount],
      ["Transações estornadas", op.summary.refundedCount],
      ["Transações com chargeback", op.summary.chargebackCount],
      ["Transações pendentes", op.summary.pendingCount],
      ["Transações com falha", op.summary.failedCount],
      ["Total de transações", op.summary.totalCount],
    ];
    if (op.byMethod.length > 0) {
      rows.push([], ["Por método", "Transações", "Total (R$)"]);
      op.byMethod.forEach((m) => rows.push([m.label, m.count, m.total]));
    }
    if (op.transactions.length > 0) {
      rows.push(
        [],
        ["Transações"],
        ["Data", "Pedido", "Cliente", "Método", "Provedor", "Status", "Bruto (R$)", "Taxa Gateway (R$)", "Taxa Plataforma (R$)", "Líquido (R$)"],
      );
      op.transactions.forEach((t) => rows.push([
        t.date, t.orderNumber, t.customer, t.method, t.provider, t.status,
        t.gross, t.gatewayFee, t.platformFee, t.net,
      ]));
    }
    const wsOnline = XLSX.utils.aoa_to_sheet(rows);
    wsOnline["!cols"] = [
      { wch: 18 }, { wch: 12 }, { wch: 24 }, { wch: 14 }, { wch: 12 },
      { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsOnline, "Pagamentos online");
  }

  XLSX.writeFile(wb, `relatorio-financeiro-${format(new Date(), "yyyy-MM-dd")}.xlsx`);
}
