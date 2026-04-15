import { useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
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
  BarChart3,
} from "lucide-react";
import { isSaleActiveToday } from "@/lib/sale-utils";
import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function POS() {
  const navigate = useNavigate();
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
      const cashTotal = orders.filter((o) => o.payment_method === "cash").reduce((s, o) => s + Number(o.total_amount), 0);
      return { total, count, avgTicket, cashTotal };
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
      const movDeposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
      const movWithdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);

      // Include cash sales from ALL channels during this shift
      const { data: cashSales } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurant!.id)
        .eq("payment_method", "cash" as any)
        .neq("status", "cancelled")
        .gte("created_at", openRegister!.opened_at);
      const totalCashSales = (cashSales || []).reduce((s, o) => s + Number(o.total_amount), 0);

      const expected = Number(openRegister.opening_amount) + movDeposits - movWithdrawals + totalCashSales;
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
            deposits: movDeposits,
            withdrawals: movWithdrawals,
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
    mutationFn: async ({ type, amount, reason, category }: { type: "withdrawal" | "deposit"; amount: number; reason: string; category?: string }) => {
      if (!openRegister) throw new Error("Caixa não aberto");
      const { error } = await supabase.from("cash_movements").insert({
        cash_register_id: openRegister.id,
        type: type as any,
        amount,
        reason,
        category,
        operator_id: user!.id,
      } as any);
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
  // Cash sales during shift
  const shiftCashSales = useMemo(() => {
    if (!shiftSales) return 0;
    return 0; // shiftSales doesn't break down by payment_method, use dedicated query
  }, [shiftSales]);

  // Query cash-only sales for balance
  const { data: cashOnlySales = 0 } = useQuery({
    queryKey: ["cash_only_sales", openRegister?.id, restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurant!.id)
        .eq("payment_method", "cash" as any)
        .neq("status", "cancelled")
        .gte("created_at", openRegister!.opened_at);
      if (error) throw error;
      return (data || []).reduce((s, o) => s + Number(o.total_amount), 0);
    },
    enabled: !!openRegister?.id && !!restaurant?.id,
    staleTime: 1000 * 30,
    refetchInterval: 1000 * 60,
  });

  const cashBalance = openRegister
    ? Number(openRegister.opening_amount) + deposits - withdrawals + cashOnlySales
    : 0;

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b bg-gradient-to-r from-card to-muted/30 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-none">Ponto de Venda</h1>
              <p className="text-[10px] text-muted-foreground mt-0.5">Venda no balcão</p>
            </div>
          </div>
          <div className="h-6 w-px bg-border/60 mx-1" />
          <div className="flex items-center gap-2 min-w-0">
            <Avatar className="h-6 w-6 shrink-0">
              <AvatarFallback className="bg-primary text-primary-foreground text-[10px] font-bold">
                {operator.name[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium truncate">{operator.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!openRegister ? (
            <Button size="sm" onClick={() => setShowOpenDialog(true)} className="gap-1.5 shadow-sm">
              <Unlock className="h-3.5 w-3.5" />
              Abrir Caixa
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:text-emerald-800 dark:hover:text-emerald-200">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span className="text-xs">Caixa</span>
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5 font-mono bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border-0">
                    {fmt(cashBalance)}
                  </Badge>
                  <ChevronDown className="h-3 w-3 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  Aberto às {format(new Date(openRegister.opened_at), "HH:mm")}
                </div>
                <DropdownMenuSeparator />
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
                <DropdownMenuItem onClick={() => navigate("/admin/cash-report")} className="gap-2">
                  <BarChart3 className="h-4 w-4" />
                  Ver Relatório
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowCloseDialog(true)} className="gap-2 text-destructive focus:text-destructive">
                  <Lock className="h-4 w-4" />
                  Fechar Caixa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button variant="ghost" size="sm" onClick={() => setOperator(null)} className="text-muted-foreground hover:text-foreground gap-1">
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline text-xs">Trocar</span>
          </Button>
        </div>
      </div>

      {/* Cash not open warning */}
      {!openRegister && (
        <div className="bg-primary/5 border-b border-primary/10 px-4 py-1.5 flex items-center justify-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-sm text-primary/80">
            <Lock className="h-3.5 w-3.5" />
            <span className="font-medium">Caixa fechado</span>
            <span className="text-muted-foreground">—</span>
            <button onClick={() => setShowOpenDialog(true)} className="font-semibold text-primary hover:underline underline-offset-2">
              Abrir agora
            </button>
          </div>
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
        onConfirm={(type, amount, reason, category) => addMovement.mutate({ type, amount, reason, category })}
        isProcessing={addMovement.isPending}
      />
    </div>
  );
}
