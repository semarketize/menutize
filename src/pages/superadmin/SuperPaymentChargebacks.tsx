import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useSuperChargebacks, useSuperRestaurantsLite } from "@/hooks/useSuperPayments";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { format } from "date-fns";

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export default function SuperPaymentChargebacks() {
  const [days, setDays] = useState(90);
  const { data, isLoading } = useSuperChargebacks({ days });
  const { data: rests } = useSuperRestaurantsLite();
  const restMap = useMemo(() => new Map((rests ?? []).map((r) => [r.id, r.name])), [rests]);
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);

  const total = (data ?? []).reduce((a, c) => a + Number(c.total_amount || 0), 0);

  return (
    <div className="space-y-4 p-6">
      <header>
        <h1 className="text-2xl font-bold">Chargebacks</h1>
        <p className="text-sm text-muted-foreground">{(data ?? []).length} disputas · {brl(total)} em risco</p>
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
                  <TableHead>Pedido</TableHead>
                  <TableHead>Restaurante</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((c) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => setDrill({ id: c.restaurant_id, name: restMap.get(c.restaurant_id) ?? "—" })}>
                    <TableCell className="text-xs">{c.payment_chargeback_at ? format(new Date(c.payment_chargeback_at), "dd/MM HH:mm") : "—"}</TableCell>
                    <TableCell className="font-mono text-xs">#{c.order_number}</TableCell>
                    <TableCell>{restMap.get(c.restaurant_id) ?? "—"}</TableCell>
                    <TableCell className="text-xs">{c.customer_name ?? c.customer_phone ?? "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{brl(Number(c.total_amount))}</TableCell>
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