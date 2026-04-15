import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, AlertTriangle, Lightbulb, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Ingredient, ProductRecipe, RecipeLineData } from "@/hooks/useCMV";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  productId: string;
  productName: string;
  productPrice: number;
  existingRecipes: ProductRecipe[];
  ingredients: Ingredient[];
  onSave: (productId: string, lines: RecipeLineData[]) => void;
  saving: boolean;
}

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function MarginBadge({ margin }: { margin: number }) {
  const label = margin >= 65 ? "Ótima" : margin >= 50 ? "Boa" : margin >= 30 ? "Atenção" : "Crítica";
  const color = margin >= 65 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300"
    : margin >= 50 ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300"
    : margin >= 30 ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300"
    : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${color}`}>{label}</span>;
}

export function RecipeEditor({ open, onOpenChange, productId, productName, productPrice, existingRecipes, ingredients, onSave, saving }: Props) {
  const [lines, setLines] = useState<RecipeLineData[]>([]);

  useEffect(() => {
    if (open) {
      setLines(
        existingRecipes
          .filter((r) => r.product_id === productId)
          .map((r) => ({ ingredient_id: r.ingredient_id, quantity: r.quantity, unit: r.unit }))
      );
    }
  }, [open, productId, existingRecipes]);

  const addLine = () => {
    if (!ingredients.length) return;
    const used = new Set(lines.map((l) => l.ingredient_id));
    const avail = ingredients.find((i) => !used.has(i.id));
    if (!avail) return;
    setLines([...lines, { ingredient_id: avail.id, quantity: 0, unit: avail.unit }]);
  };

  const removeLine = (idx: number) => setLines(lines.filter((_, i) => i !== idx));

  const updateLine = (idx: number, field: keyof RecipeLineData, value: any) => {
    const next = [...lines];
    (next[idx] as any)[field] = value;
    if (field === "ingredient_id") {
      const ing = ingredients.find((i) => i.id === value);
      if (ing) next[idx].unit = ing.unit;
    }
    setLines(next);
  };

  const totalCost = lines.reduce((sum, l) => {
    const ing = ingredients.find((i) => i.id === l.ingredient_id);
    return sum + (ing ? ing.cost_per_unit * l.quantity : 0);
  }, 0);

  const margin = productPrice > 0 ? ((productPrice - totalCost) / productPrice) * 100 : 0;
  const hasNoIngredients = ingredients.length === 0;
  const allUsed = ingredients.filter(i => i.is_active).length <= lines.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ficha Técnica — {productName}</DialogTitle>
        </DialogHeader>

        {/* Summary bar */}
        <div className="flex flex-wrap items-center gap-4 text-sm bg-muted/30 rounded-lg p-3 mb-2">
          <span>Preço de venda: <strong>{fmt(productPrice)}</strong></span>
          <span>Custo: <strong className={totalCost > productPrice ? "text-destructive" : "text-emerald-600"}>{fmt(totalCost)}</strong></span>
          <span className="flex items-center gap-1.5">
            Margem: <strong className={margin < 0 ? "text-destructive" : margin < 50 ? "text-amber-600" : "text-emerald-600"}>{margin.toFixed(1)}%</strong>
            {lines.length > 0 && <MarginBadge margin={margin} />}
          </span>
        </div>

        {/* Tip */}
        <div className="flex items-start gap-2 rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-2.5 text-xs text-blue-800 dark:text-blue-300">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>A margem ideal para restaurantes é de <strong>65-70%</strong>. Adicione todos os insumos usados na preparação deste produto para um cálculo preciso.</span>
        </div>

        {/* No ingredients alert */}
        {hasNoIngredients && (
          <div className="flex items-start gap-2 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 text-sm text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Nenhum insumo cadastrado</p>
              <p className="text-xs mt-0.5">Cadastre insumos na aba <strong>Insumos</strong> antes de criar fichas técnicas. Feche este diálogo e acesse a aba Insumos.</p>
            </div>
          </div>
        )}

        {lines.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Insumo</TableHead>
                <TableHead className="w-28">Qtd</TableHead>
                <TableHead className="w-20">Unid.</TableHead>
                <TableHead className="w-28 text-right">Custo</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line, idx) => {
                const ing = ingredients.find((i) => i.id === line.ingredient_id);
                const lineCost = ing ? ing.cost_per_unit * line.quantity : 0;
                return (
                  <TableRow key={idx}>
                    <TableCell>
                      <Select value={line.ingredient_id} onValueChange={(v) => updateLine(idx, "ingredient_id", v)}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {ingredients.filter((i) => i.is_active).map((i) => (
                            <SelectItem key={i.id} value={i.id}>{i.name} ({i.unit})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input type="number" step="0.001" min="0" className="h-8 text-xs" value={line.quantity} onChange={(e) => updateLine(idx, "quantity", Number(e.target.value))} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{line.unit}</TableCell>
                    <TableCell className="text-right text-xs font-medium">{fmt(lineCost)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeLine(idx)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="w-fit">
                <Button variant="outline" size="sm" onClick={addLine} disabled={hasNoIngredients || allUsed} className="w-fit">
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Insumo
                </Button>
              </span>
            </TooltipTrigger>
            {(hasNoIngredients || allUsed) && (
              <TooltipContent>
                <p className="text-xs">{hasNoIngredients ? "Cadastre insumos na aba Insumos primeiro" : "Todos os insumos já foram adicionados"}</p>
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => onSave(productId, lines)} disabled={saving}>
            {saving ? "Salvando..." : "Salvar Ficha Técnica"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
