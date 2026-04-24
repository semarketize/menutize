import { useState } from "react";
import { AlertTriangle, TrendingUp, Wallet, Activity, FileWarning } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useSuperPaymentsSummary } from "@/hooks/useSuperPayments";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { RecipientStatusBadge } from "@/components/superadmin/payment-badges";

const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export default function SuperPaymentsOverview() {
  const [days, setDays] = useState(30);
  const { data, isLoading } = useSuperPaymentsSummary(days);
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);

  return (
    <div className="space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pagamentos · Visão geral</h1>
          <p className="text-sm text-muted-foreground">KPIs consolidados, alertas e drill-down por restaurante.</p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90].map((d) => (
            <Button key={d} size="sm" variant={days === d ? "default" : "outline"} onClick={() => setDays(d)}>
              {d}d
            </Button>
          ))}
        </div>
      </header>

      {(data?.alerts?.length ?? 0) > 0 && (
        <div className="space-y-2">
          {data!.alerts.map((a, i) => (
            <Alert key={i} variant={a.severity === "critical" ? "destructive" : "default"}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle className="capitalize">{a.kind.replaceAll("_", " ")}</AlertTitle>
              <AlertDescription>{a.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-4">
        <Kpi label="GMV" value={brl(data?.kpis.gmv ?? 0)} icon={TrendingUp} loading={isLoading} />
        <Kpi label="Taxas plataforma" value={brl(data?.kpis.platform_fees ?? 0)} icon={Wallet} loading={isLoading} />
        <Kpi label="Ticket médio" value={brl(data?.kpis.ticket_avg ?? 0)} icon={Activity} loading={isLoading} />
        <Kpi
          label="Chargebacks"
          value={`${(data?.kpis.chargeback_rate ?? 0).toFixed(2)}%`}
          icon={FileWarning}
          loading={isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Saúde dos webhooks</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {isLoading ? <Skeleton className="h-20 w-full" /> : (
              <>
                <Row label="Total recebido" value={String(data?.webhooks.total ?? 0)} />
                <Row label="Processados" value={`${(data?.webhooks.processed_rate ?? 0).toFixed(1)}%`} />
                <Row label="Assinatura inválida" value={String(data?.webhooks.unsigned ?? 0)} danger={!!data?.webhooks.unsigned} />
                <Row label="Pendentes 24h" value={String(data?.webhooks.pending_24h ?? 0)} danger={(data?.webhooks.pending_24h ?? 0) > 10} />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Status dos recebedores</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-xs">
            {isLoading ? <Skeleton className="h-16 w-full" /> :
              Object.entries(data?.recipients.breakdown ?? {}).map(([s, n]) => (
                <div key={s} className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1">
                  <RecipientStatusBadge status={s} />
                  <span className="font-semibold">{n}</span>
                </div>
              ))}
            {(data?.recipients.pending_over_72h ?? 0) > 0 && (
              <p className="w-full text-warning">⚠ {data!.recipients.pending_over_72h} em análise há mais de 72h</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Top 10 restaurantes (GMV)</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {isLoading ? <Skeleton className="h-32 w-full" /> :
            (data?.top_restaurants ?? []).map((r) => (
              <button
                key={r.restaurant_id}
                onClick={() => setDrill({ id: r.restaurant_id, name: r.name })}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
              >
                <span className="truncate">{r.name}</span>
                <span className="font-semibold">{brl(r.gmv)}</span>
              </button>
            ))}
        </CardContent>
      </Card>

      <RestaurantPaymentDrillSheet
        restaurantId={drill?.id ?? null}
        restaurantName={drill?.name}
        open={!!drill}
        onOpenChange={(o) => !o && setDrill(null)}
      />
    </div>
  );
}

function Kpi({ label, value, icon: Icon, loading }: { label: string; value: string; icon: React.ComponentType<{ className?: string }>; loading: boolean }) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-4">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          {loading ? <Skeleton className="mt-1 h-6 w-24" /> : <p className="text-lg font-bold">{value}</p>}
        </div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}

function Row({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={danger ? "font-semibold text-destructive" : "font-semibold"}>{value}</span>
    </div>
  );
}