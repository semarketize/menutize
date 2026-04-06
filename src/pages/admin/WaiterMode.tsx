import { useState } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useCategories } from "@/hooks/useCategories";
import { useProducts, type Product, type OptionGroup } from "@/hooks/useProducts";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  Lock,
  UtensilsCrossed,
  Plus,
  Minus,
  ShoppingCart,
  Search,
  ClipboardList,
  Clock,
  Trash2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface CartItemOption {
  groupName: string;
  name: string;
  price: number;
}

interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string | null;
  options: CartItemOption[];
  observations?: string;
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: "Pendente", color: "bg-yellow-500" },
  confirmed: { label: "Confirmado", color: "bg-blue-500" },
  preparing: { label: "Preparando", color: "bg-orange-500" },
  ready: { label: "Pronto", color: "bg-green-500" },
  delivered: { label: "Entregue", color: "bg-muted" },
  cancelled: { label: "Cancelado", color: "bg-destructive" },
};

export default function WaiterMode() {
  const { restaurant, isLoading } = useRestaurant();
  const { toast } = useToast();
  const [authenticated, setAuthenticated] = useState(false);
  const [code, setCode] = useState("");
  const [selectedTable, setSelectedTable] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const { categories } = useCategories();
  const { products } = useProducts();
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("menu");

  // Product modal state
  const [modalQuantity, setModalQuantity] = useState(1);
  const [modalSelections, setModalSelections] = useState<Record<string, string[]>>({});
  const [modalObservations, setModalObservations] = useState("");

  // Active orders for selected table
  const { data: tableOrders = [], refetch: refetchOrders } = useQuery({
    queryKey: ["waiter-table-orders", restaurant?.id, selectedTable],
    queryFn: async () => {
      if (!restaurant?.id || !selectedTable) return [];
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .eq("table_number", selectedTable)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id && !!selectedTable,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Modo Garçom</h1>
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Configure seu restaurante primeiro.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!restaurant.waiter_access_enabled) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Modo Garçom</h1>
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            O modo garçom está desativado. Ative em Configurações.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!authenticated) {
    const handleAuth = () => {
      if (code === restaurant.waiter_access_code) {
        setAuthenticated(true);
      } else {
        toast({ title: "Código incorreto", variant: "destructive" });
      }
    };
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Modo Garçom</h1>
        <Card className="max-w-sm mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" /> Acesso
            </CardTitle>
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
              />
            </div>
            <Button className="w-full" onClick={handleAuth}>
              Entrar
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tables = Array.from({ length: restaurant.total_tables || 10 }, (_, i) => String(i + 1));

  // Filter products
  const filteredProducts = products.filter((p: Product) => {
    if (!p.is_active) return false;
    const matchesCategory = !categoryFilter || p.category_id === categoryFilter;
    const matchesSearch =
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Open product modal
  const openProductModal = (product: Product) => {
    const groups = (product.option_groups as unknown as OptionGroup[]) || [];
    if (groups.length === 0) {
      // No options, add directly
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

  const addToCart = (item: CartItem) => {
    setCart((prev) => {
      // Generate unique key from product + options
      const key = `${item.productId}-${JSON.stringify(item.options)}`;
      const existing = prev.find(
        (i) => `${i.productId}-${JSON.stringify(i.options)}` === key
      );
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

  const handleModalAdd = () => {
    if (!selectedProduct) return;
    const groups = (selectedProduct.option_groups as unknown as OptionGroup[]) || [];
    const isOnSale = selectedProduct.is_on_sale && selectedProduct.sale_price != null;
    const basePrice = isOnSale ? selectedProduct.sale_price! : selectedProduct.price;

    const cartOptions: CartItemOption[] = [];
    Object.entries(modalSelections).forEach(([groupName, selected]) => {
      const group = groups.find((g) => g.name === groupName);
      if (!group) return;
      selected.forEach((optName) => {
        const opt = group.options.find((o) => o.name === optName);
        cartOptions.push({ groupName, name: optName, price: opt?.price || 0 });
      });
    });

    addToCart({
      productId: selectedProduct.id,
      name: selectedProduct.name,
      price: basePrice,
      quantity: modalQuantity,
      image_url: selectedProduct.image_url,
      options: cartOptions,
      observations: modalObservations || undefined,
    });

    setProductModalOpen(false);
    setSelectedProduct(null);
  };

  const canAddModal = () => {
    if (!selectedProduct) return false;
    const groups = (selectedProduct.option_groups as unknown as OptionGroup[]) || [];
    return groups.filter((g) => g.required).every((g) => {
      const sel = modalSelections[g.name] || [];
      return sel.length >= (g.min || 1);
    });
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
    if (!selectedTable) {
      toast({ title: "Selecione uma mesa", variant: "destructive" });
      return;
    }
    if (cart.length === 0) {
      toast({ title: "Carrinho vazio", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const orderItems = cart.map((i) => ({
        product_id: i.productId,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
        options: i.options,
        observations: i.observations || "",
      }));
      const { error } = await supabase.from("orders").insert([{
        restaurant_id: restaurant.id,
        order_type: "dine_in" as const,
        items: orderItems as any,
        subtotal: cartTotal,
        total_amount: cartTotal,
        table_number: selectedTable,
        customer_name: customerName || `Mesa ${selectedTable}`,
        status: "confirmed" as const,
      }]);
      if (error) throw error;
      toast({ title: `Pedido criado para Mesa ${selectedTable}!` });
      setCart([]);
      setCustomerName("");
      setOrderDialogOpen(false);
      refetchOrders();
    } catch (err: any) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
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
    return (
      sum +
      selected.reduce((s, optName) => {
        const opt = group.options.find((o) => o.name === optName);
        return s + (opt?.price || 0);
      }, 0)
    );
  }, 0);
  const modalTotal = (modalBasePrice + modalOptionsPrice) * modalQuantity;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <UtensilsCrossed className="h-6 w-6" /> Modo Garçom
        </h1>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <Badge variant="secondary" className="text-sm">
              {fmt(cartTotal)}
            </Badge>
          )}
          <Button onClick={() => setOrderDialogOpen(true)} disabled={cart.length === 0}>
            <ShoppingCart className="h-4 w-4 mr-2" /> Enviar ({cart.length})
          </Button>
        </div>
      </div>

      {/* Table selection */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Mesa selecionada</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap gap-2">
            {tables.map((t) => {
              const hasActiveOrders =
                selectedTable === t
                  ? tableOrders.length > 0
                  : false; // Only check for currently selected
              return (
                <Button
                  key={t}
                  variant={selectedTable === t ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedTable(t)}
                  className="relative"
                >
                  {t}
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Tabs: Menu / Active Orders */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="menu" className="gap-1">
            <ShoppingCart className="h-4 w-4" /> Cardápio
          </TabsTrigger>
          <TabsTrigger value="orders" className="gap-1">
            <ClipboardList className="h-4 w-4" /> Pedidos da Mesa
            {tableOrders.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 min-w-5 text-xs">
                {tableOrders.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="menu" className="space-y-4 mt-4">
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
          <div className="flex gap-2 flex-wrap items-center">
            <Button
              variant={!categoryFilter ? "default" : "outline"}
              size="sm"
              onClick={() => setCategoryFilter(null)}
            >
              Todas
            </Button>
            {categories.map((c) => (
              <Button
                key={c.id}
                variant={categoryFilter === c.id ? "default" : "outline"}
                size="sm"
                onClick={() => setCategoryFilter(c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>

          {/* Product grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredProducts.map((p: Product) => {
              const inCart = cart.filter((i) => i.productId === p.id);
              const totalInCart = inCart.reduce((s, i) => s + i.quantity, 0);
              const isOnSale = p.is_on_sale && p.sale_price != null;
              return (
                <Card
                  key={p.id}
                  className="cursor-pointer hover:shadow-md transition-shadow overflow-hidden"
                  onClick={() => openProductModal(p)}
                >
                  {p.image_url && (
                    <div className="h-24 overflow-hidden">
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <CardContent className="p-3 space-y-1">
                    <p className="font-medium text-sm truncate">{p.name}</p>
                    <div className="flex items-center gap-1">
                      {isOnSale ? (
                        <>
                          <span className="text-xs line-through text-muted-foreground">
                            {fmt(p.price)}
                          </span>
                          <span className="font-bold text-primary text-sm">
                            {fmt(p.sale_price!)}
                          </span>
                        </>
                      ) : (
                        <span className="font-bold text-primary text-sm">{fmt(p.price)}</span>
                      )}
                    </div>
                    {p.stock_enabled && p.stock_quantity != null && p.stock_quantity <= 5 && (
                      <Badge variant="outline" className="text-xs">
                        {p.stock_quantity === 0 ? "Esgotado" : `${p.stock_quantity} restantes`}
                      </Badge>
                    )}
                    {totalInCart > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        {totalInCart}x no carrinho
                      </Badge>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {filteredProducts.length === 0 && (
            <div className="text-center py-10 text-muted-foreground">Nenhum produto encontrado.</div>
          )}

          {/* Cart summary */}
          {cart.length > 0 && (
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="text-sm font-medium">
                  Carrinho ({cart.length} {cart.length === 1 ? "item" : "itens"})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {cart.map((item, idx) => {
                  const optionsPrice = item.options.reduce((s, o) => s + o.price, 0);
                  const itemTotal = (item.price + optionsPrice) * item.quantity;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium truncate block">{item.name}</span>
                          {item.options.length > 0 && (
                            <span className="text-xs text-muted-foreground">
                              {item.options.map((o) => o.name).join(", ")}
                            </span>
                          )}
                          {item.observations && (
                            <span className="text-xs text-muted-foreground block italic">
                              Obs: {item.observations}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => updateQty(idx, item.quantity - 1)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-6 text-center text-sm">{item.quantity}</span>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => updateQty(idx, item.quantity + 1)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                          <span className="text-sm font-medium w-20 text-right">{fmt(itemTotal)}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => removeFromCart(idx)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <Separator />
                <div className="flex justify-between font-bold">
                  <span>Total</span>
                  <span className="text-primary">{fmt(cartTotal)}</span>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="orders" className="space-y-4 mt-4">
          {!selectedTable ? (
            <div className="text-center py-10 text-muted-foreground">
              Selecione uma mesa para ver os pedidos ativos.
            </div>
          ) : tableOrders.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              Nenhum pedido ativo para a Mesa {selectedTable}.
            </div>
          ) : (
            tableOrders.map((order) => {
              const items = (order.items as any[]) || [];
              const st = STATUS_MAP[order.status] || STATUS_MAP.pending;
              return (
                <Card key={order.id}>
                  <CardHeader className="py-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-medium">
                        Pedido #{order.order_number}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge className={`${st.color} text-white text-xs`}>{st.label}</Badge>
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {format(new Date(order.created_at), "HH:mm")}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-1">
                    {items.map((item: any, idx: number) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span>
                          {item.quantity}x {item.name}
                          {item.options?.length > 0 && (
                            <span className="text-xs text-muted-foreground ml-1">
                              ({item.options.map((o: any) => o.name).join(", ")})
                            </span>
                          )}
                        </span>
                        <span className="text-muted-foreground">
                          {fmt((item.price + (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0)) * item.quantity)}
                        </span>
                      </div>
                    ))}
                    <Separator />
                    <div className="flex justify-between font-bold text-sm">
                      <span>Total</span>
                      <span className="text-primary">{fmt(Number(order.total_amount))}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>
      </Tabs>

      {/* Product detail modal (for items with options) */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] p-0">
          {selectedProduct?.image_url && (
            <div className="w-full h-40 overflow-hidden rounded-t-lg">
              <img
                src={selectedProduct.image_url}
                alt={selectedProduct.name}
                className="w-full h-full object-cover"
              />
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
                      <p className="text-sm text-muted-foreground mt-1">
                        {selectedProduct.description}
                      </p>
                    )}
                    <p className="text-lg font-bold mt-1">{fmt(modalBasePrice)}</p>
                  </div>

                  {modalGroups.map((group) => (
                    <div key={group.name} className="space-y-2">
                      <Separator />
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-sm">{group.name}</h4>
                        <div className="flex gap-1">
                          {group.required && (
                            <Badge variant="destructive" className="text-xs">
                              Obrigatório
                            </Badge>
                          )}
                          {group.type !== "single" && group.max && (
                            <Badge variant="outline" className="text-xs">
                              Máx: {group.max}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {group.type === "single" ? (
                        <RadioGroup
                          value={(modalSelections[group.name] || [])[0] || ""}
                          onValueChange={(v) => handleSingleSelect(group.name, v)}
                        >
                          {group.options.map((opt) => (
                            <div key={opt.name} className="flex items-center justify-between py-1">
                              <div className="flex items-center gap-2">
                                <RadioGroupItem
                                  value={opt.name}
                                  id={`w-${group.name}-${opt.name}`}
                                />
                                <Label
                                  htmlFor={`w-${group.name}-${opt.name}`}
                                  className="font-normal cursor-pointer"
                                >
                                  {opt.name}
                                </Label>
                              </div>
                              {opt.price > 0 && (
                                <span className="text-sm text-muted-foreground">
                                  +{fmt(opt.price)}
                                </span>
                              )}
                            </div>
                          ))}
                        </RadioGroup>
                      ) : (
                        <div className="space-y-1">
                          {group.options.map((opt) => {
                            const checked = (modalSelections[group.name] || []).includes(opt.name);
                            return (
                              <div
                                key={opt.name}
                                className="flex items-center justify-between py-1"
                              >
                                <div className="flex items-center gap-2">
                                  <Checkbox
                                    id={`w-${group.name}-${opt.name}`}
                                    checked={checked}
                                    onCheckedChange={() =>
                                      handleMultiToggle(group.name, opt.name, group.max)
                                    }
                                  />
                                  <Label
                                    htmlFor={`w-${group.name}-${opt.name}`}
                                    className="font-normal cursor-pointer"
                                  >
                                    {opt.name}
                                  </Label>
                                </div>
                                {opt.price > 0 && (
                                  <span className="text-sm text-muted-foreground">
                                    +{fmt(opt.price)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}

                  <div>
                    <Label className="text-sm">Observações</Label>
                    <Textarea
                      placeholder="Ex: sem cebola, bem passado..."
                      value={modalObservations}
                      onChange={(e) => setModalObservations(e.target.value)}
                      className="mt-1 resize-none"
                      rows={2}
                    />
                  </div>
                </>
              )}
            </div>
          </ScrollArea>

          <div className="px-6 pb-4 pt-2 space-y-3">
            <Separator />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="font-medium w-8 text-center">{modalQuantity}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setModalQuantity((q) => q + 1)}
                >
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
            <DialogTitle>Confirmar Pedido</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-sm">
              Mesa: <strong>{selectedTable}</strong>
            </div>
            <div className="space-y-1">
              <Label>Nome do cliente (opcional)</Label>
              <Input
                placeholder="Nome"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <Separator />
            <div className="space-y-1 text-sm">
              {cart.map((item, idx) => {
                const optionsPrice = item.options.reduce((s, o) => s + o.price, 0);
                return (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {item.quantity}x {item.name}
                    </span>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrderDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
