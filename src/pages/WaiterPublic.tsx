import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Loader2,
  Lock,
  UtensilsCrossed,
  Plus,
  Minus,
  Search,
  ArrowLeft,
  Info,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { TableSelector } from "@/components/waiter/TableSelector";
import { TableAccount } from "@/components/waiter/TableAccount";
import { WaiterCart, WaiterCartDetail, type WaiterCartItem } from "@/components/waiter/WaiterCart";
import { sanitizeWaiterOrderPayload } from "@/lib/waiter-guards";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Category = Tables<"categories">;

interface OptionGroup {
  name: string;
  type: "single" | "multiple";
  required: boolean;
  min?: number;
  max?: number;
  options: { name: string; price: number }[];
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function WaiterPublic() {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const { toast } = useToast();

  const [authenticated, setAuthenticated] = useState(false);
  const [code, setCode] = useState("");
  const [selectedTable, setSelectedTable] = useState("");
  const [view, setView] = useState<"tables" | "menu" | "account">("tables");
  const [cart, setCart] = useState<WaiterCartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalQuantity, setModalQuantity] = useState(1);
  const [modalSelections, setModalSelections] = useState<Record<string, string[]>>({});
  const [modalObservations, setModalObservations] = useState("");

  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch restaurant
  const { data: restaurant, isLoading: loadingRestaurant } = useResolvedRestaurant(slugOrId);
  const restaurantId = restaurant?.id;

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ["waiter-categories", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .eq("is_active", true)
        .order("order_index");
      if (error) throw error;
      return data as Category[];
    },
    enabled: !!restaurantId && authenticated,
  });

  // Fetch products
  const { data: products = [] } = useQuery({
    queryKey: ["waiter-products", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
    enabled: !!restaurantId && authenticated,
  });

  // Check if selected table is occupied
  const { data: tableHasOrders = false, refetch: refetchTableStatus } = useQuery({
    queryKey: ["waiter-table-occupied", restaurantId, selectedTable],
    queryFn: async () => {
      if (!selectedTable) return false;
      const { count, error } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId!)
        .eq("table_number", selectedTable)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"]);
      if (error) throw error;
      return (count || 0) > 0;
    },
    enabled: !!restaurantId && !!selectedTable && authenticated,
  });

  // Loading
  if (loadingRestaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <UtensilsCrossed className="h-12 w-12 mx-auto text-muted-foreground" />
          <h1 className="text-xl font-bold">Restaurante não encontrado</h1>
        </div>
      </div>
    );
  }

  if (!restaurant.waiter_access_enabled) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <Lock className="h-12 w-12 mx-auto text-muted-foreground" />
          <h1 className="text-xl font-bold">Modo garçom desativado</h1>
          <p className="text-muted-foreground">O acesso de garçom está desativado para este restaurante.</p>
        </div>
      </div>
    );
  }

  // Auth screen
   if (!authenticated) {
    const handleAuth = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("verify-waiter-code", {
          body: { restaurant_id: restaurant.id, code },
        });
        if (error) throw error;
        if (data?.valid) {
          setAuthenticated(true);
        } else {
          toast({ title: "Código incorreto", variant: "destructive" });
        }
      } catch {
        toast({ title: "Erro ao verificar código", variant: "destructive" });
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader className="text-center">
            {restaurant.logo_url ? (
              <img src={restaurant.logo_url} alt={restaurant.name} className="h-16 w-16 rounded-xl mx-auto mb-2 object-cover" />
            ) : (
              <div className="h-16 w-16 rounded-xl mx-auto mb-2 bg-primary flex items-center justify-center">
                <span className="text-2xl font-bold text-primary-foreground">{restaurant.name.charAt(0)}</span>
              </div>
            )}
            <CardTitle className="text-lg">{restaurant.name}</CardTitle>
            <p className="text-sm text-muted-foreground">Modo Garçom</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Código de acesso</Label>
              <Input
                type="password"
                placeholder="Digite o código"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAuth()}
                className="text-center text-lg tracking-widest"
              />
            </div>
            <Button className="w-full" onClick={handleAuth}>
              <Lock className="h-4 w-4 mr-2" /> Entrar
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Handle table selection
  const handleSelectTable = (table: string) => {
    setSelectedTable(table);
    setCart([]);
    setCustomerName("");
    // Check if occupied → show account, else → show menu
    // We need a slight delay for the query to update
    setTimeout(() => {
      refetchTableStatus().then((result) => {
        if (result.data) {
          setView("account");
        } else {
          setView("menu");
        }
      });
    }, 100);
  };

  const handleBackToTables = () => {
    setSelectedTable("");
    setView("tables");
    setCart([]);
  };

  // Product filtering
  const filteredProducts = products.filter((p) => {
    const matchesCategory = !categoryFilter || p.category_id === categoryFilter;
    const matchesSearch = !searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Product modal logic
  const openProductModal = (product: Product) => {
    const groups = (product.option_groups as unknown as OptionGroup[]) || [];
    if (groups.length === 0) {
      addToCart({
        productId: product.id,
        name: product.name,
        price: product.is_on_sale && product.sale_price != null ? product.sale_price : product.price,
        quantity: 1,
        image_url: product.image_url,
        options: [],
      });
      return;
    }
    setSelectedProduct(product);
    setModalQuantity(1);
    setModalSelections({});
    setModalObservations("");
    setProductModalOpen(true);
  };

  const addToCart = (item: WaiterCartItem) => {
    setCart((prev) => {
      const key = `${item.productId}-${JSON.stringify(item.options)}`;
      const existing = prev.find((i) => `${i.productId}-${JSON.stringify(i.options)}` === key);
      if (existing) {
        return prev.map((i) =>
          `${i.productId}-${JSON.stringify(i.options)}` === key
            ? { ...i, quantity: i.quantity + item.quantity }
            : i
        );
      }
      return [...prev, item];
    });
  };

  const modalGroups = selectedProduct
    ? ((selectedProduct.option_groups as unknown as OptionGroup[]) || [])
    : [];
  const modalBasePrice = selectedProduct
    ? selectedProduct.is_on_sale && selectedProduct.sale_price != null
      ? selectedProduct.sale_price
      : selectedProduct.price
    : 0;
  const modalOptionsPrice = Object.entries(modalSelections).reduce((sum, [groupName, selected]) => {
    const group = modalGroups.find((g) => g.name === groupName);
    if (!group) return sum;
    return sum + selected.reduce((s, optName) => {
      const opt = group.options.find((o) => o.name === optName);
      return s + (opt?.price || 0);
    }, 0);
  }, 0);
  const modalTotal = (modalBasePrice + modalOptionsPrice) * modalQuantity;

  const canAddModal = () => {
    if (!selectedProduct) return false;
    const groups = (selectedProduct.option_groups as unknown as OptionGroup[]) || [];
    return groups.filter((g) => g.required).every((g) => {
      const sel = modalSelections[g.name] || [];
      return sel.length >= (g.min || 1);
    });
  };

  const handleModalAdd = () => {
    if (!selectedProduct) return;
    const cartOptions: { groupName: string; name: string; price: number }[] = [];
    Object.entries(modalSelections).forEach(([groupName, selected]) => {
      const group = modalGroups.find((g) => g.name === groupName);
      if (!group) return;
      selected.forEach((optName) => {
        const opt = group.options.find((o) => o.name === optName);
        cartOptions.push({ groupName, name: optName, price: opt?.price || 0 });
      });
    });
    addToCart({
      productId: selectedProduct.id,
      name: selectedProduct.name,
      price: modalBasePrice,
      quantity: modalQuantity,
      image_url: selectedProduct.image_url,
      options: cartOptions,
      observations: modalObservations || undefined,
    });
    setProductModalOpen(false);
    setSelectedProduct(null);
  };

  const handleSingleSelect = (groupName: string, value: string) => {
    setModalSelections((prev) => ({ ...prev, [groupName]: [value] }));
  };

  const handleMultiToggle = (groupName: string, optName: string, max?: number) => {
    setModalSelections((prev) => {
      const current = prev[groupName] || [];
      if (current.includes(optName)) {
        return { ...prev, [groupName]: current.filter((n) => n !== optName) };
      }
      if (max && current.length >= max) return prev;
      return { ...prev, [groupName]: [...current, optName] };
    });
  };

  const removeFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const updateQty = (index: number, qty: number) => {
    if (qty <= 0) return removeFromCart(index);
    setCart((prev) => prev.map((item, i) => (i === index ? { ...item, quantity: qty } : item)));
  };

  const cartTotal = cart.reduce((s, i) => {
    const optionsPrice = i.options.reduce((os, o) => os + o.price, 0);
    return s + (i.price + optionsPrice) * i.quantity;
  }, 0);

  const handleSubmit = async () => {
    if (!selectedTable || cart.length === 0) return;
    setSubmitting(true);
    try {
      const newItems = cart.map((i) => ({
        product_id: i.productId,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
        options: i.options,
        observations: i.observations || "",
      }));

      // Check if there's already an active order for this table
      const { data: existingOrder } = await supabase
        .from("orders")
        .select("id, items, subtotal, total_amount")
        .eq("restaurant_id", restaurant.id)
        .eq("table_number", selectedTable)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (existingOrder) {
        // Accumulate items into existing order
        const existingItems = (existingOrder.items as any[]) || [];
        const newSubtotal = Number(existingOrder.subtotal) + cartTotal;
        const newTotal = Number(existingOrder.total_amount) + cartTotal;

        const { error } = await supabase.rpc("add_items_to_table_order", {
          _order_id: existingOrder.id,
          _new_items: JSON.stringify(newItems),
          _new_subtotal: newSubtotal,
          _new_total: newTotal,
          _customer_name: customerName || null,
        });
        if (error) throw error;
      } else {
        // Create new order — pedidos do garçom são SEMPRE presenciais.
        // Sanitizamos o payload para garantir que nenhum campo de pagamento
        // online seja persistido por engano (defesa em profundidade).
        const insertPayload = sanitizeWaiterOrderPayload({
          restaurant_id: restaurant.id,
          order_type: "dine_in" as const,
          items: newItems as any,
          subtotal: cartTotal,
          total_amount: cartTotal,
          table_number: selectedTable,
          customer_name: customerName || `Mesa ${selectedTable}`,
          status: "pending" as const,
        });
        const { error } = await supabase.from("orders").insert([insertPayload]);
        if (error) throw error;
      }

      toast({ title: `Itens adicionados à Mesa ${selectedTable}!` });
      setCart([]);
      setCustomerName("");
      setOrderDialogOpen(false);
      refetchTableStatus();
      setView("account");
    } catch (err: any) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background border-b px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          {view !== "tables" && (
            <Button variant="ghost" size="icon" onClick={handleBackToTables} className="shrink-0">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {restaurant.logo_url ? (
              <img src={restaurant.logo_url} alt="" className="h-8 w-8 rounded-lg object-cover" />
            ) : (
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
                <span className="text-sm font-bold text-primary-foreground">{restaurant.name.charAt(0)}</span>
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-bold text-sm truncate">{restaurant.name}</h1>
              <p className="text-xs text-muted-foreground">
                {view === "tables" && "Selecione uma mesa"}
                {view === "menu" && `Mesa ${selectedTable} · Cardápio`}
                {view === "account" && `Mesa ${selectedTable} · Conta`}
              </p>
            </div>
          </div>
          {selectedTable && view === "menu" && (
            <Badge variant="outline" className="shrink-0">Mesa {selectedTable}</Badge>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto p-4 space-y-4 pb-24">
        {/* TABLE SELECTION VIEW */}
        {view === "tables" && (
          <TableSelector
            restaurantId={restaurant.id}
            totalTables={restaurant.total_tables || 10}
            selectedTable={selectedTable}
            onSelectTable={handleSelectTable}
          />
        )}

        {/* ACCOUNT VIEW */}
        {view === "account" && selectedTable && (
          <TableAccount
            restaurantId={restaurant.id}
            tableNumber={selectedTable}
            onAddMore={() => setView("menu")}
            onTableClosed={handleBackToTables}
          />
        )}

        {/* MENU VIEW */}
        {view === "menu" && selectedTable && (
          <>
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar produto..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Category filters */}
            <div className="flex gap-2 flex-wrap">
              <Button variant={!categoryFilter ? "default" : "outline"} size="sm" onClick={() => setCategoryFilter(null)}>
                Todas
              </Button>
              {categories.map((c) => (
                <Button key={c.id} variant={categoryFilter === c.id ? "default" : "outline"} size="sm" onClick={() => setCategoryFilter(c.id)}>
                  {c.name}
                </Button>
              ))}
            </div>

            {/* Product grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((p) => {
                const inCart = cart.filter((i) => i.productId === p.id);
                const totalInCart = inCart.reduce((s, i) => s + i.quantity, 0);
                const isOnSale = p.is_on_sale && p.sale_price != null;
                const isOutOfStock = p.stock_enabled && p.stock_quantity != null && p.stock_quantity === 0;
                return (
                  <Card
                    key={p.id}
                    className={`cursor-pointer hover:shadow-md transition-all overflow-hidden ${isOutOfStock ? "opacity-50 pointer-events-none" : ""}`}
                    onClick={() => !isOutOfStock && openProductModal(p)}
                  >
                    {p.image_url && (
                      <div className="h-24 overflow-hidden">
                        <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <CardContent className="p-3 space-y-1">
                      <p className="font-medium text-sm truncate">{p.name}</p>
                      <div className="flex items-center gap-1">
                        {isOnSale ? (
                          <>
                            <span className="text-xs line-through text-muted-foreground">{fmt(p.price)}</span>
                            <span className="font-bold text-primary text-sm">{fmt(p.sale_price!)}</span>
                          </>
                        ) : (
                          <span className="font-bold text-primary text-sm">{fmt(p.price)}</span>
                        )}
                      </div>
                      {isOutOfStock && <Badge variant="outline" className="text-xs">Esgotado</Badge>}
                      {totalInCart > 0 && (
                        <Badge variant="secondary" className="text-xs">{totalInCart}x no carrinho</Badge>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {filteredProducts.length === 0 && (
              <div className="text-center py-10 text-muted-foreground">Nenhum produto encontrado.</div>
            )}

            {/* Cart detail */}
            <WaiterCartDetail items={cart} onUpdateQty={updateQty} onRemove={removeFromCart} total={cartTotal} />
          </>
        )}
      </div>

      {/* Floating cart bar */}
      {view === "menu" && cart.length > 0 && (
        <WaiterCart
          items={cart}
          onUpdateQty={updateQty}
          onRemove={removeFromCart}
          onSubmit={() => setOrderDialogOpen(true)}
          total={cartTotal}
          tableNumber={selectedTable}
        />
      )}

      {/* Product detail modal */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] p-0">
          {selectedProduct?.image_url && (
            <div className="w-full h-40 overflow-hidden rounded-t-lg">
              <img src={selectedProduct.image_url} alt={selectedProduct.name} className="w-full h-full object-cover" />
            </div>
          )}
          <ScrollArea className="max-h-[calc(90vh-14rem)]">
            <div className="px-6 py-4 space-y-4">
              {selectedProduct && (
                <>
                  <div>
                    <DialogHeader>
                      <DialogTitle className="text-lg">{selectedProduct.name}</DialogTitle>
                    </DialogHeader>
                    {selectedProduct.description && (
                      <p className="text-sm text-muted-foreground mt-1">{selectedProduct.description}</p>
                    )}
                    <p className="text-lg font-bold mt-1">{fmt(modalBasePrice)}</p>
                  </div>

                  {modalGroups.map((group) => (
                    <div key={group.name} className="space-y-2">
                      <Separator />
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-sm">{group.name}</h4>
                        <div className="flex gap-1">
                          {group.required && <Badge variant="destructive" className="text-xs">Obrigatório</Badge>}
                          {group.type !== "single" && group.max && <Badge variant="outline" className="text-xs">Máx: {group.max}</Badge>}
                        </div>
                      </div>

                      {group.type === "single" ? (
                        <RadioGroup value={(modalSelections[group.name] || [])[0] || ""} onValueChange={(v) => handleSingleSelect(group.name, v)}>
                          {group.options.map((opt) => (
                            <div key={opt.name} className="flex items-center justify-between py-1">
                              <div className="flex items-center gap-2">
                                <RadioGroupItem value={opt.name} id={`wp-${group.name}-${opt.name}`} />
                                <Label htmlFor={`wp-${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                              </div>
                              {opt.price > 0 && <span className="text-sm text-muted-foreground">+{fmt(opt.price)}</span>}
                            </div>
                          ))}
                        </RadioGroup>
                      ) : (
                        <div className="space-y-1">
                          {group.options.map((opt) => {
                            const checked = (modalSelections[group.name] || []).includes(opt.name);
                            return (
                              <div key={opt.name} className="flex items-center justify-between py-1">
                                <div className="flex items-center gap-2">
                                  <Checkbox id={`wp-${group.name}-${opt.name}`} checked={checked} onCheckedChange={() => handleMultiToggle(group.name, opt.name, group.max)} />
                                  <Label htmlFor={`wp-${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                                </div>
                                {opt.price > 0 && <span className="text-sm text-muted-foreground">+{fmt(opt.price)}</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}

                  <div>
                    <Label className="text-sm">Observações</Label>
                    <Textarea placeholder="Ex: sem cebola, bem passado..." value={modalObservations} onChange={(e) => setModalObservations(e.target.value)} className="mt-1 resize-none" rows={2} />
                  </div>
                </>
              )}
            </div>
          </ScrollArea>

          <div className="px-6 pb-4 pt-2 space-y-3">
            <Separator />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="font-medium w-8 text-center">{modalQuantity}</span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setModalQuantity((q) => q + 1)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <Button onClick={handleModalAdd} disabled={!canAddModal()} size="lg">
                Adicionar {fmt(modalTotal)}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order confirmation dialog */}
      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirmar Pedido · Mesa {selectedTable}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nome do cliente (opcional)</Label>
              <Input placeholder="Nome" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <Separator />
            <div className="space-y-1 text-sm">
              {cart.map((item, idx) => {
                const optionsPrice = item.options.reduce((s, o) => s + o.price, 0);
                return (
                  <div key={idx} className="flex justify-between">
                    <span>{item.quantity}x {item.name}</span>
                    <span>{fmt((item.price + optionsPrice) * item.quantity)}</span>
                  </div>
                );
              })}
            </div>
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span className="text-primary">{fmt(cartTotal)}</span>
            </div>
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 p-2.5 text-xs text-amber-900 dark:text-amber-200">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                O pagamento é realizado no caixa. Esta interface não envia cobranças
                online nem mensagens de WhatsApp para o cliente.
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrderDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
