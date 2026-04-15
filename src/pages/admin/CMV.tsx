import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { format, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Pencil, Trash2, AlertTriangle, Search, Package, CalendarIcon, Lightbulb, ChevronRight, X, BookOpen, ShoppingCart, BarChart3, CheckCircle2 } from "lucide-react";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useCMV } from "@/hooks/useCMV";
import { IngredientDialog } from "@/components/admin/IngredientDialog";
import { RecipeEditor } from "@/components/admin/RecipeEditor";
import { PurchaseDialog } from "@/components/admin/PurchaseDialog";
import { CMVAnalysis } from "@/components/admin/CMVAnalysis";
import { EmptyState } from "@/components/admin/EmptyState";
import type { Ingredient, IngredientFormData, RecipeLineData } from "@/hooks/useCMV";

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// ── Onboarding Guide Steps ──
const GUIDE_STEPS = [
  { num: 1, key: "ingredients", label: "Insumos", desc: "Cadastre os ingredientes que você compra", icon: Package },
  { num: 2, key: "recipes", label: "Fichas Técnicas", desc: "Vincule insumos aos seus produtos", icon: BookOpen },
  { num: 3, key: "purchases", label: "Compras", desc: "Registre suas compras de insumos", icon: ShoppingCart },
  { num: 4, key: "analysis", label: "Análise", desc: "Veja o CMV e margem de lucro", icon: BarChart3 },
] as const;

// ── Contextual Tips ──
const TIPS: Record<string, string> = {
  ingredients: "Cadastre todos os ingredientes que você compra. O custo por unidade será atualizado automaticamente a cada compra registrada.",
  recipes: "Vincule os insumos a cada produto com a quantidade exata usada. Isso calcula o custo unitário e a margem de contribuição automaticamente.",
  purchases: "Registre suas compras para calcular o CMV Real e manter o estoque atualizado. Quanto mais preciso, melhor a análise.",
  analysis: "Compare o CMV Ideal (fichas técnicas × vendas) com o CMV Real (compras) para identificar desperdícios e otimizar custos.",
};

