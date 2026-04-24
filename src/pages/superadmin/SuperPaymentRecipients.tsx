import { useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useSuperRecipients, useSuperRestaurantsLite, syncRecipientFor } from "@/hooks/useSuperPayments";
import { RecipientStatusBadge } from "@/components/superadmin/payment-badges";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { toast } from "@/hooks/use-toast";

export default function SuperPaymentRecipients() {
  const { data, isLoading, refetch } = useSuperRecipients();
  const { data: restaurants } = useSuperRestaurantsLite();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const restMap = useMemo(() => new Map((restaurants ?? []).map((r) => [r.id, r.name])), [restaurants]);

  const filtered = useMemo(() => {
    return (data ?? []).filter((r) => {
      const name = restMap.get(r.restaurant_id) ?? "";
      if (statusFilter && r.recipient_status !== statusFilter) return false;
      if (q && !name.toLowerCase().includes(q.toLowerCase()) && !r.external_recipient_id?.includes(q)) return false;
      return true;
    });
  }, [data, restMap, q, statusFilter]);

  async function handleSync(id: string) {
    setSyncingId(id);
    try {
      const r = await syncRecipientFor(id);
      toast({ title: "Sincronizado", description: `Status: ${r.normalized_status}` });
      refetch();
    } catch (e) {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSyncingId(null);
    }
  }

  return (
    <div className="space-y-4 p-6">
      <header>
        <h1 className="text-2xl font-bold">Recebedores Pagar.me</h1>
        <p className="text-sm text-muted-foreground">{filtered.length} recebedores · sincronize manualmente quando necessário.</p>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Buscar por nome ou ID..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {["", "active", "affiliation", "registration", "refused", "suspended"].map((s) => (
              <Button key={s || "all"} size="sm" variant={statusFilter === s ? "default" : "outline"} onClick={() => setStatusFilter(s)}>
                {s || "Todos"}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? <Skeleton className="m-4 h-40" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Restaurante</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Banco</TableHead>
                  <TableHead>ID Pagar.me</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => setDrill({ id: r.restaurant_id, name: restMap.get(r.restaurant_id) ?? "—" })}>
                    <TableCell className="font-medium">{restMap.get(r.restaurant_id) ?? "—"}</TableCell>
                    <TableCell><RecipientStatusBadge status={r.recipient_status} /></TableCell>
                    <TableCell className="text-xs">{r.bank_name ?? "—"} · {r.bank_account_masked ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{r.external_recipient_id ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" disabled={syncingId === r.restaurant_id} onClick={(e) => { e.stopPropagation(); handleSync(r.restaurant_id); }}>
                        <RefreshCw className={`h-3 w-3 ${syncingId === r.restaurant_id ? "animate-spin" : ""}`} />
                      </Button>
                    </TableCell>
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