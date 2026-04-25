import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Info, ArrowDownToLine, Clock, CheckCircle2 } from "lucide-react";
import {
  fmtBRL,
  WITHDRAW_FIXED_FEE_BRL,
  WITHDRAW_MIN_AMOUNT_BRL,
} from "./financeiro-utils";

interface WithdrawDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableAmount: number;
  bankAccountMasked?: string | null;
  onConfirm: (amountBRL: number) => Promise<void> | void;
}

export function WithdrawDialog({
  open,
  onOpenChange,
  availableAmount,
  bankAccountMasked,
  onConfirm,
}: WithdrawDialogProps) {
  const [amount, setAmount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setAmount(0);
  }, [open]);

  const insufficient = amount > availableAmount;
  const belowMin = amount > 0 && amount < WITHDRAW_MIN_AMOUNT_BRL;
  const net = Math.max(0, amount - WITHDRAW_FIXED_FEE_BRL);
  const canConfirm = amount > 0 && !insufficient && !belowMin && !submitting;

  async function handleSubmit() {
    if (!canConfirm) return;
    setSubmitting(true);
    try {
      await onConfirm(amount);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowDownToLine className="h-5 w-5" />
            Solicitar saque
          </DialogTitle>
          <DialogDescription>
            O valor será enviado via TED para a conta bancária cadastrada.
            Após confirmar, você acompanha o status no histórico abaixo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Disponível</span>
              <span className="font-semibold tabular-nums">{fmtBRL(availableAmount)}</span>
            </div>
            {bankAccountMasked && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Conta destino</span>
                <span className="font-mono">{bankAccountMasked}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="withdraw-amount">Valor do saque</Label>
            <CurrencyInput
              id="withdraw-amount"
              value={amount}
              onChange={setAmount}
              placeholder="R$ 0,00"
            />
            <div className="flex flex-wrap gap-1.5">
              <QuickButton onClick={() => setAmount(availableAmount)}>
                Usar tudo
              </QuickButton>
              <QuickButton onClick={() => setAmount(Math.floor(availableAmount / 2 * 100) / 100)}>
                50%
              </QuickButton>
              <QuickButton onClick={() => setAmount(Math.min(100, availableAmount))}>
                R$ 100
              </QuickButton>
            </div>
          </div>

          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription className="space-y-1 text-xs">
              <p>
                Tarifa fixa de <strong>{fmtBRL(WITHDRAW_FIXED_FEE_BRL)}</strong> por TED é descontada do valor solicitado.
              </p>
              <p>
                Saque mínimo: <strong>{fmtBRL(WITHDRAW_MIN_AMOUNT_BRL)}</strong>. Solicitações até <strong>17h</strong> em dias úteis caem na conta no mesmo dia.
              </p>
            </AlertDescription>
          </Alert>

          {amount > 0 && (
            <div className="rounded-md border border-border/60 bg-card p-3 text-sm space-y-1">
              <Row label="Solicitado" value={fmtBRL(amount)} />
              <Row label="Tarifa TED" value={`- ${fmtBRL(WITHDRAW_FIXED_FEE_BRL)}`} muted />
              <div className="border-t pt-1 mt-1">
                <Row label="Você recebe" value={fmtBRL(net)} bold />
              </div>
              <div className="border-t pt-2 mt-2 space-y-1.5">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  Próximas etapas
                </p>
                <ol className="space-y-1 text-[11px] text-muted-foreground">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3 text-green-600 shrink-0" />
                    Você confirma a solicitação
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Clock className="h-3 w-3 text-amber-600 shrink-0" />
                    Pagar.me processa o TED (status "Em processamento")
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3 text-muted-foreground shrink-0" />
                    Valor cai na sua conta (status "Transferido")
                  </li>
                </ol>
              </div>
            </div>
          )}

          {insufficient && (
            <p className="text-xs text-destructive">
              Valor maior que o saldo disponível.
            </p>
          )}
          {belowMin && (
            <p className="text-xs text-destructive">
              Valor mínimo de saque é {fmtBRL(WITHDRAW_MIN_AMOUNT_BRL)}.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={!canConfirm}>
            {submitting ? "Enviando..." : "Confirmar saque"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function QuickButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[11px] px-2 py-0.5 rounded border bg-card hover:bg-accent transition-colors"
    >
      {children}
    </button>
  );
}

function Row({
  label,
  value,
  muted,
  bold,
}: {
  label: string;
  value: string;
  muted?: boolean;
  bold?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline">
      <span className={`text-xs ${muted ? "text-muted-foreground" : ""}`}>{label}</span>
      <span
        className={`tabular-nums ${bold ? "font-bold text-base" : "text-sm"} ${
          muted ? "text-muted-foreground" : ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}