function ContextTip({ tab }: { tab: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 p-3 text-sm">
      <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
      <p className="text-amber-800 dark:text-amber-300 leading-relaxed">{TIPS[tab]}</p>
    </div>
  );
}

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

  // ── Guide dismissed ──
  const [guideDismissed, setGuideDismissed] = useState(() => localStorage.getItem("cmv_guide_dismissed") === "true");
  const dismissGuide = () => { localStorage.setItem("cmv_guide_dismissed", "true"); setGuideDismissed(true); };

  // ── Active tab ──
  const [activeTab, setActiveTab] = useState("ingredients");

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

  // ── Progress detection ──
  const hasIngredients = ingredients.length > 0;
  const hasRecipes = recipes.length > 0;
  const hasPurchases = purchases.length > 0;
  const currentStep = !hasIngredients ? 1 : !hasRecipes ? 2 : !hasPurchases ? 3 : 4;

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

      {/* ── Onboarding Guide ── */}
      {!guideDismissed && (
        <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-primary/3 to-transparent relative overflow-hidden">
          <Button variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7 text-muted-foreground" onClick={dismissGuide}>
            <X className="h-4 w-4" />
          </Button>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              Como funciona o CMV?
            </CardTitle>
            <p className="text-xs text-muted-foreground">Siga os 4 passos abaixo para ter controle total dos seus custos</p>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {GUIDE_STEPS.map((step) => {
                const done = step.num < currentStep;
                const active = step.num === currentStep;
                return (
                  <button
                    key={step.key}
                    onClick={() => setActiveTab(step.key)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-xl p-3 text-center transition-all border",
                      done && "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40",
                      active && "border-primary bg-primary/5 ring-2 ring-primary/20",
                      !done && !active && "border-border/50 bg-background/50 opacity-60"
                    )}
                  >
                    <div className={cn(
                      "rounded-full p-2",
                      done && "bg-emerald-100 dark:bg-emerald-900",
                      active && "bg-primary/10",
                      !done && !active && "bg-muted"
                    )}>
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <step.icon className={cn("h-5 w-5", active ? "text-primary" : "text-muted-foreground")} />
                      )}
                    </div>
                    <div>
                      <p className={cn("text-xs font-semibold", done && "text-emerald-700 dark:text-emerald-400", active && "text-primary")}>{step.num}. {step.label}</p>
                      <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">{step.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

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

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="ingredients" className="gap-1.5">
            <Package className="h-3.5 w-3.5 hidden sm:block" /> Insumos
            {hasIngredients && <Badge variant="secondary" className="ml-1 text-[9px] px-1.5 py-0">{ingredients.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="recipes" className="gap-1.5">
            <BookOpen className="h-3.5 w-3.5 hidden sm:block" /> Fichas Técnicas
          </TabsTrigger>
          <TabsTrigger value="purchases" className="gap-1.5">
            <ShoppingCart className="h-3.5 w-3.5 hidden sm:block" /> Compras
          </TabsTrigger>
          <TabsTrigger value="analysis" className="gap-1.5">
            <BarChart3 className="h-3.5 w-3.5 hidden sm:block" /> Análise CMV
          </TabsTrigger>
        </TabsList>

        {/* ── INSUMOS ── */}
        <TabsContent value="ingredients" className="space-y-4">
          <ContextTip tab="ingredients" />

          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar insumo..." value={ingSearch} onChange={(e) => setIngSearch(e.target.value)} className="pl-8 h-9" />
            </div>
            <Button size="sm" onClick={() => { setEditingIng(null); setIngDialogOpen(true); }}>
              <Plus className="h-4 w-4 mr-1" /> Novo Insumo
            </Button>
          </div>

          {!hasIngredients ? (
            <EmptyState
              icon={<Package className="h-10 w-10" />}
              title="Nenhum insumo cadastrado"
              description="Comece cadastrando os ingredientes que você compra para seu restaurante. Eles serão usados nas fichas técnicas e no cálculo de custo dos produtos."
              actionLabel="Cadastrar primeiro insumo"
              onAction={() => { setEditingIng(null); setIngDialogOpen(true); }}
            />
          ) : (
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
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum resultado para "{ingSearch}"</TableCell></TableRow>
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
          )}
        </TabsContent>

        {/* ── FICHAS TÉCNICAS ── */}
        <TabsContent value="recipes" className="space-y-4">
          <ContextTip tab="recipes" />

          {!hasIngredients ? (
            <EmptyState
              icon={<Package className="h-10 w-10" />}
              title="Cadastre insumos primeiro"
              description="Para criar fichas técnicas, você precisa ter insumos cadastrados. Vá até a aba Insumos e cadastre os ingredientes do seu restaurante."
              actionLabel="Ir para Insumos"
              onAction={() => setActiveTab("ingredients")}
            />
          ) : (
            <>
              <div className="relative max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar produto..." value={recipeSearch} onChange={(e) => setRecipeSearch(e.target.value)} className="pl-8 h-9" />
              </div>

              {products.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-10 w-10" />}
                  title="Nenhum produto ativo"
                  description="Cadastre produtos no cardápio para poder criar fichas técnicas com o custo de cada item."
                />
              ) : (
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
                          const marginLabel = margin !== null
                            ? margin >= 65 ? "Ótima" : margin >= 50 ? "Boa" : margin >= 30 ? "Atenção" : "Crítica"
                            : null;
                          return (
                            <TableRow key={p.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setRecipeProductId(p.id); setRecipeOpen(true); }}>
                              <TableCell className="font-medium text-sm">{p.name}</TableCell>
                              <TableCell className="text-right text-sm">{fmt(p.price)}</TableCell>
                              <TableCell className="text-right text-sm">{hasRecipe ? fmt(cost!) : "—"}</TableCell>
                              <TableCell className="text-right">
                                {margin !== null ? (
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger>
                                        <Badge variant={margin < 30 ? "destructive" : margin < 50 ? "secondary" : "default"}
                                          className={cn("text-xs", margin >= 65 && "bg-emerald-600")}>
                                          {margin.toFixed(1)}%
                                        </Badge>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p className="text-xs">Margem {marginLabel} — Ideal para restaurantes: 65-70%</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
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
              )}

              {/* Summary info */}
              {products.length > 0 && (
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span>{products.length} produtos ativos</span>
                  <span>•</span>
                  <span>{productCostMap.size} com ficha técnica</span>
                  <span>•</span>
                  <span>{products.length - productCostMap.size} sem ficha</span>
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* ── COMPRAS ── */}
        <TabsContent value="purchases" className="space-y-4">
          <ContextTip tab="purchases" />

          {!hasIngredients ? (
            <EmptyState
              icon={<Package className="h-10 w-10" />}
              title="Cadastre insumos primeiro"
              description="Para registrar compras, você precisa ter insumos cadastrados. Vá até a aba Insumos e comece por lá."
              actionLabel="Ir para Insumos"
              onAction={() => setActiveTab("ingredients")}
            />
          ) : (
            <>
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setPurchaseOpen(true)}>
                  <Plus className="h-4 w-4 mr-1" /> Nova Compra
                </Button>
              </div>

              {purchases.length === 0 ? (
                <EmptyState
                  icon={<ShoppingCart className="h-10 w-10" />}
                  title="Nenhuma compra no período"
                  description="Registre suas compras de insumos para alimentar o cálculo do CMV Real. Selecione um período diferente ou clique em 'Nova Compra'."
                  actionLabel="Registrar primeira compra"
                  onAction={() => setPurchaseOpen(true)}
                />
              ) : (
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
              )}

              {purchases.length > 0 && (
                <div className="text-right text-sm text-muted-foreground">
                  Total no período: <strong className="text-foreground">{fmt(purchases.reduce((s, p) => s + p.total_cost, 0))}</strong>
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* ── ANÁLISE CMV ── */}
        <TabsContent value="analysis" className="space-y-4">
          <ContextTip tab="analysis" />

          {!hasRecipes && !hasPurchases ? (
            <EmptyState
              icon={<BarChart3 className="h-10 w-10" />}
              title="Dados insuficientes para análise"
              description="Para gerar a análise de CMV, cadastre fichas técnicas nos produtos (CMV Ideal) e/ou registre compras de insumos (CMV Real). Complete os passos anteriores para desbloquear esta aba."
              actionLabel={!hasIngredients ? "Começar pelos Insumos" : "Criar Fichas Técnicas"}
              onAction={() => setActiveTab(!hasIngredients ? "ingredients" : "recipes")}
            />
          ) : (
            <CMVAnalysis
              ingredients={ingredients}
              recipes={recipes}
              purchases={purchases}
              products={products}
              orders={ordersQuery.data || []}
              netRevenue={netRevenue}
            />
          )}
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
