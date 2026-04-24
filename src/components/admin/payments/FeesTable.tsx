import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { CurrencyInput } from "@/components/ui/currency-input";
import { formatBRL, formatPercent } from "@/lib/format";
import { AlertCircle, Calculator } from "lucide-react";

/**
 * Taxas oficiais Pagar.me e-Commerce — extraídas do extrato emitido em 23/04/2026
 * para o CNPJ 50.327.894/0001-05. Atualize aqui quando a Pagar.me reemitir o documento.
 */
export const PAGARME_FEES = {
  processingFixed: 0.55, // R$ por transação aprovada
  antifraudFixed: 0.44, // R$ por transação de crédito
  pix: { pct: 1.09 }, // %
  boleto: { fixed: 3.19 },
  card: {
    // % por bandeira/parcela conforme tabela do extrato
    avista: 3.19,
    parcelado_2_6: 4.49,
    parcelado_7_18: 4.99,
  },
  transferFixed: 3.67, // R$ por transferência (saque para conta bancária)
} as const;

function getCardPct(installments: number) {
  if (installments <= 1) return PAGARME_FEES.card.avista;
  if (installments <= 6) return PAGARME_FEES.card.parcelado_2_6;
  return PAGARME_FEES.card.parcelado_7_18;
}

interface FeesTableProps {
  platformPct?: number;
  platformFixed?: number;
  showExample?: boolean;
  showSimulator?: boolean;
}

