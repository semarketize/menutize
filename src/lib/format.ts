const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUMBER_2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function safeNumber(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** "R$ 1.234,56" — sempre 2 casas decimais. Aceita number, string ou nulo. */
export function formatBRL(value: unknown): string {
  return BRL.format(safeNumber(value));
}

/** Moeda compacta para cards/dashboards. R$ 1,2 mil / R$ 1,5 mi / R$ 2,3 bi */
export function formatCompactBRL(value: unknown): string {
  const n = safeNumber(value);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}R$ ${(abs / 1_000_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
  if (abs >= 1_000_000) return `${sign}R$ ${(abs / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (abs >= 10_000) return `${sign}R$ ${(abs / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return formatBRL(n);
}

/** "1.234,56" (decimais configuráveis, padrão 2). */
export function formatNumber(value: unknown, decimals = 2): string {
  if (decimals === 2) return NUMBER_2.format(safeNumber(value));
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(safeNumber(value));
}

/** Inteiro com separador: "1.234". */
export function formatInt(value: unknown): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Math.round(safeNumber(value)));
}

/** "12,50%" (decimais configuráveis, padrão 2). Recebe valor já em %, NÃO em fração (1.5 → 1,50%). */
export function formatPercent(value: unknown, decimals = 2): string {
  return `${formatNumber(value, decimals)}%`;
}

/** Telefone BR a partir de qualquer string. "(11) 99999-9999" / "(11) 9999-9999" / "(11) 9" parcial. */
export function formatPhoneBR(value: string | null | undefined): string {
  const digits = (value || "").replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Converte string formatada (R$ 1.234,56) em número 1234.56. */
export function parseBRLToNumber(value: string | null | undefined): number {
  if (!value) return 0;
  // Remove tudo que não for dígito
  const onlyDigits = String(value).replace(/\D/g, "");
  if (!onlyDigits) return 0;
  // Trata como centavos (estilo banco)
  return Number(onlyDigits) / 100;
}

/** Converte número (123.45) para string com 2 casas no formato BR ("123,45"), sem prefixo de moeda. */
export function formatNumberPlain(value: unknown): string {
  return formatNumber(value, 2);
}