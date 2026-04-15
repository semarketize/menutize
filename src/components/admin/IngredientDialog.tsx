import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UNITS, type Ingredient, type IngredientFormData } from "@/hooks/useCMV";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  ingredient?: Ingredient | null;
  onSave: (data: IngredientFormData, id?: string) => void;
  saving: boolean;
}

export function IngredientDialog({ open, onOpenChange, ingredient, onSave, saving }: Props) {
  const [name, setName] = useState(ingredient?.name || "");
  const [unit, setUnit] = useState(ingredient?.unit || "kg");
  const [cost, setCost] = useState(ingredient?.cost_per_unit?.toString() || "0");
  const [stock, setStock] = useState(ingredient?.current_stock?.toString() || "0");
  const [minStock, setMinStock] = useState(ingredient?.min_stock?.toString() || "0");
  const [supplier, setSupplier] = useState(ingredient?.supplier || "");

  const handleOpen = (v: boolean) => {
    if (v && ingredient) {
      setName(ingredient.name);
      setUnit(ingredient.unit);
      setCost(ingredient.cost_per_unit.toString());
      setStock(ingredient.current_stock.toString());
      setMinStock(ingredient.min_stock.toString());
      setSupplier(ingredient.supplier || "");
    } else if (v) {
      setName(""); setUnit("kg"); setCost("0"); setStock("0"); setMinStock("0"); setSupplier("");
    }
    onOpenChange(v);
  };

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      unit,
      cost_per_unit: Number(cost) || 0,
      current_stock: Number(stock) || 0,
      min_stock: Number(minStock) || 0,
      supplier: supplier.trim(),
    }, ingredient?.id);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{ingredient ? "Editar Insumo" : "Novo Insumo"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label>Nome *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Farinha de trigo" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Unidade</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Custo por {unit}</Label>
              <Input type="number" step="0.01" min="0" value={cost} onChange={(e) => setCost(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Estoque Atual ({unit})</Label>
              <Input type="number" step="0.01" min="0" value={stock} onChange={(e) => setStock(e.target.value)} />
            </div>
            <div>
              <Label>Estoque Mínimo ({unit})</Label>
              <Input type="number" step="0.01" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Fornecedor</Label>
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Opcional" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={saving || !name.trim()}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
