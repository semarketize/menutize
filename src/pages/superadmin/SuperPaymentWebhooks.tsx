import { useMemo, useState } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useSuperPaymentWebhooks, useSuperRestaurantsLite, replayWebhooks } from "@/hooks/useSuperPayments";
import { WebhookEventBadge } from "@/components/superadmin/payment-badges";
import { RestaurantPaymentDrillSheet } from "@/components/superadmin/RestaurantPaymentDrillSheet";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";

export default function SuperPaymentWebhooks() {
  const [onlyPending, setOnlyPending] = useState(true);
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const { data, isLoading, refetch } = useSuperPaymentWebhooks({ onlyPending, onlyInvalidSignature: onlyInvalid, hours: 168 });
  const { data: rests } = useSuperRestaurantsLite();
  const restMap = useMemo(() => new Map((rests ?? []).map((r) => [r.id, r.name])), [rests]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [replaying, setReplaying] = useState(false);
  const [drill, setDrill] = useState<{ id: string; name: string } | null>(null);

  const stats = useMemo(() => {
    const all = data ?? [];
    return {
      total: all.length,
      pending: all.filter((w) => !w.processed).length,
      invalid: all.filter((w) => w.signature_valid === false).length,
    };
  }, [data]);

  function toggle(id: string) {
    const n = new Set(selected);
    n.has(id) ? n.delete(id) : n.add(id);
    setSelected(n);
  }

  async function handleReplay() {
    if (selected.size === 0) return;
    setReplaying(true);
    try {
      const r = await replayWebhooks({ logIds: Array.from(selected) });
      toast({ title: "Replay concluído", description: `${r.replayed} reprocessados, ${r.failed} falhas.` });
      setSelected(new Set());
      refetch();
    } catch (e) {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    } finally {
      setReplaying(false);
    }
  }

  return (
    <div className="space-y-4 p-6">
      <header>
        <h1 className="text-2xl font-bold">Webhooks Pagar.me</h1>
        <p className="text-sm text-muted-foreground">{stats.total} eventos · {stats.pending} pendentes · {stats.invalid} assinatura inválida</p>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={onlyPending ? "default" : "outline"} onClick={() => setOnlyPending(!onlyPending)}>Pendentes</Button>
            <Button size="sm" variant={onlyInvalid ? "default" : "outline"} onClick={() => setOnlyInvalid(!onlyInvalid)}>Assinatura inválida</Button>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => refetch()}><RefreshCw className="h-3 w-3" /></Button>
              <Button size="sm" disabled={selected.size === 0 || replaying} onClick={handleReplay}>
                {replaying ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                Reprocessar {selected.size > 0 ? `(${selected.size})` : ""}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? <Skeleton className="m-4 h-40" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Data</TableHead>
                  <TableHead>Evento</TableHead>
                  <TableHead>Restaurante</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((w) => (
                  <TableRow key={w.id}>
                    <TableCell><Checkbox checked={selected.has(w.id)} onCheckedChange={() => toggle(w.id)} /></TableCell>
                    <TableCell className="text-xs">{format(new Date(w.created_at), "dd/MM HH:mm")}</TableCell>
                    <TableCell className="font-mono text-xs">{w.event}</TableCell>
                    <TableCell>
                      {w.restaurant_id ? (
                        <button className="hover:underline" onClick={() => setDrill({ id: w.restaurant_id!, name: restMap.get(w.restaurant_id!) ?? "—" })}>
                          {restMap.get(w.restaurant_id) ?? w.restaurant_id.slice(0, 8)}
                        </button>
                      ) : "—"}
                    </TableCell>
                    <TableCell><WebhookEventBadge processed={!!w.processed} signatureValid={w.signature_valid} /></TableCell>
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