import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useMemo, useState } from "react";
import { ArrowRight, Building2, CreditCard, QrCode, Split, Store, Wallet } from "lucide-react";
import { PAGARME_FEES } from "./FeesTable";
import pagarmeLogo from "@/assets/pagarme-logo.png";

interface SplitExplainerProps {
  platformPct?: number;
  platformFixed?: number;
  exampleAmount?: number;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

type Method = "pix" | "card";

/**
 * Explica visualmente como o split automático funciona entre Pagar.me, Marketize
 * e o lojista, com um exemplo numérico passo a passo. O usuário pode alternar
 * entre PIX (D+0) e Cartão à vista (D+30) para ver as duas dinâmicas.
 */
export function SplitExplainer({
  platformPct = 1.5,
  platformFixed = 0,
  exampleAmount = 100,
}: SplitExplainerProps) {
  const [method, setMethod] = useState<Method>("pix");
  const gross = exampleAmount;

  const scenario = useMemo(() => {
    if (method === "pix") {
      const pagarmePct = PAGARME_FEES.pix.pct;
      const pagarmeFixed = PAGARME_FEES.processingFixed;
      const pagarmeFee = +(gross * (pagarmePct / 100) + pagarmeFixed).toFixed(2);
      const platformFee = +(gross * (platformPct / 100) + platformFixed).toFixed(2);
      const merchantNet = +(gross - pagarmeFee - platformFee).toFixed(2);
      return {
        pagarmePct,
        pagarmeFixed,
        antifraudFixed: 0,
        pagarmeFee,
        platformFee,
        merchantNet,
        settlement: "D+0 (mesmo dia)",
        feeDescription: `${pagarmePct.toFixed(2)}% + R$ ${pagarmeFixed.toFixed(2)} fixos`,
        sourceLabel: "via PIX no checkout",
      };
    }
    // Cartão à vista
    const pagarmePct = PAGARME_FEES.card.avista;
    const pagarmeFixed = PAGARME_FEES.processingFixed;
    const antifraudFixed = PAGARME_FEES.antifraudFixed;
    const pagarmeFee = +(gross * (pagarmePct / 100) + pagarmeFixed + antifraudFixed).toFixed(2);
    const platformFee = +(gross * (platformPct / 100) + platformFixed).toFixed(2);
    const merchantNet = +(gross - pagarmeFee - platformFee).toFixed(2);
    return {
      pagarmePct,
      pagarmeFixed,
      antifraudFixed,
      pagarmeFee,
      platformFee,
      merchantNet,
      settlement: "D+30 (cartão à vista)",
      feeDescription: `${pagarmePct.toFixed(2)}% + R$ ${pagarmeFixed.toFixed(2)} processamento + R$ ${antifraudFixed.toFixed(2)} antifraude`,
      sourceLabel: "no cartão de crédito",
    };
  }, [method, gross, platformPct, platformFixed]);

  const { pagarmeFee, platformFee, merchantNet, settlement, feeDescription, sourceLabel } = scenario;
  const pagarmeShare = (pagarmeFee / gross) * 100;
  const platformShare = (platformFee / gross) * 100;
  const merchantShare = (merchantNet / gross) * 100;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Split className="h-5 w-5 text-primary" /> Como funciona o split automático
            </CardTitle>
            <CardDescription>
              Entenda passo a passo como cada centavo é dividido entre Pagar.me, Marketize e a sua conta bancária — sem repasse manual.
            </CardDescription>
          </div>
          <img
            src={pagarmeLogo}
            alt="Pagar.me"
            className="h-6 w-auto object-contain shrink-0"
            loading="lazy"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <Tabs value={method} onValueChange={(v) => setMethod(v as Method)}>
          <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-grid">
            <TabsTrigger value="pix" className="gap-2">
              <QrCode className="h-4 w-4" /> PIX
            </TabsTrigger>
            <TabsTrigger value="card" className="gap-2">
              <CreditCard className="h-4 w-4" /> Cartão à vista
            </TabsTrigger>
          </TabsList>
          <TabsContent value={method} className="mt-0" />
        </Tabs>

        {/* Fluxo visual: Cliente → Pagar.me → Split → Lojista + Marketize */}
        <div className="rounded-lg border bg-muted/20 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-3">
            Fluxo do dinheiro em cada pedido
          </p>
          <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
            <div className="rounded-md border bg-background p-3 text-center">
              <Wallet className="h-5 w-5 mx-auto text-foreground mb-1" />
              <p className="text-xs font-semibold">Cliente paga</p>
              <p className="text-sm font-bold mt-0.5">{fmt(gross)}</p>
              <p className="text-[10px] text-muted-foreground">{sourceLabel}</p>
            </div>
            <ArrowRight className="hidden md:block h-4 w-4 text-muted-foreground mx-auto" />
            <div className="rounded-md border-2 border-primary/30 bg-primary/5 p-3 text-center">
              <Split className="h-5 w-5 mx-auto text-primary mb-1" />
              <p className="text-xs font-semibold">Pagar.me processa</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">desconta taxa + faz split</p>
              <Badge variant="outline" className="mt-1 text-[10px] h-4">automático</Badge>
            </div>
            <ArrowRight className="hidden md:block h-4 w-4 text-muted-foreground mx-auto" />
            <div className="space-y-2">
              <div className="rounded-md border bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 p-2.5">
                <div className="flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">Sua conta</p>
                </div>
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{fmt(merchantNet)}</p>
              </div>
              <div className="rounded-md border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 p-2.5">
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">Marketize</p>
                </div>
                <p className="text-sm font-bold text-amber-700 dark:text-amber-400">{fmt(platformFee)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Exemplo passo a passo */}
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Exemplo numérico • pedido de {fmt(gross)} {method === "pix" ? "no PIX" : "no cartão à vista"}
            </p>
            <Badge variant="outline" className="text-[10px]">{settlement}</Badge>
          </div>

          <ol className="space-y-2.5 text-sm">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">1</span>
              <div className="flex-1 flex items-baseline justify-between gap-2 pb-2 border-b border-dashed">
                <div>
                  <p className="font-medium">Cliente paga o pedido</p>
                  <p className="text-xs text-muted-foreground">
                    {method === "pix" ? "QR Code PIX gerado pelo checkout" : "Cartão tokenizado no checkout seguro"}
                  </p>
                </div>
                <p className="font-semibold">{fmt(gross)}</p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">2</span>
              <div className="flex-1 flex items-baseline justify-between gap-2 pb-2 border-b border-dashed">
                <div>
                  <p className="font-medium">Pagar.me desconta a taxa de processamento</p>
                  <p className="text-xs text-muted-foreground">
                    {feeDescription}
                  </p>
                </div>
                <p className="font-semibold text-muted-foreground">− {fmt(pagarmeFee)}</p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">3</span>
              <div className="flex-1 flex items-baseline justify-between gap-2 pb-2 border-b border-dashed">
                <div>
                  <p className="font-medium">Marketize recebe a taxa da plataforma</p>
                  <p className="text-xs text-muted-foreground">
                    {platformPct.toFixed(2)}%{platformFixed > 0 ? ` + R$ ${platformFixed.toFixed(2)}` : ""} • split automático
                  </p>
                </div>
                <p className="font-semibold text-amber-700 dark:text-amber-400">− {fmt(platformFee)}</p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">4</span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-semibold">Você recebe na sua conta bancária</p>
                  <p className="text-xs text-muted-foreground">
                    {method === "pix" ? "Crédito automático" : "Liquidação programada"} • taxa total efetiva {((pagarmeFee + platformFee) / gross * 100).toFixed(2)}%
                  </p>
                </div>
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{fmt(merchantNet)}</p>
              </div>
            </li>
          </ol>
        </div>

        {/* Barra de proporção visual */}
        <div className="space-y-1.5">
          <div className="flex h-3 w-full overflow-hidden rounded-full border">
            <div
              className="bg-emerald-500"
              style={{ width: `${merchantShare}%` }}
              title={`Você: ${merchantShare.toFixed(1)}%`}
            />
            <div
              className="bg-amber-500"
              style={{ width: `${platformShare}%` }}
              title={`Marketize: ${platformShare.toFixed(1)}%`}
            />
            <div
              className="bg-muted-foreground/40"
              style={{ width: `${pagarmeShare}%` }}
              title={`Pagar.me: ${pagarmeShare.toFixed(1)}%`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              Você: {merchantShare.toFixed(1)}%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
              Marketize: {platformShare.toFixed(1)}%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-muted-foreground/40" />
              Pagar.me: {pagarmeShare.toFixed(1)}%
            </span>
          </div>
        </div>

        <Separator />

        <div className="grid gap-2 sm:grid-cols-2 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            {method === "pix" ? <CreditCard className="h-3.5 w-3.5 mt-0.5 shrink-0" /> : <QrCode className="h-3.5 w-3.5 mt-0.5 shrink-0" />}
            <span>
              {method === "pix" ? (
                <>Quer ver no <strong className="text-foreground">cartão</strong>? Use a aba acima — taxas maiores e liquidação D+30, mas o split é o mesmo.</>
              ) : (
                <>Quer ver no <strong className="text-foreground">PIX</strong>? Use a aba acima — taxas menores e liquidação no mesmo dia (D+0).</>
              )}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Split className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              O split é configurado pela Pagar.me na criação da cobrança. Você nunca precisa transferir nada manualmente.
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}