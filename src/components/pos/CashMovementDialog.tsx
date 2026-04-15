import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ArrowDownCircle, ArrowUpCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const depositCategories = [
  { value: "venda_avulsa", label: "Venda avulsa" },
  { value: "encomenda", label: "Encomenda" },
  { value: "dinheiro_caixa", label: "Dinheiro de caixa" },
  { value: "troco_recebido", label: "Troco recebido" },
  { value: "outros_entrada", label: "Outros" },
];

const withdrawalCategories = [
  { value: "compra_insumos", label: "Compra de insumos" },
  { value: "material_escritorio", label: "Material de escritório" },
  { value: "pagamento_funcionario", label: "Pagamento de funcionário" },
  { value: "manutencao", label: "Manutenção" },
  { value: "troco_fundo", label: "Troco / Fundo de caixa" },
  { value: "outros_saida", label: "Outros" },
];

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (type: "withdrawal" | "deposit", amount: number, reason: string, category?: string) => void;
  isProcessing: boolean;
}

export function CashMovementDialog({ open, onClose, onConfirm, isProcessing }: Props) {
  const [type, setType] = useState<"withdrawal" | "deposit" | null>(null);
  const [amount, setAmount] = useState<number>(0);
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState("");

  const handleConfirm = () => {
    if (!type || amount <= 0) return;
    onConfirm(type, amount, reason, category || undefined);
    setAmount(0);
    setReason("");
    setCategory("");
    setType(null);
  };

  const handleClose = () => {
    onClose();
    setType(null);
    setAmount(0);
    setReason("");
    setCategory("");
  };

  const categories = type === "deposit" ? depositCategories : type === "withdrawal" ? withdrawalCategories : [];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Movimentação de Caixa</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Type selector - two large buttons */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Tipo de movimentação</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setType("deposit"); setCategory(""); }}
                className={cn(
                  "flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all",
                  type === "deposit"
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 shadow-sm"
                    : "border-border hover:border-emerald-300 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/10"
                )}
              >
                <ArrowDownCircle className={cn("h-7 w-7", type === "deposit" ? "text-emerald-600" : "text-muted-foreground")} />
                <span className={cn("text-sm font-semibold", type === "deposit" ? "text-emerald-700 dark:text-emerald-400" : "text-foreground")}>
                  Entrada
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setType("withdrawal"); setCategory(""); }}
                className={cn(
                  "flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all",
                  type === "withdrawal"
                    ? "border-red-500 bg-red-50 dark:bg-red-950/30 shadow-sm"
                    : "border-border hover:border-red-300 hover:bg-red-50/50 dark:hover:bg-red-950/10"
                )}
              >
                <ArrowUpCircle className={cn("h-7 w-7", type === "withdrawal" ? "text-red-600" : "text-muted-foreground")} />
                <span className={cn("text-sm font-semibold", type === "withdrawal" ? "text-red-700 dark:text-red-400" : "text-foreground")}>
                  Saída
                </span>
              </button>
            </div>
          </div>

          {/* Category select */}
          {type && (
            <div>
              <Label>Categoria</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a categoria..." />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Amount */}
          {type && (
            <div>
              <Label>Valor</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                placeholder="0,00"
                autoFocus
              />
            </div>
          )}

          {/* Note */}
          {type && (
            <div>
              <Label>Observação (opcional)</Label>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Detalhes adicionais..."
                rows={2}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>Cancelar</Button>
          <Button
            disabled={!type || amount <= 0 || isProcessing}
            onClick={handleConfirm}
            className={cn(
              type === "deposit" && "bg-emerald-600 hover:bg-emerald-700",
              type === "withdrawal" && "bg-red-600 hover:bg-red-700"
            )}
          >
            {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {type === "deposit" ? "Registrar Entrada" : type === "withdrawal" ? "Registrar Saída" : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
