import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useProducts, Product, OptionGroup } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useToast } from "@/hooks/use-toast";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";
import { buildCashClosingReceipt } from "@/lib/thermal-printer";
import { OperatorSelector } from "@/components/pos/OperatorSelector";
import { POSProductGrid } from "@/components/pos/POSProductGrid";
import { POSCart, POSCartItem } from "@/components/pos/POSCart";
import { POSProductOptionsDialog } from "@/components/pos/POSProductOptionsDialog";
import { PaymentDialog } from "@/components/pos/PaymentDialog";
import { CashMovementDialog } from "@/components/pos/CashMovementDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LogOut,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Lock,
  Unlock,
  Loader2,
  Printer,
  ChevronDown,
} from "lucide-react";
import { isSaleActiveToday } from "@/lib/sale-utils";
import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function POS() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { products } = useProducts();
  const { categories } = useCategories();
  const { printOrder: thermalPrint, printRaw, isConnected: printerConnected } = useThermalPrinter();

  const [operator, setOperator] = useState<{ id: string; name: string } | null>(null);
  const [cartItems, setCartItems] = useState<POSCartItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [showPayment, setShowPayment] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Cash register dialogs
  const [showOpenDialog, setShowOpenDialog] = useState(false);
  const [openingAmount, setOpeningAmount] = useState(0);
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [closingAmount, setClosingAmount] = useState(0);
  const [showMovement, setShowMovement] = useState(false);

  // Fetch operators
  const { data: operators = [], isLoading: loadingOps } = useQuery({
    queryKey: ["restaurant_operators", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_operators")
        .select("id, name")
        .eq("restaurant_id", restaurant!.id)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id,
  });

  // Check open cash register
  const { data: openRegister } = useQuery({
    queryKey: ["open_cash_register", restaurant?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("status", "open")
        .maybeSingle();
      return data;
    },
    enabled: !!restaurant?.id && !!operator,
  });

  // Movements for open register
  const { data: movements = [] } = useQuery({
    queryKey: ["cash_movements", openRegister?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_movements")
        .select("*")
        .eq("cash_register_id", openRegister!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!openRegister?.id,
  });

  // Shift sales summary (orders since register opened)
  const { data: shiftSales } = useQuery({
    queryKey: ["shift_sales", openRegister?.id, restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, payment_method")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", openRegister!.opened_at)
        .neq("status", "cancelled");
      if (error) throw error;
      const orders = data || [];
      const total = orders.reduce((s, o) => s + Number(o.total_amount), 0);
      const count = orders.length;
      const avgTicket = count > 0 ? total / count : 0;
      return { total, count, avgTicket };
    },
    enabled: !!openRegister?.id && !!restaurant?.id,
    staleTime: 1000 * 30,
    refetchInterval: 1000 * 60,
  });

  // Open register
  const openCash = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("cash_registers").insert({
        restaurant_id: restaurant!.id,
        operator_id: user!.id,
        opening_amount: openingAmount,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["open_cash_register"] });
      toast({ title: "Caixa aberto!" });
      setShowOpenDialog(false);
      setOpeningAmount(0);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Close register
  const closeCash = useMutation({
    mutationFn: async () => {
      if (!openRegister) return;
      const deposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
      const withdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);
      const expected = Number(openRegister.opening_amount) + deposits - withdrawals;
      const closedAt = new Date().toISOString();

      const { error } = await supabase
        .from("cash_registers")
        .update({
          status: "closed" as any,
          closed_at: closedAt,
          closing_amount: closingAmount,
          expected_closing_amount: expected,
        })
        .eq("id", openRegister.id);
      if (error) throw error;

      if (printerConnected) {
        try {
          const receipt = buildCashClosingReceipt({
            restaurantName: restaurant?.name || "",
            operatorName: operator?.name,
            openedAt: openRegister.opened_at,
            closedAt,
            openingAmount: Number(openRegister.opening_amount),
            expectedAmount: expected,
            closingAmount,
            deposits,
            withdrawals,
            movements: movements.map((m) => ({
              type: m.type,
              amount: Number(m.amount),
              reason: m.reason,
              time: format(new Date(m.created_at), "HH:mm"),
            })),
          });
          await printRaw(receipt);
        } catch {
          // ignore
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["open_cash_register"] });
      toast({ title: "Caixa fechado!" });
      setShowCloseDialog(false);
      setClosingAmount(0);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Add movement
  const addMovement = useMutation({
    mutationFn: async ({ type, amount, reason }: { type: "withdrawal" | "deposit"; amount: number; reason: string }) => {
      if (!openRegister) throw new Error("Caixa não aberto");
      const { error } = await supabase.from("cash_movements").insert({
        cash_register_id: openRegister.id,
        type: type as any,
        amount,
        reason,
        operator_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cash_movements"] });
      toast({ title: "Movimentação registrada!" });
      setShowMovement(false);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const handleProductClick = useCallback((product: Product) => {
    const groups: OptionGroup[] = (product.option_groups as unknown as OptionGroup[]) || [];
    const comboGroups = (product.combo_groups as unknown as any[]) || [];
    const isCombo = product.is_combo && comboGroups.length > 0;
    if (groups.length > 0 || isCombo) {
      setSelectedProduct(product);
    } else {
      const isOnSale = isSaleActiveToday(product);
      const price = isOnSale && product.sale_price ? product.sale_price : product.price;
      setCartItems((prev) => {
        const existing = prev.find((i) => i.product_id === product.id && (!i.options || i.options.length === 0));
        if (existing) {
          return prev.map((i) => i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i);
        }
        return [...prev, {
          id: crypto.randomUUID(),
          product_id: product.id,
          name: product.name,
          price,
          quantity: 1,
          image_url: product.image_url,
        }];
      });
    }
  }, []);

  const handleAddFromDialog = useCallback((item: POSCartItem) => {
    setCartItems((prev) => [...prev, item]);
  }, []);

  const updateQty = (id: string, qty: number) => {
    if (qty <= 0) {
      setCartItems((p) => p.filter((i) => i.id !== id));
    } else {
      setCartItems((p) => p.map((i) => (i.id === id ? { ...i, quantity: qty } : i)));
    }
  };

  const subtotal = cartItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const total = Math.max(0, subtotal - discount);

  const handleConfirmPayment = async (
    payments: { method: string; amount: number }[],
    change: number
  ) => {
    if (!restaurant) return;
    setIsProcessing(true);
    try {
      const primaryMethod = payments[0]?.method || "cash";
      const items = cartItems.map((i) => ({
        product_id: i.product_id,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
        options: (i.options || []).map((o) => ({ name: o.name, price: o.price })),
        combo_items: (i.comboItems || []).map((c) => ({ product_id: c.productId, name: c.name, group: c.groupName })),
      }));

      const { data: order, error } = await supabase
        .from("orders")
        .insert({
          restaurant_id: restaurant.id,
          order_type: "counter" as any,
          status: "delivered" as any,
          items: items as any,
          subtotal,
          total_amount: total,
          payment_method: primaryMethod as any,
          payment_details: payments.length > 1 ? payments as any : null,
          customer_name: operator?.name || "Balcão",
        })
        .select()
        .single();

      if (error) throw error;

      if (printerConnected && order) {
        try {
          await thermalPrint({
            order_number: order.order_number,
            created_at: order.created_at,
            order_type: "counter",
            customer_name: "Balcão",
            items,
            subtotal,
            total_amount: total,
            payment_method: primaryMethod,
          }, restaurant.name);
        } catch {
          // Ignore print errors
        }
      }

      toast({ title: `Venda #${order.order_number} finalizada!` });
      setCartItems([]);
      setDiscount(0);
      setShowPayment(false);
      qc.invalidateQueries({ queryKey: ["reports"] });
    } catch (e: any) {
      toast({ title: "Erro ao finalizar venda", description: e.message, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  if (!operator) {
    return <OperatorSelector operators={operators} isLoading={loadingOps} onSelect={setOperator} />;
  }

  const deposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
  const withdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);
  const cashBalance = openRegister
    ? Number(openRegister.opening_amount) + deposits - withdrawals
    : 0;

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-card shadow-sm shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-lg font-bold shrink-0">PDV</h1>
          <div className="flex items-center gap-2 text-sm text-muted-foreground min-w-0">
            <Avatar className="h-6 w-6 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-bold">
                {operator.name[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="truncate">{operator.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Cash register status & actions */}
          {!openRegister ? (
            <Button size="sm" variant="outline" onClick={() => setShowOpenDialog(true)} className="gap-1.5">
              <Unlock className="h-4 w-4" />
              Abrir Caixa
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5">
                  <Wallet className="h-4 w-4" />
                  <span className="hidden sm:inline">Caixa</span>
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5 font-mono">
                    {fmt(cashBalance)}
                  </Badge>
                  <ChevronDown className="h-3 w-3 ml-0.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  Aberto às {format(new Date(openRegister.opened_at), "HH:mm")}
                </div>
                <DropdownMenuSeparator />
                {/* Shift sales summary */}
                <div className="px-2 py-2 space-y-1">
                  <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Resumo do turno</p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
                    <span className="text-muted-foreground">Vendas:</span>
                    <span className="font-medium text-right">{shiftSales?.count ?? 0}</span>
                    <span className="text-muted-foreground">Faturamento:</span>
                    <span className="font-medium text-right">{fmt(shiftSales?.total ?? 0)}</span>
                    <span className="text-muted-foreground">Ticket médio:</span>
                    <span className="font-medium text-right">{fmt(shiftSales?.avgTicket ?? 0)}</span>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowMovement(true)} className="gap-2">
                  <ArrowDownCircle className="h-4 w-4 text-success" />
                  Entrada
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowMovement(true)} className="gap-2">
                  <ArrowUpCircle className="h-4 w-4 text-destructive" />
                  Saída
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowCloseDialog(true)} className="gap-2 text-destructive focus:text-destructive">
                  <Lock className="h-4 w-4" />
                  Fechar Caixa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button variant="ghost" size="sm" onClick={() => setOperator(null)}>
            <LogOut className="h-4 w-4 mr-1" />
            Trocar
          </Button>
        </div>
      </div>

      {/* Cash not open warning */}
      {!openRegister && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800/50 px-4 py-2 flex items-center justify-between shrink-0">
          <p className="text-sm text-amber-700 dark:text-amber-400 font-medium flex items-center gap-2">
            <Unlock className="h-4 w-4" />
            Abra o caixa para começar a vender
          </p>
          <Button size="sm" onClick={() => setShowOpenDialog(true)} className="gap-1.5">
            Abrir agora
          </Button>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 p-4 min-w-0 overflow-hidden">
          <POSProductGrid products={products} categories={categories} onAdd={handleProductClick} />
        </div>
        <div className="w-72 shrink-0">
          <POSCart
            items={cartItems}
            onUpdateQty={updateQty}
            onRemove={(id) => setCartItems((p) => p.filter((i) => i.id !== id))}
            onClear={() => setCartItems([])}
            onCheckout={() => setShowPayment(true)}
            discount={discount}
            onDiscountChange={setDiscount}
          />
        </div>
      </div>

      <POSProductOptionsDialog
        open={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        product={selectedProduct}
        onAdd={handleAddFromDialog}
      />

      <PaymentDialog
        open={showPayment}
        onClose={() => setShowPayment(false)}
        total={total}
        onConfirm={handleConfirmPayment}
        isProcessing={isProcessing}
      />

      {/* Open cash dialog */}
      <Dialog open={showOpenDialog} onOpenChange={setShowOpenDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Abrir Caixa</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label>Valor inicial em espécie</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={openingAmount || ""}
              onChange={(e) => setOpeningAmount(Number(e.target.value) || 0)}
              placeholder="0,00"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowOpenDialog(false)}>Cancelar</Button>
            <Button disabled={openCash.isPending} onClick={() => openCash.mutate()}>
              {openCash.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Abrir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close cash dialog */}
      <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Fechar Caixa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-muted-foreground">Abertura:</div>
              <div className="font-medium text-right">{fmt(Number(openRegister?.opening_amount || 0))}</div>
              <div className="text-muted-foreground">Entradas:</div>
              <div className="font-medium text-right text-success">+{fmt(deposits)}</div>
              <div className="text-muted-foreground">Saídas:</div>
              <div className="font-medium text-right text-destructive">-{fmt(withdrawals)}</div>
              <div className="font-semibold border-t pt-1">Esperado:</div>
              <div className="font-bold text-right border-t pt-1">{fmt(cashBalance)}</div>
            </div>
            <div>
              <Label>Valor em espécie no caixa</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={closingAmount || ""}
                onChange={(e) => setClosingAmount(Number(e.target.value) || 0)}
                placeholder="0,00"
              />
            </div>
            {closingAmount > 0 && (
              <div className={`text-sm font-medium ${closingAmount - cashBalance >= 0 ? "text-success" : "text-destructive"}`}>
                Diferença: {closingAmount - cashBalance >= 0 ? "+" : ""}{fmt(closingAmount - cashBalance)}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCloseDialog(false)}>Cancelar</Button>
            <Button variant="destructive" disabled={closeCash.isPending} onClick={() => closeCash.mutate()}>
              {closeCash.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Fechar Caixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cash movement dialog */}
      <CashMovementDialog
        open={showMovement}
        onClose={() => setShowMovement(false)}
        onConfirm={(type, amount, reason) => addMovement.mutate({ type, amount, reason })}
        isProcessing={addMovement.isPending}
      />
    </div>
  );
}
