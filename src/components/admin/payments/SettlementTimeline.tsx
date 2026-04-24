import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { formatBRL } from "@/lib/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  ArrowDownRight,
  Banknote,
  CalendarClock,
  CreditCard,
  QrCode,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PAGARME_FEES } from "./FeesTable";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const formatDate = (date: Date) => format(date, "dd/MM/yyyy", { locale: ptBR });
const formatDay = (date: Date) => format(date, "EEE • dd/MM", { locale: ptBR });

type EventRow = {
  icon: typeof QrCode;
  iconClass: string;
  method: string;
  badge: string;
  badgeClass: string;
  settlement: string;
  description: string;
  exampleSale: string;
  exampleCredit: string;
};

export function SettlementTimeline() {
  const today = new Date();

  const rows: EventRow[] = [
    {
      icon: QrCode,
      iconClass: "text-emerald-600",
      method: "PIX",
      badge: "D+0",
      badgeClass: "bg-emerald-500/10 text-emerald-700 border-emerald-200",
      settlement: "Mesmo dia (até 30 minutos após confirmação)",
      description: "Crédito disponível imediatamente após o pagamento confirmado.",
      exampleSale: formatDay(today),
      exampleCredit: formatDay(today),
    },
    {
      icon: CreditCard,
      method: "Cartão à vista",
      iconClass: "text-blue-600",
      badge: "D+30",
      badgeClass: "bg-blue-500/10 text-blue-700 border-blue-200",
      settlement: "30 dias corridos após a captura",
      description: "Padrão Pagar.me. Antecipação opcional pode ser ativada (taxa adicional).",
      exampleSale: formatDay(today),
      exampleCredit: formatDay(addDays(today, 30)),
    },
    {
      icon: CreditCard,
      method: "Cartão parcelado",
      iconClass: "text-blue-600",
      badge: "D+30 por parcela",
      badgeClass: "bg-blue-500/10 text-blue-700 border-blue-200",
      settlement: "Cada parcela liquida 30 dias após a data da fatura correspondente",
      description: "Em 3x: parcela 1 em D+30, parcela 2 em D+60, parcela 3 em D+90.",
      exampleSale: formatDay(today),
      exampleCredit: `${formatDay(addDays(today, 30))} → ${formatDay(addDays(today, 90))}`,
    },
    {
      icon: Banknote,
      method: "Boleto",
      iconClass: "text-amber-600",
      badge: "D+2 úteis",
      badgeClass: "bg-amber-500/10 text-amber-700 border-amber-200",
      settlement: "2 dias úteis após a compensação bancária",
      description: `Tarifa fixa de ${formatBRL(PAGARME_FEES.boleto.fixed)} por boleto compensado.`,
      exampleSale: formatDay(today),
      exampleCredit: formatDay(addDays(today, 4)),
    },
    {
      icon: ArrowDownRight,
      method: "Saque para banco",
      iconClass: "text-foreground",
      badge: "D+1 útil",
      badgeClass: "bg-muted text-muted-foreground border-border",
      settlement: "TED enviada no próximo dia útil após a solicitação",
      description: `Tarifa fixa de ${formatBRL(PAGARME_FEES.transferFixed)} por transferência ao banco vinculado.`,
      exampleSale: "Solicitação hoje",
      exampleCredit: formatDay(addDays(today, 1)),
    },
    {
      icon: RotateCcw,
      method: "Reembolso (estorno)",
      iconClass: "text-violet-600",
      badge: "Imediato → D+90",
      badgeClass: "bg-violet-500/10 text-violet-700 border-violet-200",
      settlement: "PIX: até 1h • Cartão: 1 a 90 dias (depende do banco emissor)",
      description: "Valor é debitado do seu saldo. Taxa Pagar.me e Marketize são devolvidas proporcionalmente.",
      exampleSale: formatDay(today),
      exampleCredit: `${formatDay(today)} (PIX) • até ${formatDay(addDays(today, 90))} (cartão)`,
    },
    {
      icon: ShieldAlert,
      method: "Chargeback (cartão)",
      iconClass: "text-destructive",
      badge: "Até 540 dias",
      badgeClass: "bg-red-500/10 text-red-700 border-red-200",
      settlement: "Cliente pode contestar em até 540 dias após a compra",
      description: "Valor é estornado do seu saldo. Você tem 7 dias para enviar provas e contestar.",
      exampleSale: formatDay(today),
      exampleCredit: `Risco até ${formatDay(addDays(today, 540))}`,
    },
  ];

  const exampleAmount = 100;
  const pixFee = +(exampleAmount * (PAGARME_FEES.pix.pct / 100) + PAGARME_FEES.processingFixed).toFixed(2);
  const cardFee = +(exampleAmount * (PAGARME_FEES.card.avista / 100) + PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed).toFixed(2);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-5 w-5 text-primary" /> Prazos de repasse e eventos
            </CardTitle>
            <CardDescription>
              Quando o dinheiro entra na sua conta para cada meio de pagamento — e o que acontece em reembolsos e chargebacks.
            </CardDescription>
          </div>
          <Badge variant="outline">Pagar.me e-Commerce</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Tabela principal */}
        <div className="rounded-lg border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="w-[200px]">Meio / Evento</TableHead>
                <TableHead className="w-[110px]">Prazo</TableHead>
                <TableHead>Quando entra / sai do saldo</TableHead>
                <TableHead className="w-[180px] hidden md:table-cell">Exemplo (venda hoje)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const Icon = r.icon;
                return (
                  <TableRow key={r.method}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Icon className={`h-4 w-4 shrink-0 ${r.iconClass}`} />
                        <span className="font-medium text-sm">{r.method}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-[10px] ${r.badgeClass}`}>
                        {r.badge}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{r.settlement}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{r.description}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <p className="text-xs text-muted-foreground">Venda: {r.exampleSale}</p>
                      <p className="text-xs font-medium mt-0.5">Crédito: {r.exampleCredit}</p>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Linha do tempo visual com exemplo de pedido */}
        <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Linha do tempo • pedido de {fmt(exampleAmount)} feito hoje ({formatDate(today)})
          </p>

          <div className="grid gap-3 md:grid-cols-3">
            {/* PIX */}
            <div className="rounded-md border bg-background p-3">
              <div className="flex items-center gap-2 mb-2">
                <QrCode className="h-4 w-4 text-emerald-600" />
                <p className="text-sm font-semibold">PIX</p>
                <Badge variant="outline" className="text-[10px] ml-auto bg-emerald-500/10 text-emerald-700 border-emerald-200">D+0</Badge>
              </div>
              <ol className="space-y-1.5 text-xs">
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(today)}</span>
                  <span>Cliente paga {fmt(exampleAmount)}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(today)}</span>
                  <span className="text-muted-foreground">Taxa Pagar.me −{fmt(pixFee)}</span>
                </li>
                <li className="flex justify-between font-semibold border-t pt-1.5">
                  <span className="text-emerald-700">{formatDate(today)}</span>
                  <span className="text-emerald-700">Saldo disponível</span>
                </li>
              </ol>
            </div>

            {/* Cartão à vista */}
            <div className="rounded-md border bg-background p-3">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard className="h-4 w-4 text-blue-600" />
                <p className="text-sm font-semibold">Cartão à vista</p>
                <Badge variant="outline" className="text-[10px] ml-auto bg-blue-500/10 text-blue-700 border-blue-200">D+30</Badge>
              </div>
              <ol className="space-y-1.5 text-xs">
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(today)}</span>
                  <span>Cliente compra</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(today)}</span>
                  <span className="text-muted-foreground">Taxa Pagar.me −{fmt(cardFee)}</span>
                </li>
                <li className="flex justify-between font-semibold border-t pt-1.5">
                  <span className="text-blue-700">{formatDate(addDays(today, 30))}</span>
                  <span className="text-blue-700">Saldo disponível</span>
                </li>
              </ol>
            </div>

            {/* Cartão parcelado 3x */}
            <div className="rounded-md border bg-background p-3">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard className="h-4 w-4 text-blue-600" />
                <p className="text-sm font-semibold">Cartão 3x</p>
                <Badge variant="outline" className="text-[10px] ml-auto bg-blue-500/10 text-blue-700 border-blue-200">D+30/60/90</Badge>
              </div>
              <ol className="space-y-1.5 text-xs">
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(addDays(today, 30))}</span>
                  <span>Parcela 1: {fmt(exampleAmount / 3)}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{formatDate(addDays(today, 60))}</span>
                  <span>Parcela 2: {fmt(exampleAmount / 3)}</span>
                </li>
                <li className="flex justify-between font-semibold border-t pt-1.5">
                  <span className="text-blue-700">{formatDate(addDays(today, 90))}</span>
                  <span className="text-blue-700">Parcela 3: {fmt(exampleAmount / 3)}</span>
                </li>
              </ol>
            </div>
          </div>
        </div>

        <Separator />

        {/* Avisos importantes */}
        <div className="grid gap-2.5 md:grid-cols-2">
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-amber-900 dark:text-amber-200">Reembolsos travam o saldo</p>
              <p className="text-muted-foreground mt-0.5">
                Ao estornar uma venda no cartão, o valor sai do seu saldo imediatamente, mesmo que o cliente
                só veja o crédito na fatura dele em até 90 dias.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <ShieldAlert className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-destructive">Chargeback até 540 dias</p>
              <p className="text-muted-foreground mt-0.5">
                Cobranças no cartão podem ser contestadas pelo cliente em até 18 meses.
                Mantenha provas (comprovante de entrega, conversa, NF) para se defender no prazo de 7 dias.
              </p>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          * Prazos válidos para a tabela vigente Pagar.me e-Commerce. Antecipação automática de recebíveis (D+1 ou D+2)
          pode ser ativada sob demanda — taxas adicionais se aplicam.
        </p>
      </CardContent>
    </Card>
  );
}