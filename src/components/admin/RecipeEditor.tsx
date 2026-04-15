import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2 } from "lucide-react";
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ficha Técnica — {productName}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-4 text-sm bg-muted/30 rounded-lg p-3 mb-2">
          <span>Preço de venda: <strong>{fmt(productPrice)}</strong></span>
          <span>Custo: <strong className={totalCost > productPrice ? "text-destructive" : "text-emerald-600"}>{fmt(totalCost)}</strong></span>
          <span>Margem: <strong className={margin < 0 ? "text-destructive" : margin < 50 ? "text-amber-600" : "text-emerald-600"}>{margin.toFixed(1)}%</strong></span>
        </div>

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

        <Button variant="outline" size="sm" onClick={addLine} className="w-fit">
          <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Insumo
        </Button>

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
