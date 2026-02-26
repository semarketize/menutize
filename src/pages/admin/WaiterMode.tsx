import { useState } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useCategories } from "@/hooks/useCategories";
import { useProducts, type Product } from "@/hooks/useProducts";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Loader2, Lock, UtensilsCrossed, Plus, Minus, ShoppingCart } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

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
  const { categories } = useCategories();
  const { products } = useProducts();
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!restaurant) {
    return <div className="space-y-6"><h1 className="text-3xl font-bold">Modo Garçom</h1>
      <Card><CardContent className="py-10 text-center text-muted-foreground">Configure seu restaurante primeiro.</CardContent></Card></div>;
  }

  if (!restaurant.waiter_access_enabled) {
    return <div className="space-y-6"><h1 className="text-3xl font-bold">Modo Garçom</h1>
      <Card><CardContent className="py-10 text-center text-muted-foreground">O modo garçom está desativado. Ative em Configurações.</CardContent></Card></div>;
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
          <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="h-5 w-5" /> Acesso</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Código de acesso</Label>
              <Input type="password" placeholder="Digite o código" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAuth()} />
            </div>
            <Button className="w-full" onClick={handleAuth}>Entrar</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tables = Array.from({ length: restaurant.total_tables || 10 }, (_, i) => String(i + 1));
  const filteredProducts = categoryFilter ? products.filter((p: any) => p.category_id === categoryFilter) : products;

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) return prev.map((i) => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { productId: product.id, name: product.name, price: product.price, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, qty: number) => {
    if (qty <= 0) setCart((prev) => prev.filter((i) => i.productId !== productId));
    else setCart((prev) => prev.map((i) => i.productId === productId ? { ...i, quantity: qty } : i));
  };

  const cartTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);

  const handleSubmit = async () => {
    if (!selectedTable) { toast({ title: "Selecione uma mesa", variant: "destructive" }); return; }
    if (cart.length === 0) { toast({ title: "Carrinho vazio", variant: "destructive" }); return; }
    setSubmitting(true);
    try {
      const orderItems = cart.map((i) => ({ productId: i.productId, name: i.name, price: i.price, quantity: i.quantity, options: [] }));
      const { error } = await supabase.from("orders").insert({
        restaurant_id: restaurant.id,
        order_type: "dine_in" as const,
        items: orderItems,
        subtotal: cartTotal,
        total_amount: cartTotal,
        table_number: selectedTable,
        customer_name: customerName || `Mesa ${selectedTable}`,
        status: "confirmed" as const,
      });
      if (error) throw error;
      toast({ title: `Pedido criado para Mesa ${selectedTable}!` });
      setCart([]);
      setCustomerName("");
      setOrderDialogOpen(false);
    } catch (err: any) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2"><UtensilsCrossed className="h-7 w-7" /> Modo Garçom</h1>
        <Button onClick={() => setOrderDialogOpen(true)} disabled={cart.length === 0}>
          <ShoppingCart className="h-4 w-4 mr-2" /> Enviar ({cart.length})
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Selecionar Mesa</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {tables.map((t) => (
              <Button key={t} variant={selectedTable === t ? "default" : "outline"} size="sm" onClick={() => setSelectedTable(t)}>
                Mesa {t}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2 flex-wrap items-center">
        <Button variant={!categoryFilter ? "default" : "outline"} size="sm" onClick={() => setCategoryFilter(null)}>Todas</Button>
        {categories.map((c) => (
          <Button key={c.id} variant={categoryFilter === c.id ? "default" : "outline"} size="sm" onClick={() => setCategoryFilter(c.id)}>
            {c.name}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {filteredProducts.map((p: any) => {
          const inCart = cart.find((i) => i.productId === p.id);
          return (
            <Card key={p.id} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => addToCart(p)}>
              <CardContent className="p-3 space-y-1">
                <p className="font-medium text-sm truncate">{p.name}</p>
                <p className="font-bold text-primary text-sm">{fmt(p.price)}</p>
                {inCart && <Badge variant="secondary" className="text-xs">{inCart.quantity}x no carrinho</Badge>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {cart.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Carrinho ({cart.length} itens)</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {cart.map((item) => (
              <div key={item.productId} className="flex items-center justify-between">
                <span className="text-sm font-medium">{item.name}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQty(item.productId, item.quantity - 1)}><Minus className="h-3 w-3" /></Button>
                  <span className="w-6 text-center text-sm">{item.quantity}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQty(item.productId, item.quantity + 1)}><Plus className="h-3 w-3" /></Button>
                  <span className="text-sm font-medium w-20 text-right">{fmt(item.price * item.quantity)}</span>
                </div>
              </div>
            ))}
            <Separator />
            <div className="flex justify-between font-bold"><span>Total</span><span className="text-primary">{fmt(cartTotal)}</span></div>
          </CardContent>
        </Card>
      )}

      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Confirmar Pedido</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="text-sm">Mesa: <strong>{selectedTable}</strong></div>
            <div className="space-y-1">
              <Label>Nome do cliente (opcional)</Label>
              <Input placeholder="Nome" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <Separator />
            <div className="flex justify-between font-bold"><span>Total</span><span className="text-primary">{fmt(cartTotal)}</span></div>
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
