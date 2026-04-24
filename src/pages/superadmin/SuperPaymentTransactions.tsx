import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useSuperPaymentTransactions, useSuperRestaurantsLite } from "@/hooks/useSuperPayments";
import { TransactionStatusBadge } from "@/components/superadmin/payment-badges";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { format } from "date-fns";

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export default function SuperPaymentTransactions() {
  const [days, setDays] = useState(30);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const { data, isLoading } = useSuperPaymentTransactions({ days, status: status || undefined, limit: 500 });
  const { data: rests } = useSuperRestaurantsLite();
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);

  const restMap = useMemo(() => new Map((rests ?? []).map((r) => [r.id, r.name])), [rests]);
  const filtered = useMemo(() => (data ?? []).filter((t) => !q || (restMap.get(t.restaurant_id) ?? "").toLowerCase().includes(q.toLowerCase())), [data, q, restMap]);

  const totals = useMemo(() => filtered.reduce((acc, t) => ({
    gross: acc.gross + Number(t.amount_gross || 0),
    fees: acc.fees + Number(t.platform_fee_amount || 0) + Number(t.gateway_fee_amount || 0),
    count: acc.count + 1,
  }), { gross: 0, fees: 0, count: 0 }), [filtered]);

  return (
    <div className="space-y-4 p-6">
      <header>
        <h1 className="text-2xl font-bold">Transações de pagamento</h1>
        <p className="text-sm text-muted-foreground">{totals.count} transações · {brl(totals.gross)} bruto · {brl(totals.fees)} em taxas</p>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap gap-2">
            <Input className="w-60" placeholder="Buscar restaurante..." value={q} onChange={(e) => setQ(e.target.value)} />
            {[7, 30, 90].map((d) => <Button key={d} size="sm" variant={days === d ? "default" : "outline"} onClick={() => setDays(d)}>{d}d</Button>)}
            {["", "paid", "pending", "failed", "refunded"].map((s) => (
              <Button key={s || "all"} size="sm" variant={status === s ? "default" : "outline"} onClick={() => setStatus(s)}>{s || "Todos"}</Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? <Skeleton className="m-4 h-40" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Restaurante</TableHead>
                  <TableHead>Método</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Taxas</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => (
                  <TableRow key={t.id} className="cursor-pointer" onClick={() => setDrill({ id: t.restaurant_id, name: restMap.get(t.restaurant_id) ?? "—" })}>
                    <TableCell className="text-xs">{format(new Date(t.created_at), "dd/MM HH:mm")}</TableCell>
                    <TableCell>{restMap.get(t.restaurant_id) ?? "—"}</TableCell>
                    <TableCell className="text-xs">{t.payment_method ?? "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{brl(Number(t.amount_gross))}</TableCell>
                    <TableCell className="text-right text-xs">{brl(Number(t.platform_fee_amount) + Number(t.gateway_fee_amount))}</TableCell>
                    <TableCell><TransactionStatusBadge status={t.transaction_status} /></TableCell>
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