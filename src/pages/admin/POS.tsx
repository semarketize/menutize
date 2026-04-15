import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useProducts, Product, OptionGroup } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useToast } from "@/hooks/use-toast";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";
import { OperatorSelector } from "@/components/pos/OperatorSelector";
import { POSProductGrid } from "@/components/pos/POSProductGrid";
import { POSCart, POSCartItem } from "@/components/pos/POSCart";
import { POSProductOptionsDialog } from "@/components/pos/POSProductOptionsDialog";
import { PaymentDialog } from "@/components/pos/PaymentDialog";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { isSaleActiveToday } from "@/lib/sale-utils";

export default function POS() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { products } = useProducts();
  const { categories } = useCategories();
  const { printOrder: thermalPrint, isConnected: printerConnected } = useThermalPrinter();

  const [operator, setOperator] = useState<{ id: string; name: string } | null>(null);
  const [cartItems, setCartItems] = useState<POSCartItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [showPayment, setShowPayment] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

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
    queryKey: ["open_cash_register", restaurant?.id, operator?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("restaurant_id", restaurant!.id)
        .eq("operator_id", user!.id)
        .eq("status", "open")
        .maybeSingle();
      return data;
    },
    enabled: !!restaurant?.id && !!operator && !!user,
  });

  const handleProductClick = useCallback((product: Product) => {
    const groups: OptionGroup[] = (product.option_groups as unknown as OptionGroup[]) || [];
    const comboGroups = (product.combo_groups as unknown as any[]) || [];
    const isCombo = product.is_combo && comboGroups.length > 0;
    if (groups.length > 0 || isCombo) {
      // Has options or is combo — show dialog
      setSelectedProduct(product);
    } else {
      // No options — add directly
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

      // Print receipt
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

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-background">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold">PDV</h1>
          <span className="text-sm text-muted-foreground">• {operator.name}</span>
          {!openRegister && (
            <span className="text-xs text-destructive font-medium">(Caixa não aberto)</span>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setOperator(null)}>
          <LogOut className="h-4 w-4 mr-1" />
          Trocar
        </Button>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 p-4 overflow-hidden">
          <POSProductGrid products={products} categories={categories} onAdd={handleProductClick} />
        </div>
        <div className="w-80 shrink-0">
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
    </div>
  );
}
