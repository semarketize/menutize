import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const EXPENSE_CATEGORIES = [
  { value: "aluguel", label: "Aluguel" },
  { value: "fornecedores", label: "Fornecedores" },
  { value: "folha", label: "Folha de Pagamento" },
  { value: "energia", label: "Energia Elétrica" },
  { value: "agua", label: "Água" },
  { value: "internet", label: "Internet / Telefone" },
  { value: "marketing", label: "Marketing" },
  { value: "manutencao", label: "Manutenção" },
  { value: "impostos", label: "Impostos / Taxas" },
  { value: "embalagens", label: "Embalagens" },
  { value: "outros", label: "Outros" },
];

export interface ExpenseFormData {
  category: string;
  description: string;
  amount: number;
  reference_month: string;
  is_recurring: boolean;
}

interface ExpenseDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (data: ExpenseFormData) => void;
  isProcessing?: boolean;
  initialData?: ExpenseFormData | null;
}

export function ExpenseDialog({ open, onClose, onConfirm, isProcessing, initialData }: ExpenseDialogProps) {
  const [category, setCategory] = useState("aluguel");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [referenceMonth, setReferenceMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [isRecurring, setIsRecurring] = useState(false);

  useEffect(() => {
    if (initialData) {
      setCategory(initialData.category);
      setDescription(initialData.description);
      setAmount(String(initialData.amount));
      setReferenceMonth(initialData.reference_month.slice(0, 7));
      setIsRecurring(initialData.is_recurring);
    } else {
      setCategory("aluguel");
      setDescription("");
      setAmount("");
      setIsRecurring(false);
    }
  }, [initialData, open]);

  const handleSubmit = () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) return;
    onConfirm({
      category,
      description,
      amount: val,
      reference_month: `${referenceMonth}-01`,
      is_recurring: isRecurring,
    });
  };

  const categoryLabel = EXPENSE_CATEGORIES.find(c => c.value === category)?.label || category;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initialData ? "Editar Despesa" : "Nova Despesa"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Categoria</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORIES.map(c => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Descrição (opcional)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Aluguel do ponto comercial" />
          </div>
          <div className="space-y-2">
            <Label>Valor (R$)</Label>
            <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
          </div>
          <div className="space-y-2">
            <Label>Mês de referência</Label>
            <Input type="month" value={referenceMonth} onChange={(e) => setReferenceMonth(e.target.value)} />
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={isRecurring} onCheckedChange={setIsRecurring} />
            <Label className="cursor-pointer">Despesa recorrente (mensal)</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={isProcessing || !amount || parseFloat(amount) <= 0}>
            {isProcessing ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { EXPENSE_CATEGORIES };
