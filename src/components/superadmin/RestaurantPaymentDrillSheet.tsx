import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw, Wallet, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  RecipientStatusBadge,
  TransactionStatusBadge,
  WebhookEventBadge,
  WithdrawStatusBadge,
} from "./payment-badges";
import { fetchPagarmeBalanceFor, replayWebhooks, syncRecipientFor } from "@/hooks/useSuperPayments";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Link } from "react-router-dom";

function brl(n: number | null | undefined) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(n || 0));
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  try {
    return format(new Date(d), "dd/MM/yy HH:mm", { locale: ptBR });
  } catch {
    return d;
  }
}

export interface DrillSheetProps {
  restaurantId: string | null;
  restaurantName?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RestaurantPaymentDrillSheet({ restaurantId, restaurantName, open, onOpenChange }: DrillSheetProps) {
  const qc = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [replaying, setReplaying] = useState(false);

  const recipient = useQuery({
    queryKey: ["drill-recipient", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_payment_recipients")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const balance = useQuery({
    queryKey: ["drill-balance", restaurantId],
    enabled: !!restaurantId && open && !!recipient.data?.external_recipient_id,
    staleTime: 60_000,
    queryFn: () => fetchPagarmeBalanceFor(restaurantId!),
  });

  const txs = useQuery({
    queryKey: ["drill-txs", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_transactions")
        .select("id, transaction_status, payment_method, amount_gross, created_at")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data || [];
    },
  });

  const withdraws = useQuery({
    queryKey: ["drill-withdraws", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pagarme_withdrawals")
        .select("id, amount, status, created_at, processed_at")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data || [];
    },
  });

  const webhooks = useQuery({
    queryKey: ["drill-webhooks", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_webhooks_log")
        .select("id, event, processed, signature_valid, created_at")
        .eq("provider", "pagarme")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data || [];
    },
  });

  useEffect(() => {
    if (!open) {
      // Reseta loaders quando fecha
      setSyncing(false);
      setReplaying(false);
    }
  }, [open]);

  async function handleSync() {
    if (!restaurantId) return;
    setSyncing(true);
    try {
      const r = await syncRecipientFor(restaurantId);
      toast({
        title: "Recebedor sincronizado",
        description: `Status: ${r.normalized_status}${r.became_active ? " — agora aprovado!" : ""}`,
      });
      qc.invalidateQueries({ queryKey: ["drill-recipient", restaurantId] });
      qc.invalidateQueries({ queryKey: ["super-recipients"] });
    } catch (e) {
      toast({ title: "Erro ao sincronizar", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  }

  async function handleReplayPending() {
    if (!restaurantId) return;
    const pending = (webhooks.data || []).filter((w) => !w.processed).map((w) => w.id);
    if (pending.length === 0) {
      toast({ title: "Nada para reprocessar", description: "Não há webhooks pendentes deste restaurante." });
      return;
    }
    setReplaying(true);
    try {
      const r = await replayWebhooks({ logIds: pending });
      toast({ title: "Replay concluído", description: `${r.replayed} reprocessados, ${r.failed} falhas.` });
      qc.invalidateQueries({ queryKey: ["drill-webhooks", restaurantId] });
    } catch (e) {
      toast({ title: "Erro no replay", description: (e as Error).message, variant: "destructive" });
    } finally {
      setReplaying(false);
    }
  }

  async function handleRefreshBalance() {
    qc.invalidateQueries({ queryKey: ["drill-balance", restaurantId] });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-hidden flex flex-col p-0">
        <SheetHeader className="border-b border-border px-6 py-4">
          <SheetTitle className="text-base">{restaurantName || "Restaurante"}</SheetTitle>
          <SheetDescription className="text-xs">Visão completa de pagamentos</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="space-y-4 px-6 py-5">
            {/* Recebedor */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span>Recebedor Pagar.me</span>
                  {recipient.data?.recipient_status && (
                    <RecipientStatusBadge status={recipient.data.recipient_status} />
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {recipient.isLoading ? (
                  <Skeleton className="h-12 w-full" />
                ) : !recipient.data ? (
                  <p className="text-muted-foreground">Sem recebedor cadastrado.</p>
                ) : (
                  <>
                    <Row label="ID Pagar.me" value={recipient.data.external_recipient_id || "—"} mono />
                    <Row label="Banco" value={recipient.data.bank_name || "—"} />
                    <Row label="Conta" value={recipient.data.bank_account_masked || "—"} mono />
                    <Row label="Última sync" value={formatDate(recipient.data.last_synced_at)} />
                  </>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={handleSync} disabled={syncing || !recipient.data}>
                    {syncing ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />}
                    Sincronizar
                  </Button>
                  {restaurantId && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/superadmin/restaurants?id=${restaurantId}`}>
                        <ExternalLink className="mr-1 h-3 w-3" /> Ficha completa
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Saldo */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Saldo Pagar.me</span>
                  <Button size="sm" variant="ghost" onClick={handleRefreshBalance} disabled={balance.isFetching}>
                    <RefreshCw className={`h-3 w-3 ${balance.isFetching ? "animate-spin" : ""}`} />
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-xs">
                {balance.isLoading ? (
                  <Skeleton className="col-span-3 h-16" />
                ) : balance.data?.no_recipient ? (
                  <p className="col-span-3 text-muted-foreground">Sem recebedor para consultar saldo.</p>
                ) : balance.error ? (
                  <p className="col-span-3 text-destructive">{(balance.error as Error).message}</p>
                ) : (
                  <>
                    <BalanceCell label="Disponível" value={balance.data?.available_amount} />
                    <BalanceCell label="A receber" value={balance.data?.waiting_funds_amount} />
                    <BalanceCell label="Transferido" value={balance.data?.transferred_amount} />
                  </>
                )}
              </CardContent>
            </Card>

            {/* Webhooks */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span>Últimos webhooks</span>
                  <Button size="sm" variant="outline" onClick={handleReplayPending} disabled={replaying}>
                    {replaying ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />}
                    Reprocessar pendentes
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {webhooks.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (webhooks.data || []).length === 0 ? (
                  <p className="text-muted-foreground">Nenhum evento recebido.</p>
                ) : (
                  webhooks.data!.map((w) => (
                    <div key={w.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{w.event}</p>
                        <p className="text-[10px] text-muted-foreground">{formatDate(w.created_at)}</p>
                      </div>
                      <WebhookEventBadge processed={!!w.processed} signatureValid={w.signature_valid} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Transações */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Últimas transações</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {txs.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (txs.data || []).length === 0 ? (
                  <p className="text-muted-foreground">Nenhuma transação.</p>
                ) : (
                  txs.data!.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{brl(t.amount_gross)}</p>
                        <p className="text-[10px] text-muted-foreground">{t.payment_method ?? "—"} · {formatDate(t.created_at)}</p>
                      </div>
                      <TransactionStatusBadge status={t.transaction_status} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Saques */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Últimos saques</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {withdraws.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (withdraws.data || []).length === 0 ? (
                  <p className="text-muted-foreground">Nenhum saque solicitado.</p>
                ) : (
                  withdraws.data!.map((w) => (
                    <div key={w.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{brl(w.amount)}</p>
                        <p className="text-[10px] text-muted-foreground">{formatDate(w.created_at)}</p>
                      </div>
                      <WithdrawStatusBadge status={w.status} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Separator />
            <p className="text-[10px] text-muted-foreground">
              Dados sincronizados em tempo real com a Pagar.me. Atualize manualmente se houver divergência.
            </p>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? "font-mono text-[11px]" : ""}>{value}</span>
    </div>
  );
}

function BalanceCell({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-md border border-border bg-muted/30 p-2 text-center">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold">{brl(value)}</p>
    </div>
  );
}