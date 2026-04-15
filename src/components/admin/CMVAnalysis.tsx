import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { AlertTriangle, TrendingUp, TrendingDown, Target, Package, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Ingredient, ProductRecipe, StockPurchase } from "@/hooks/useCMV";

interface Product {
  id: string;
  name: string;
  price: number;
}

interface OrderItem {
  product_id?: string;
  quantity: number;
  price: number;
}

interface Props {
  ingredients: Ingredient[];
  recipes: ProductRecipe[];
  purchases: StockPurchase[];
  products: Product[];
  orders: any[];
  netRevenue: number;
}

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toFixed(1)}%`;

export function CMVAnalysis({ ingredients, recipes, purchases, products, orders, netRevenue }: Props) {
  const analysis = useMemo(() => {
    // Product cost map from recipes
    const productCostMap = new Map<string, number>();
    for (const product of products) {
      const recipeLines = recipes.filter((r) => r.product_id === product.id);
      if (recipeLines.length === 0) continue;
      const cost = recipeLines.reduce((sum, r) => {
        const ing = ingredients.find((i) => i.id === r.ingredient_id);
        return sum + (ing ? ing.cost_per_unit * r.quantity : 0);
      }, 0);
      productCostMap.set(product.id, cost);
    }

    // CMV Ideal = sum of (product_cost * quantity_sold) for delivered/ready orders
    let cmvIdeal = 0;
    const validStatuses = ["confirmed", "preparing", "ready", "delivered"];
    for (const order of orders) {
      if (!validStatuses.includes(order.status)) continue;
      const items = (order.items || []) as OrderItem[];
      for (const item of items) {
        if (!item.product_id) continue;
        const cost = productCostMap.get(item.product_id);
        if (cost !== undefined) {
          cmvIdeal += cost * item.quantity;
        }
      }
    }

    // CMV Real = total purchases in period
    const cmvReal = purchases.reduce((sum, p) => sum + p.total_cost, 0);

    const cmvIdealPct = netRevenue > 0 ? (cmvIdeal / netRevenue) * 100 : 0;
    const cmvRealPct = netRevenue > 0 ? (cmvReal / netRevenue) * 100 : 0;
    const gap = cmvReal - cmvIdeal;
    const gapPct = netRevenue > 0 ? (gap / netRevenue) * 100 : 0;
    const grossProfit = netRevenue - cmvIdeal;
    const grossMargin = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;

    // Product margin ranking
    const productMargins = products
      .map((p) => {
        const cost = productCostMap.get(p.id);
        if (cost === undefined) return null;
        const margin = p.price > 0 ? ((p.price - cost) / p.price) * 100 : 0;
        return { name: p.name, price: p.price, cost, margin, profit: p.price - cost };
      })
      .filter(Boolean) as { name: string; price: number; cost: number; margin: number; profit: number }[];

    productMargins.sort((a, b) => a.margin - b.margin);

    // Low-stock ingredients
    const lowStock = ingredients.filter((i) => i.is_active && i.current_stock <= i.min_stock && i.min_stock > 0);

    // Products without recipe
    const productsWithoutRecipe = products.filter((p) => !productCostMap.has(p.id));

    return {
      cmvIdeal, cmvReal, cmvIdealPct, cmvRealPct,
      gap, gapPct, grossProfit, grossMargin,
      productMargins, lowStock, productsWithoutRecipe,
    };
  }, [ingredients, recipes, purchases, products, orders, netRevenue]);

  const cmvBarData = [
    { name: "CMV Ideal", value: analysis.cmvIdeal, fill: "hsl(var(--primary))" },
    { name: "CMV Real", value: analysis.cmvReal, fill: analysis.cmvReal > analysis.cmvIdeal ? "hsl(var(--destructive))" : "hsl(160, 60%, 45%)" },
  ];

  const alerts: { icon: React.ReactNode; text: string; type: "warning" | "danger" }[] = [];
  if (analysis.cmvIdealPct > 35) alerts.push({ icon: <TrendingUp className="h-4 w-4" />, text: `CMV Ideal está em ${pct(analysis.cmvIdealPct)} — acima da meta de 35%`, type: "danger" });
  if (analysis.gapPct > 3) alerts.push({ icon: <AlertTriangle className="h-4 w-4" />, text: `Gap de desperdício de ${pct(analysis.gapPct)} entre CMV Real e Ideal`, type: "warning" });
  if (analysis.productsWithoutRecipe.length > 0) alerts.push({ icon: <Package className="h-4 w-4" />, text: `${analysis.productsWithoutRecipe.length} produto(s) sem ficha técnica`, type: "warning" });
  if (analysis.lowStock.length > 0) alerts.push({ icon: <AlertTriangle className="h-4 w-4" />, text: `${analysis.lowStock.length} insumo(s) com estoque baixo`, type: "warning" });
  const negativeMargins = analysis.productMargins.filter((p) => p.margin < 0);
  if (negativeMargins.length > 0) alerts.push({ icon: <TrendingDown className="h-4 w-4" />, text: `${negativeMargins.length} produto(s) com margem negativa`, type: "danger" });

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard title="CMV Ideal" value={fmt(analysis.cmvIdeal)} sub={pct(analysis.cmvIdealPct)} icon={<Target className="h-5 w-5" />} ok={analysis.cmvIdealPct <= 35} />
        <KPICard title="CMV Real" value={fmt(analysis.cmvReal)} sub={pct(analysis.cmvRealPct)} icon={<DollarSign className="h-5 w-5" />} ok={analysis.cmvRealPct <= 35} />
        <KPICard title="Lucro Bruto" value={fmt(analysis.grossProfit)} sub={`Margem ${pct(analysis.grossMargin)}`} icon={<TrendingUp className="h-5 w-5" />} ok={analysis.grossMargin >= 65} />
        <KPICard title="Gap (Desperdício)" value={fmt(analysis.gap)} sub={pct(analysis.gapPct)} icon={<AlertTriangle className="h-5 w-5" />} ok={analysis.gapPct <= 3} />
      </div>

      {/* Alerts */}
      {alerts.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">⚠️ Alertas</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {alerts.map((a, i) => (
              <div key={i} className={cn("flex items-center gap-2 text-sm rounded-lg p-2.5", a.type === "danger" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-700 dark:text-amber-400")}>
                {a.icon} {a.text}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* CMV Chart */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">CMV Ideal vs Real</CardTitle></CardHeader>
        <CardContent>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cmvBarData} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis type="number" tickFormatter={(v) => fmt(v)} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => fmt(v)} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={32}>
                  {cmvBarData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Product Margin Ranking */}
      {analysis.productMargins.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Ranking de Margem de Contribuição</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Preço</TableHead>
                  <TableHead className="text-right">Custo</TableHead>
                  <TableHead className="text-right">Lucro</TableHead>
                  <TableHead className="text-right">Margem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analysis.productMargins.map((p, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium text-sm">{p.name}</TableCell>
                    <TableCell className="text-right text-sm">{fmt(p.price)}</TableCell>
                    <TableCell className="text-right text-sm">{fmt(p.cost)}</TableCell>
                    <TableCell className={cn("text-right text-sm font-medium", p.profit < 0 ? "text-destructive" : "text-emerald-600")}>{fmt(p.profit)}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={p.margin < 0 ? "destructive" : p.margin < 50 ? "secondary" : "default"} className="text-xs">
                        {pct(p.margin)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Products without recipe */}
      {analysis.productsWithoutRecipe.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-amber-600">Produtos sem Ficha Técnica</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {analysis.productsWithoutRecipe.map((p) => (
                <Badge key={p.id} variant="outline" className="text-xs">{p.name}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function KPICard({ title, value, sub, icon, ok }: { title: string; value: string; sub: string; icon: React.ReactNode; ok: boolean }) {
  return (
    <Card className={cn("border", ok ? "border-emerald-200 dark:border-emerald-800" : "border-destructive/30")}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground font-medium">{title}</span>
          <div className={cn("p-1.5 rounded-lg", ok ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300" : "bg-destructive/10 text-destructive")}>
            {icon}
          </div>
        </div>
        <p className="text-lg font-bold">{value}</p>
        <p className={cn("text-xs mt-0.5", ok ? "text-emerald-600" : "text-destructive")}>{sub}</p>
      </CardContent>
    </Card>
  );
}
