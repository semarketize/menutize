import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";

type SuperDashboardExportData = {
  periodLabel: string;
  comparisonLabel: string;
  currentLabel: string;
  previousLabel: string;
  totalRestaurants: number;
  activeRestaurants: number;
  ordersPeriod: number;
  revenuePeriod: number;
  previousPeriodOrders: number;
  previousPeriodRevenue: number;
  averageTicket: number;
  growthRate: number | null;
  chartData: Array<{ date: string; total: number; orders: number }>;
};

const fmtCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtNumber = (value: number) => value.toLocaleString("pt-BR");

const buildFilename = (suffix: "csv" | "pdf") =>
  `superdashboard-${format(new Date(), "yyyy-MM-dd_HHmm")}.${suffix}`;

export function exportSuperDashboardCSV(data: SuperDashboardExportData) {
  const summaryRows = [
    ["Período selecionado", data.periodLabel],
    ["Comparativo", data.comparisonLabel],
    ["Restaurantes ativos", fmtNumber(data.activeRestaurants)],
    ["Restaurantes na base", fmtNumber(data.totalRestaurants)],
    ["Pedidos no período", fmtNumber(data.ordersPeriod)],
    ["GMV no período", fmtCurrency(data.revenuePeriod)],
    ["Pedidos no período anterior", fmtNumber(data.previousPeriodOrders)],
    ["GMV no período anterior", fmtCurrency(data.previousPeriodRevenue)],
    ["Ticket médio", fmtCurrency(data.averageTicket)],
    ["Crescimento", data.growthRate == null ? "N/D" : `${data.growthRate >= 0 ? "+" : ""}${data.growthRate.toFixed(1)}%`],
  ];

  const chartRows = data.chartData.map((point) => [
    point.date,
    fmtCurrency(point.total),
    fmtNumber(point.orders),
  ]);

  const csvContent = [
    ["KPIs do SuperDashboard"],
    ...summaryRows,
    [],
    ["Série do gráfico"],
    ["Data", "GMV", "Pedidos"],
    ...chartRows,
  ]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([`\uFEFF${csvContent}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildFilename("csv");
  link.click();
  URL.revokeObjectURL(url);
}

export function exportSuperDashboardPDF(data: SuperDashboardExportData) {
  const doc = new jsPDF();
  const growth = data.growthRate == null ? "N/D" : `${data.growthRate >= 0 ? "+" : ""}${data.growthRate.toFixed(1)}%`;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SuperDashboard Executivo", 14, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(data.periodLabel, 14, 25);
  doc.text(data.comparisonLabel, 14, 31);

  autoTable(doc, {
    startY: 38,
    head: [["Indicador", "Valor"]],
    body: [
      ["Restaurantes ativos", fmtNumber(data.activeRestaurants)],
      ["Restaurantes na base", fmtNumber(data.totalRestaurants)],
      ["Pedidos no período", fmtNumber(data.ordersPeriod)],
      ["GMV no período", fmtCurrency(data.revenuePeriod)],
      ["Pedidos no período anterior", fmtNumber(data.previousPeriodOrders)],
      ["GMV no período anterior", fmtCurrency(data.previousPeriodRevenue)],
      ["Ticket médio", fmtCurrency(data.averageTicket)],
      ["Crescimento", growth],
    ],
    theme: "grid",
    headStyles: { fillColor: [59, 130, 246], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });

  autoTable(doc, {
    startY: (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ? ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10) : 110,
    head: [["Data", "GMV", "Pedidos"]],
    body: data.chartData.map((point) => [point.date, fmtCurrency(point.total), fmtNumber(point.orders)]),
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    margin: { left: 14, right: 14 },
  });

  doc.save(buildFilename("pdf"));
}

export type { SuperDashboardExportData };