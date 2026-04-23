import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface FeesTableProps {
  platformPct?: number;
  platformFixed?: number;
  showExample?: boolean;
}

export function FeesTable({ platformPct = 1.5, platformFixed = 0, showExample = true }: FeesTableProps) {
  const example = 100;
  const pagarmePixFee = +(example * 0.0099).toFixed(2);
  const pagarmeCardFee = +(example * 0.0379 + 0.39).toFixed(2);
  const platformFee = +(example * (platformPct / 100) + platformFixed).toFixed(2);
  const merchantNetCard = +(example - pagarmeCardFee - platformFee).toFixed(2);
  const merchantNetPix = +(example - pagarmePixFee - platformFee).toFixed(2);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Tabela de taxas vigentes</CardTitle>
            <CardDescription>Cobradas automaticamente em cada cobrança online via Pagar.me.</CardDescription>
          </div>
          <Badge variant="outline">Pagar.me + Marketize</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">PIX</p>
            <p className="mt-1 font-medium">0,99% por transação</p>
            <p className="text-xs text-muted-foreground">Liquidação D+0</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Cartão de crédito à vista</p>
            <p className="mt-1 font-medium">3,79% + R$ 0,39</p>
            <p className="text-xs text-muted-foreground">Liquidação D+1</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Cartão parcelado</p>
            <p className="mt-1 font-medium">3,79% + ~2% a.m.</p>
            <p className="text-xs text-muted-foreground">Conforme número de parcelas</p>
          </div>
          <div className="rounded-md border p-3 bg-primary/5 border-primary/20">
            <p className="text-xs text-muted-foreground">Taxa Marketize</p>
            <p className="mt-1 font-medium">
              {platformPct.toFixed(2)}%{platformFixed > 0 ? ` + R$ ${platformFixed.toFixed(2)}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">Repasse automático via split</p>
          </div>
        </div>

        {showExample && (
          <div className="rounded-md border bg-muted/30 p-3 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Exemplo em um pedido de R$ 100,00</p>
            <div className="grid gap-2 md:grid-cols-2">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">PIX • valor líquido</span>
                <span className="font-medium">R$ {merchantNetPix.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Cartão à vista • valor líquido</span>
                <span className="font-medium">R$ {merchantNetCard.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Taxa Pagar.me PIX</span>
                <span>R$ {pagarmePixFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Taxa Pagar.me cartão</span>
                <span>R$ {pagarmeCardFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-3 md:col-span-2">
                <span className="text-muted-foreground">Taxa Marketize</span>
                <span>R$ {platformFee.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}