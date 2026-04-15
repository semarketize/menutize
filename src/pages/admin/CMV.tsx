import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { format, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Pencil, Trash2, AlertTriangle, Search, Package, CalendarIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useCMV } from "@/hooks/useCMV";
import { IngredientDialog } from "@/components/admin/IngredientDialog";
import { RecipeEditor } from "@/components/admin/RecipeEditor";
import { PurchaseDialog } from "@/components/admin/PurchaseDialog";
import { CMVAnalysis } from "@/components/admin/CMVAnalysis";
import type { Ingredient, IngredientFormData, RecipeLineData } from "@/hooks/useCMV";

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function CMV() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const rid = restaurant?.id;

  const {
    ingredients, ingredientsLoading, upsertIngredient, deleteIngredient,
    recipes, recipesLoading, saveRecipe,
    purchasesQuery, createPurchase, deletePurchase,
  } = useCMV();

  // ── Shared date range ──
  const [startDate, setStartDate] = useState(() => subDays(new Date(), 30));
  const [endDate, setEndDate] = useState(() => new Date());

  // ── Ingredient dialog ──
  const [ingDialogOpen, setIngDialogOpen] = useState(false);
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [ingSearch, setIngSearch] = useState("");

  // ── Recipe editor ──
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [recipeProductId, setRecipeProductId] = useState("");
  const [recipeSearch, setRecipeSearch] = useState("");

  // ── Purchase dialog ──
  const [purchaseOpen, setPurchaseOpen] = useState(false);

  // ── Products query ──
  const productsQuery = useQuery({
    queryKey: ["products-cmv", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, price, is_active")
        .eq("restaurant_id", rid!)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data || [];
    },
  });
  const products = productsQuery.data || [];

  // ── Orders for CMV calculation ──
  const ordersQuery = useQuery({
    queryKey: ["orders-cmv", rid, format(startDate, "yyyy-MM-dd"), format(endDate, "yyyy-MM-dd")],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, items, status, total_amount, delivery_fee")
        .eq("restaurant_id", rid!)
        .gte("created_at", `${format(startDate, "yyyy-MM-dd")}T00:00:00`)
        .lte("created_at", `${format(endDate, "yyyy-MM-dd")}T23:59:59`)
        .in("status", ["confirmed", "preparing", "ready", "delivered"]);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: purchases = [], isLoading: purchasesLoading } = purchasesQuery(startDate, endDate);

  // Net revenue
  const netRevenue = useMemo(() => {
    return (ordersQuery.data || []).reduce((sum, o) => sum + (o.total_amount - (o.delivery_fee || 0)), 0);
  }, [ordersQuery.data]);

  // ── Filtered ingredients ──
  const filteredIngredients = useMemo(() => {
    if (!ingSearch) return ingredients;
    const q = ingSearch.toLowerCase();
    return ingredients.filter((i) => i.name.toLowerCase().includes(q) || (i.supplier || "").toLowerCase().includes(q));
  }, [ingredients, ingSearch]);

  // ── Product cost map for recipe tab ──
  const productCostMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of products) {
      const recipeLines = recipes.filter((r) => r.product_id === product.id);
      if (recipeLines.length === 0) continue;
      const cost = recipeLines.reduce((sum, r) => {
        const ing = ingredients.find((i) => i.id === r.ingredient_id);
        return sum + (ing ? ing.cost_per_unit * r.quantity : 0);
      }, 0);
      map.set(product.id, cost);
    }
    return map;
  }, [products, recipes, ingredients]);

  const filteredProducts = useMemo(() => {
    if (!recipeSearch) return products;
    const q = recipeSearch.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, recipeSearch]);

  const selectedProduct = products.find((p) => p.id === recipeProductId);

  const handleSaveIngredient = (data: IngredientFormData, id?: string) => {
    upsertIngredient.mutate({ id, data }, { onSuccess: () => { setIngDialogOpen(false); setEditingIng(null); } });
  };

  const handleSaveRecipe = (productId: string, lines: RecipeLineData[]) => {
    saveRecipe.mutate({ productId, lines }, { onSuccess: () => setRecipeOpen(false) });
  };

  const handleSavePurchase = (data: any) => {
    createPurchase.mutate(data, { onSuccess: () => setPurchaseOpen(false) });
  };

  const isLoading = ingredientsLoading || recipesLoading || productsQuery.isLoading;

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader title="CMV — Custo de Mercadoria Vendida" description="Gerencie insumos, fichas técnicas e analise seus custos" />

      {/* Date range for purchases & analysis */}
      <div className="flex flex-wrap items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="text-xs gap-1.5">
              <CalendarIcon className="h-3.5 w-3.5" />
              {format(startDate, "dd/MM/yy")} — {format(endDate, "dd/MM/yy")}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="range"
              selected={{ from: startDate, to: endDate }}
              onSelect={(range) => { if (range?.from) setStartDate(range.from); if (range?.to) setEndDate(range.to); }}
              locale={ptBR}
              numberOfMonths={2}
            />
          </PopoverContent>
        </Popover>
      </div>

      <Tabs defaultValue="ingredients">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="ingredients">Insumos</TabsTrigger>
          <TabsTrigger value="recipes">Fichas Técnicas</TabsTrigger>
          <TabsTrigger value="purchases">Compras</TabsTrigger>
          <TabsTrigger value="analysis">Análise CMV</TabsTrigger>
        </TabsList>

        {/* ── INSUMOS ── */}
        <TabsContent value="ingredients" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar insumo..." value={ingSearch} onChange={(e) => setIngSearch(e.target.value)} className="pl-8 h-9" />
            </div>
            <Button size="sm" onClick={() => { setEditingIng(null); setIngDialogOpen(true); }}>
              <Plus className="h-4 w-4 mr-1" /> Novo Insumo
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead className="text-right">Custo/Un.</TableHead>
                    <TableHead className="text-right">Estoque</TableHead>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredIngredients.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum insumo cadastrado</TableCell></TableRow>
                  )}
                  {filteredIngredients.map((ing) => {
                    const lowStock = ing.min_stock > 0 && ing.current_stock <= ing.min_stock;
                    return (
                      <TableRow key={ing.id}>
                        <TableCell className="font-medium text-sm">
                          {ing.name}
                          {!ing.is_active && <Badge variant="secondary" className="ml-2 text-[10px]">Inativo</Badge>}
                        </TableCell>
                        <TableCell className="text-sm">{ing.unit}</TableCell>
                        <TableCell className="text-right text-sm">{fmt(ing.cost_per_unit)}</TableCell>
                        <TableCell className="text-right text-sm">
                          <span className={cn(lowStock && "text-destructive font-semibold")}>
                            {ing.current_stock} {ing.unit}
                          </span>
                          {lowStock && <AlertTriangle className="inline ml-1 h-3.5 w-3.5 text-destructive" />}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{ing.supplier || "—"}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditingIng(ing); setIngDialogOpen(true); }}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteIngredient.mutate(ing.id)}>
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── FICHAS TÉCNICAS ── */}
        <TabsContent value="recipes" className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar produto..." value={recipeSearch} onChange={(e) => setRecipeSearch(e.target.value)} className="pl-8 h-9" />
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Preço</TableHead>
                    <TableHead className="text-right">Custo</TableHead>
                    <TableHead className="text-right">Margem</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-16" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((p) => {
                    const cost = productCostMap.get(p.id);
                    const hasRecipe = cost !== undefined;
                    const margin = hasRecipe && p.price > 0 ? ((p.price - cost!) / p.price) * 100 : null;
                    return (
                      <TableRow key={p.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setRecipeProductId(p.id); setRecipeOpen(true); }}>
                        <TableCell className="font-medium text-sm">{p.name}</TableCell>
                        <TableCell className="text-right text-sm">{fmt(p.price)}</TableCell>
                        <TableCell className="text-right text-sm">{hasRecipe ? fmt(cost!) : "—"}</TableCell>
                        <TableCell className="text-right">
                          {margin !== null ? (
                            <Badge variant={margin < 0 ? "destructive" : margin < 50 ? "secondary" : "default"} className="text-xs">
                              {margin.toFixed(1)}%
                            </Badge>
                          ) : "—"}
                        </TableCell>
                        <TableCell>
                          {hasRecipe ? (
                            <Badge variant="default" className="text-[10px] bg-emerald-600">Cadastrado</Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">Sem ficha</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="sm" className="text-xs">Editar</Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── COMPRAS ── */}
        <TabsContent value="purchases" className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setPurchaseOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Nova Compra
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Insumo</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Custo Un.</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead>NF</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchases.length === 0 && (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Nenhuma compra no período</TableCell></TableRow>
                  )}
                  {purchases.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-sm">{new Date(p.purchase_date).toLocaleDateString("pt-BR")}</TableCell>
                      <TableCell className="text-sm font-medium">{(p.ingredient as any)?.name || "—"}</TableCell>
                      <TableCell className="text-right text-sm">{p.quantity} {(p.ingredient as any)?.unit || ""}</TableCell>
                      <TableCell className="text-right text-sm">{fmt(p.unit_cost)}</TableCell>
                      <TableCell className="text-right text-sm font-medium">{fmt(p.total_cost)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.supplier || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.invoice_number || "—"}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deletePurchase.mutate(p.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {purchases.length > 0 && (
            <div className="text-right text-sm text-muted-foreground">
              Total no período: <strong className="text-foreground">{fmt(purchases.reduce((s, p) => s + p.total_cost, 0))}</strong>
            </div>
          )}
        </TabsContent>

        {/* ── ANÁLISE CMV ── */}
        <TabsContent value="analysis">
          <CMVAnalysis
            ingredients={ingredients}
            recipes={recipes}
            purchases={purchases}
            products={products}
            orders={ordersQuery.data || []}
            netRevenue={netRevenue}
          />
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      <IngredientDialog
        open={ingDialogOpen}
        onOpenChange={(v) => { setIngDialogOpen(v); if (!v) setEditingIng(null); }}
        ingredient={editingIng}
        onSave={handleSaveIngredient}
        saving={upsertIngredient.isPending}
      />

      {selectedProduct && (
        <RecipeEditor
          open={recipeOpen}
          onOpenChange={setRecipeOpen}
          productId={selectedProduct.id}
          productName={selectedProduct.name}
          productPrice={selectedProduct.price}
          existingRecipes={recipes}
          ingredients={ingredients}
          onSave={handleSaveRecipe}
          saving={saveRecipe.isPending}
        />
      )}

      <PurchaseDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        ingredients={ingredients}
        onSave={handleSavePurchase}
        saving={createPurchase.isPending}
      />
    </div>
  );
}
