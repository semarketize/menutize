import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Ingredient, PurchaseFormData } from "@/hooks/useCMV";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  ingredients: Ingredient[];
  onSave: (data: PurchaseFormData) => void;
  saving: boolean;
}

export function PurchaseDialog({ open, onOpenChange, ingredients, onSave, saving }: Props) {
  const [ingredientId, setIngredientId] = useState("");
  const [qty, setQty] = useState("0");
  const [unitCost, setUnitCost] = useState("0");
  const [supplier, setSupplier] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoice, setInvoice] = useState("");

  const handleOpen = (v: boolean) => {
    if (v) {
      setIngredientId(""); setQty("0"); setUnitCost("0"); setSupplier(""); setDate(new Date().toISOString().slice(0, 10)); setInvoice("");
    }
    onOpenChange(v);
  };

  const selectedIng = ingredients.find((i) => i.id === ingredientId);
  const total = (Number(qty) || 0) * (Number(unitCost) || 0);

  const handleSubmit = () => {
    if (!ingredientId) return;
    onSave({
      ingredient_id: ingredientId,
      quantity: Number(qty) || 0,
      unit_cost: Number(unitCost) || 0,
      supplier: supplier.trim(),
      purchase_date: date,
      invoice_number: invoice.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar Compra</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label>Insumo *</Label>
            <Select value={ingredientId} onValueChange={(v) => {
              setIngredientId(v);
              const ing = ingredients.find((i) => i.id === v);
              if (ing) setUnitCost(ing.cost_per_unit.toString());
            }}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {ingredients.filter((i) => i.is_active).map((i) => (
                  <SelectItem key={i.id} value={i.id}>{i.name} ({i.unit})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Quantidade{selectedIng ? ` (${selectedIng.unit})` : ""}</Label>
              <Input type="number" step="0.01" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div>
              <Label>Custo unitário (R$)</Label>
              <Input type="number" step="0.01" min="0" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
            </div>
          </div>
          <div className="bg-muted/30 rounded-lg p-3 text-sm">
            Total da compra: <strong>{total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Data da compra</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label>Nº Nota Fiscal</Label>
              <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="Opcional" />
            </div>
          </div>
          <div>
            <Label>Fornecedor</Label>
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Opcional" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={saving || !ingredientId}>
            {saving ? "Salvando..." : "Registrar Compra"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
