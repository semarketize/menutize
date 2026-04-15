import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "lucide-react";

const METHODS = [
  { value: "cash", label: "Dinheiro" },
  { value: "pix", label: "PIX" },
  { value: "credit_card", label: "Cartão Crédito" },
  { value: "debit_card", label: "Cartão Débito" },
] as const;

type Method = (typeof METHODS)[number]["value"];

interface PaymentEntry {
  method: Method;
  amount: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  total: number;
  onConfirm: (payments: PaymentEntry[], change: number) => void;
  isProcessing: boolean;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function PaymentDialog({ open, onClose, total, onConfirm, isProcessing }: Props) {
  const [selected, setSelected] = useState<Set<Method>>(new Set(["cash"]));
  const [amounts, setAmounts] = useState<Record<Method, number>>({ cash: total, pix: 0, credit_card: 0, debit_card: 0 });

  const toggleMethod = (m: Method) => {
    const next = new Set(selected);
    if (next.has(m)) {
      next.delete(m);
      setAmounts((p) => ({ ...p, [m]: 0 }));
    } else {
      next.add(m);
    }
    setSelected(next);
    // Auto-fill if single method
    if (next.size === 1) {
      const single = [...next][0];
      setAmounts((p) => ({ ...p, [single]: total }));
    }
  };

  const setAmount = (m: Method, v: number) => setAmounts((p) => ({ ...p, [m]: v }));

  const totalPaid = [...selected].reduce((s, m) => s + (amounts[m] || 0), 0);
  const change = Math.max(0, totalPaid - total);
  const isValid = totalPaid >= total && selected.size > 0;

  // Change only applies to cash
  const hasCash = selected.has("cash");

  const handleConfirm = () => {
    const payments: PaymentEntry[] = [...selected].map((m) => ({
      method: m,
      amount: amounts[m] || 0,
    }));
    onConfirm(payments, change);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pagamento — {fmt(total)}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {METHODS.map((m) => (
            <div key={m.value} className="space-y-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={selected.has(m.value)}
                  onCheckedChange={() => toggleMethod(m.value)}
                  id={m.value}
                />
                <Label htmlFor={m.value} className="cursor-pointer">{m.label}</Label>
              </div>
              {selected.has(m.value) && (
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={amounts[m.value] || ""}
                  onChange={(e) => setAmount(m.value, Number(e.target.value) || 0)}
                  className="h-8"
                  placeholder="0,00"
                />
              )}
            </div>
          ))}

          {hasCash && change > 0 && (
            <div className="flex justify-between text-sm font-semibold bg-accent p-2 rounded">
              <span>Troco</span>
              <span>{fmt(change)}</span>
            </div>
          )}

          {totalPaid < total && totalPaid > 0 && (
            <p className="text-sm text-destructive">
              Faltam {fmt(total - totalPaid)}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!isValid || isProcessing} onClick={handleConfirm}>
            {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
