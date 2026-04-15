import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (type: "withdrawal" | "deposit", amount: number, reason: string) => void;
  isProcessing: boolean;
}

export function CashMovementDialog({ open, onClose, onConfirm, isProcessing }: Props) {
  const [type, setType] = useState<"withdrawal" | "deposit">("withdrawal");
  const [amount, setAmount] = useState<number>(0);
  const [reason, setReason] = useState("");

  const handleConfirm = () => {
    if (amount <= 0) return;
    onConfirm(type, amount, reason);
    setAmount(0);
    setReason("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Movimentação de Caixa</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <RadioGroup value={type} onValueChange={(v) => setType(v as any)} className="flex gap-4">
            <div className="flex items-center gap-2">
              <RadioGroupItem value="withdrawal" id="withdrawal" />
              <Label htmlFor="withdrawal">Sangria</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="deposit" id="deposit" />
              <Label htmlFor="deposit">Suprimento</Label>
            </div>
          </RadioGroup>

          <div>
            <Label>Valor</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={amount || ""}
              onChange={(e) => setAmount(Number(e.target.value) || 0)}
              placeholder="0,00"
            />
          </div>

          <div>
            <Label>Motivo (opcional)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Descreva o motivo..."
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={amount <= 0 || isProcessing} onClick={handleConfirm}>
            {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
