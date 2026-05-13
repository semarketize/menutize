import ExcelJS from "exceljs";

export type SheetSpec = {
  name: string;
  rows: any[][];
  cols?: { wch: number }[];
};

export async function downloadWorkbook(sheets: SheetSpec[], filename: string) {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    if (s.cols) ws.columns = s.cols.map((c) => ({ width: c.wch }));
    for (const row of s.rows) ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function jsonToRows(rows: Record<string, any>[]): any[][] {
  if (rows.length === 0) return [];
  const headers = Object.keys(rows[0]);
  return [headers, ...rows.map((r) => headers.map((h) => r[h]))];
}