import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useSuperWithdrawals, useSuperRestaurantsLite } from "@/hooks/useSuperPayments";
import { WithdrawStatusBadge } from "@/components/superadmin/payment-badges";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { format } from "date-fns";

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export default function SuperPaymentWithdrawals() {
  const [days, setDays] = useState(90);
  const { data, isLoading } = useSuperWithdrawals({ days });
  const { data: rests } = useSuperRestaurantsLite();
  const restMap = useMemo(() => new Map((rests ?? []).map((r) => [r.id, r.name])), [rests]);
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);

  const totals = useMemo(() => (data ?? []).reduce((acc, w) => {
    const a = Number(w.amount || 0);
    acc.total += a;
    if (w.status === "pending") acc.pending += a;
    if (w.status === "failed") acc.failed += a;
    return acc;
  }, { total: 0, pending: 0, failed: 0 }), [data]);

  return (
    <div className="space-y-4 p-6">
      <header>
        <h1 className="text-2xl font-bold">Saques globais</h1>
        <p className="text-sm text-muted-foreground">Total {brl(totals.total)} · Pendente {brl(totals.pending)} · Falhas {brl(totals.failed)}</p>
      </header>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex gap-2">
            {[30, 90, 180].map((d) => <Button key={d} size="sm" variant={days === d ? "default" : "outline"} onClick={() => setDays(d)}>{d}d</Button>)}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? <Skeleton className="m-4 h-40" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Restaurante</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Processado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((w) => (
                  <TableRow key={w.id} className="cursor-pointer" onClick={() => setDrill({ id: w.restaurant_id, name: restMap.get(w.restaurant_id) ?? "—" })}>
                    <TableCell className="text-xs">{format(new Date(w.created_at), "dd/MM HH:mm")}</TableCell>
                    <TableCell>{restMap.get(w.restaurant_id) ?? "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{brl(Number(w.amount))}</TableCell>
                    <TableCell><WithdrawStatusBadge status={w.status} /></TableCell>
                    <TableCell className="text-xs">{w.processed_at ? format(new Date(w.processed_at), "dd/MM HH:mm") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <RestaurantPaymentDrillSheet restaurantId={drill?.id ?? null} restaurantName={drill?.name} open={!!drill} onOpenChange={(o) => !o && setDrill(null)} />
    </div>
  );
}