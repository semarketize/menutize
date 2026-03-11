import { useState } from "react";
import { useSuperOrders, useSuperRestaurants } from "@/hooks/useSuperAdmin";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { Eye } from "lucide-react";

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Pronto",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline",
  confirmed: "default",
  preparing: "default",
  ready: "secondary",
  delivered: "secondary",
  cancelled: "destructive",
};

const typeLabels: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
};

export default function SuperOrders() {
  const [restaurantId, setRestaurantId] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [orderType, setOrderType] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  const { data: restaurants } = useSuperRestaurants();
  const { data: orders, isLoading } = useSuperOrders({
    restaurantId: restaurantId === "all" ? undefined : restaurantId,
    status: status === "all" ? undefined : status,
    orderType: orderType === "all" ? undefined : orderType,
  });

  const fmt = (v: number) =>
    Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Pedidos Globais</h1>

      <div className="flex flex-wrap gap-3">
        <Select value={restaurantId} onValueChange={setRestaurantId}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="Restaurante" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {(restaurants || []).map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {Object.entries(statusLabels).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={orderType} onValueChange={setOrderType}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {Object.entries(typeLabels).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-pulse text-muted-foreground">Carregando...</div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Restaurante</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Ver</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(orders || []).map((o: any) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono">#{o.order_number}</TableCell>
                    <TableCell>{o.restaurants?.name || "—"}</TableCell>
                    <TableCell>{typeLabels[o.order_type] || o.order_type}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[o.status] || "outline"}>
                        {statusLabels[o.status] || o.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{fmt(o.total_amount)}</TableCell>
                    <TableCell>
                      {format(new Date(o.created_at), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setSelectedOrder(o)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {(orders || []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      Nenhum pedido encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Pedido #{selectedOrder?.order_number}</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <Detail label="Cliente" value={selectedOrder.customer_name || "—"} />
                <Detail label="Telefone" value={selectedOrder.customer_phone || "—"} />
                <Detail label="Tipo" value={typeLabels[selectedOrder.order_type]} />
                <Detail label="Status" value={statusLabels[selectedOrder.status]} />
                <Detail label="Subtotal" value={fmt(selectedOrder.subtotal)} />
                <Detail label="Taxa Entrega" value={fmt(selectedOrder.delivery_fee || 0)} />
                <Detail label="Total" value={fmt(selectedOrder.total_amount)} />
                <Detail label="Pagamento" value={selectedOrder.payment_method || "—"} />
              </div>
              {selectedOrder.delivery_address && (
                <Detail label="Endereço" value={selectedOrder.delivery_address} />
              )}
              {selectedOrder.notes && (
                <Detail label="Observações" value={selectedOrder.notes} />
              )}
              <div>
                <span className="text-muted-foreground block mb-2">Itens:</span>
                <div className="space-y-1">
                  {(Array.isArray(selectedOrder.items) ? selectedOrder.items : []).map(
                    (item: any, i: number) => (
                      <div key={i} className="flex justify-between border-b pb-1">
                        <span>
                          {item.quantity}x {item.name}
                        </span>
                        <span>{fmt(item.price * item.quantity)}</span>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-muted-foreground text-xs">{label}</span>
      <p className="font-medium text-foreground">{value}</p>
    </div>
  );
}