export function FeesTable({ platformPct = 1.5, platformFixed = 0, showExample = true, showSimulator = false }: FeesTableProps) {
  const example = 100;
  const pagarmePixFee = +(example * (PAGARME_FEES.pix.pct / 100) + PAGARME_FEES.processingFixed).toFixed(2);
  const pagarmeCardFee = +(example * (PAGARME_FEES.card.avista / 100) + PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed).toFixed(2);
  const platformFee = +(example * (platformPct / 100) + platformFixed).toFixed(2);
  const merchantNetCard = +(example - pagarmeCardFee - platformFee).toFixed(2);
  const merchantNetPix = +(example - pagarmePixFee - platformFee).toFixed(2);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Tabela de taxas vigentes</CardTitle>
            <CardDescription>Tarifas oficiais Pagar.me e-Commerce (extrato 23/04/2026) + repasse Marketize.</CardDescription>
          </div>
          <Badge variant="outline">Pagar.me + Marketize</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">PIX</p>
            <p className="mt-1 font-medium tabular-nums">{formatPercent(PAGARME_FEES.pix.pct)} + {formatBRL(PAGARME_FEES.processingFixed)}</p>
            <p className="text-xs text-muted-foreground">Liquidação D+0 (mesmo dia)</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Cartão de crédito à vista</p>
            <p className="mt-1 font-medium tabular-nums">{formatPercent(PAGARME_FEES.card.avista)} + {formatBRL(PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed)}</p>
            <p className="text-xs text-muted-foreground">Visa, Master, Elo, Amex e Hipercard • D+30</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Cartão parcelado</p>
            <p className="mt-1 font-medium tabular-nums">{formatPercent(PAGARME_FEES.card.parcelado_2_6)} (2x–6x) • {formatPercent(PAGARME_FEES.card.parcelado_7_18)} (7x–18x)</p>
            <p className="text-xs text-muted-foreground">+ {formatBRL(PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed)} fixos por transação</p>
          </div>
          <div className="rounded-md border p-3 bg-primary/5 border-primary/20">
            <p className="text-xs text-muted-foreground">Taxa Marketize</p>
            <p className="mt-1 font-medium tabular-nums">
              {formatPercent(platformPct)}{platformFixed > 0 ? ` + ${formatBRL(platformFixed)}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">Repasse automático via split</p>
          </div>
        </div>

        <div className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground space-y-1">
          <p><strong className="text-foreground">Tarifas operacionais Pagar.me:</strong> {formatBRL(PAGARME_FEES.processingFixed)} processamento + {formatBRL(PAGARME_FEES.antifraudFixed)} antifraude (apenas crédito) + {formatBRL(PAGARME_FEES.transferFixed)} por transferência ao banco.</p>
          <p><strong className="text-foreground">Boleto:</strong> {formatBRL(PAGARME_FEES.boleto.fixed)} fixos por transação • liquidação em 2 dias úteis.</p>
        </div>

        {showExample && (
          <div className="rounded-md border bg-muted/30 p-3 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Exemplo em um pedido de {formatBRL(100)}</p>
            <div className="grid gap-2 md:grid-cols-2">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">PIX • valor líquido</span>
                <span className="font-medium tabular-nums">{formatBRL(merchantNetPix)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Cartão à vista • valor líquido</span>
                <span className="font-medium tabular-nums">{formatBRL(merchantNetCard)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Taxa Pagar.me PIX</span>
                <span className="tabular-nums">{formatBRL(pagarmePixFee)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Taxa Pagar.me cartão</span>
                <span className="tabular-nums">{formatBRL(pagarmeCardFee)}</span>
              </div>
              <div className="flex justify-between gap-3 md:col-span-2">
                <span className="text-muted-foreground">Taxa Marketize</span>
                <span className="tabular-nums">{formatBRL(platformFee)}</span>
              </div>
            </div>
          </div>
        )}

        {showSimulator && (
          <FeesSimulator platformPct={platformPct} platformFixed={platformFixed} />
        )}
      </CardContent>
    </Card>
  );
}

interface SimulatorProps {
  platformPct: number;
  platformFixed: number;
}

function FeesSimulator({ platformPct, platformFixed }: SimulatorProps) {
  const [amount, setAmount] = useState<number>(100);
  const [method, setMethod] = useState<"pix" | "card">("pix");
  const [installments, setInstallments] = useState<number>(1);

  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;

  const cardPct = getCardPct(installments);
  const gatewayPct = method === "pix" ? PAGARME_FEES.pix.pct : cardPct;
  const gatewayFixed =
    method === "pix"
      ? PAGARME_FEES.processingFixed
      : PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed;

  const gatewayFee = +(safeAmount * (gatewayPct / 100) + gatewayFixed).toFixed(2);
  const platformFee = +(safeAmount * (platformPct / 100) + platformFixed).toFixed(2);
  const totalFees = +(gatewayFee + platformFee).toFixed(2);
  const merchantNet = +(safeAmount - totalFees).toFixed(2);
  const effectivePct = safeAmount > 0 ? (totalFees / safeAmount) * 100 : 0;
  const isNegative = merchantNet < 0;

  return (
    <div className="rounded-md border-2 border-primary/30 bg-primary/5 p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Calculator className="h-4 w-4 text-primary" />
        <p className="text-sm font-semibold">Simulador antes de ativar o split</p>
      </div>
      <p className="text-xs text-muted-foreground -mt-2">
        Confirme exatamente quanto entra na sua conta antes de gerar cobranças reais. Cálculos baseados nas tarifas
        oficiais Pagar.me e na sua taxa Marketize atual.
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="sim-amount" className="text-xs">Valor do pedido</Label>
          <CurrencyInput id="sim-amount" value={amount} onChange={setAmount} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Meio de pagamento</Label>
          <Select value={method} onValueChange={(v) => setMethod(v as "pix" | "card")}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pix">PIX</SelectItem>
              <SelectItem value="card">Cartão de crédito</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Parcelas</Label>
          <Select
            value={String(installments)}
            onValueChange={(v) => setInstallments(Number(v))}
            disabled={method !== "card"}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                <SelectItem key={n} value={String(n)}>{n}x</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Separator />

      <div className="space-y-2">
        <Row label="Valor bruto da cobrança" value={formatBRL(safeAmount)} />
        <Row
          label={`Taxa Pagar.me ${method === "pix" ? "(PIX)" : `(cartão ${installments}x)`}`}
          sub={`${formatPercent(gatewayPct)} + ${formatBRL(gatewayFixed)}`}
          value={`− ${formatBRL(gatewayFee)}`}
          tone="muted"
        />
        <Row
          label="Taxa Marketize (split automático)"
          sub={`${formatPercent(platformPct)}${platformFixed > 0 ? ` + ${formatBRL(platformFixed)}` : ""}`}
          value={`− ${formatBRL(platformFee)}`}
          tone="muted"
        />
        <Separator />
        <div className={`flex items-baseline justify-between gap-3 rounded-md p-2 ${isNegative ? "bg-destructive/10" : "bg-background"}`}>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Você recebe (líquido)</p>
            <p className="text-xs text-muted-foreground">{formatPercent(effectivePct)} de taxa total efetiva</p>
          </div>
          <p className={`text-xl font-bold tabular-nums ${isNegative ? "text-destructive" : "text-foreground"}`}>
            {formatBRL(merchantNet)}
          </p>
        </div>
      </div>

      {isNegative && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>O valor do pedido é menor que as taxas combinadas. Ajuste o ticket mínimo antes de ativar o split.</p>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        * Valores calculados sobre as tarifas vigentes. A liquidação efetiva pode incluir {formatBRL(PAGARME_FEES.transferFixed)}
        {" "}adicional por transferência ao banco quando você fizer saque manual.
      </p>
    </div>
  );
}

function Row({ label, sub, value, tone }: { label: string; sub?: string; value: string; tone?: "muted" }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div>
        <p className="text-sm">{label}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
      <p className={`text-sm font-medium ${tone === "muted" ? "text-muted-foreground" : ""}`}>{value}</p>
    </div>
  );
}