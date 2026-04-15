import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Receipt,
  Clock,
  CheckCircle2,
  Printer,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "bg-yellow-500 text-white" },
  confirmed: { label: "Confirmado", className: "bg-blue-500 text-white" },
  preparing: { label: "Preparando", className: "bg-orange-500 text-white" },
  ready: { label: "Pronto", className: "bg-green-500 text-white" },
};

const STATUS_OPTIONS = [
  { value: "pending", label: "Pendente" },
  { value: "confirmed", label: "Confirmado" },
  { value: "preparing", label: "Preparando" },
  { value: "ready", label: "Pronto" },
];

interface TableDetailPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tableNumber: string | null;
  orders: any[];
  restaurantId: string;
  restaurantName: string;
}

export function TableDetailPanel({
  open,
  onOpenChange,
  tableNumber,
  orders,
  restaurantId,
  restaurantName,
}: TableDetailPanelProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isConnected, printRaw } = useThermalPrinter();
  const [closing, setClosing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

  const tableTotal = orders.reduce((s, o) => s + Number(o.total_amount), 0);
  const tableCustomer = orders.map((o) => o.customer_name).filter(Boolean).join(", ");
  const tableOpenedAt = orders.length > 0 ? orders[0].created_at : null;

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    setUpdatingStatus(orderId);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: newStatus as any })
        .eq("id", orderId);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["admin-waiter-active-orders"] });
      toast({ title: "Status atualizado!" });
    } catch (err: any) {
      toast({ title: "Erro ao atualizar status", description: err.message, variant: "destructive" });
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleCloseTable = async () => {
    if (orders.length === 0) return;
    setClosing(true);
    try {
      const ids = orders.map((o) => o.id);
      const { error } = await supabase
        .from("orders")
        .update({ status: "delivered" as any })
        .in("id", ids);
      if (error) throw error;
      toast({ title: `Mesa ${tableNumber} fechada com sucesso!` });
      queryClient.invalidateQueries({ queryKey: ["admin-waiter-active-orders"] });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Erro ao fechar mesa", description: err.message, variant: "destructive" });
    } finally {
      setClosing(false);
    }
  };

  const handlePrintAccount = async () => {
    if (!isConnected || !printRaw) {
      toast({ title: "Impressora não conectada", variant: "destructive" });
      return;
    }
    try {
      const encoder = new TextEncoder();
      const ESC = "\x1B";
      const GS = "\x1D";
      const lines: string[] = [];

      lines.push(`${ESC}a\x01`); // center
      lines.push(`${ESC}E\x01`); // bold
      lines.push(`${restaurantName}\n`);
      lines.push(`${ESC}E\x00`); // unbold
      lines.push(`CONTA - MESA ${tableNumber}\n`);
      lines.push(`${"-".repeat(32)}\n`);
      lines.push(`${ESC}a\x00`); // left

      for (const order of orders) {
        const items = (order.items as any[]) || [];
        for (const item of items) {
          const optTotal = (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0);
          const lineTotal = (item.price + optTotal) * item.quantity;
          lines.push(`${item.quantity}x ${item.name}\n`);
          if (item.options?.length > 0) {
            for (const opt of item.options) {
              lines.push(`  + ${opt.name}${opt.price > 0 ? ` R$${opt.price.toFixed(2)}` : ""}\n`);
            }
          }
          lines.push(`${"".padStart(24)}${fmt(lineTotal)}\n`);
        }
      }

      lines.push(`${"-".repeat(32)}\n`);
      lines.push(`${ESC}E\x01`);
      lines.push(`TOTAL: ${fmt(tableTotal)}\n`);
      lines.push(`${ESC}E\x00`);
      lines.push(`\n${format(new Date(), "dd/MM/yyyy HH:mm")}\n`);
      lines.push(`\n\n\n`);
      lines.push(`${GS}V\x00`); // cut

      await printRaw(encoder.encode(lines.join("")));
      toast({ title: "Conta impressa!" });
    } catch (err: any) {
      toast({ title: "Erro ao imprimir", description: err.message, variant: "destructive" });
    }
  };

  // Calculate elapsed time
  const elapsedMinutes = tableOpenedAt
    ? Math.floor((Date.now() - new Date(tableOpenedAt).getTime()) / 60000)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" />
            Mesa {tableNumber}
            {tableOpenedAt && (
              <Badge variant="outline" className="ml-auto text-xs font-normal">
                <Clock className="h-3 w-3 mr-1" />
                {elapsedMinutes < 60
                  ? `${elapsedMinutes} min`
                  : `${Math.floor(elapsedMinutes / 60)}h${elapsedMinutes % 60}min`}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">Nenhum pedido ativo nesta mesa.</p>
        ) : (
          <ScrollArea className="max-h-[55vh]">
            <div className="space-y-4">
              {tableCustomer && (
                <p className="text-sm text-muted-foreground">
                  Cliente: <span className="font-medium text-foreground">{tableCustomer}</span>
                </p>
              )}

              {orders.map((order) => {
                const items = (order.items as any[]) || [];
                const st = STATUS_MAP[order.status] || STATUS_MAP.pending;
                return (
                  <div key={order.id} className="rounded-lg border p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">Pedido #{order.order_number}</span>
                      <div className="flex items-center gap-2">
                        <Select
                          value={order.status}
                          onValueChange={(v) => handleStatusChange(order.id, v)}
                          disabled={!!updatingStatus}
                        >
                          <SelectTrigger className="h-7 w-[130px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((s) => (
                              <SelectItem key={s.value} value={s.value} className="text-xs">
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {updatingStatus === order.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {format(new Date(order.created_at), "HH:mm")}
                        </span>
                      </div>
                    </div>
                    {items.map((item: any, idx: number) => (
                      <div key={idx} className="text-sm space-y-0.5">
                        <div className="flex justify-between">
                          <span>{item.quantity}x {item.name}</span>
                          <span className="text-muted-foreground">
                            {fmt((item.price + (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0)) * item.quantity)}
                          </span>
                        </div>
                        {item.options?.length > 0 && (
                          <div className="text-xs text-muted-foreground pl-4">
                            {item.options.map((o: any, i: number) => (
                              <span key={i}>
                                {o.name}{o.price > 0 ? ` (+${fmt(o.price)})` : ""}
                                {i < item.options.length - 1 ? ", " : ""}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.notes && (
                          <p className="text-xs text-muted-foreground pl-4 italic">Obs: {item.notes}</p>
                        )}
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-medium pt-1 border-t">
                      <span>Subtotal</span>
                      <span>{fmt(Number(order.total_amount))}</span>
                    </div>
                  </div>
                );
              })}

              <Separator />

              <div className="flex justify-between items-center text-lg font-bold">
                <span>Total da Mesa</span>
                <span className="text-primary">{fmt(tableTotal)}</span>
              </div>
            </div>
          </ScrollArea>
        )}

        <DialogFooter className="flex-row gap-2 sm:gap-2">
          {isConnected && orders.length > 0 && (
            <Button variant="outline" size="sm" onClick={handlePrintAccount}>
              <Printer className="h-4 w-4 mr-2" /> Imprimir Conta
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          {orders.length > 0 && (
            <Button onClick={handleCloseTable} disabled={closing}>
              {closing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              Fechar Mesa
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
