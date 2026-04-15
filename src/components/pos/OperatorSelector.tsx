import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, Store } from "lucide-react";
import { hashPin } from "@/lib/pin-hash";
import { supabase } from "@/integrations/supabase/client";

interface Operator {
  id: string;
  name: string;
}

interface Props {
  operators: Operator[];
  isLoading: boolean;
  onSelect: (operator: Operator) => void;
}

const avatarColors = [
  "bg-primary/15 text-primary",
  "bg-chart-1/15 text-chart-1",
  "bg-chart-2/15 text-chart-2",
  "bg-chart-3/15 text-chart-3",
  "bg-chart-4/15 text-chart-4",
];

export function OperatorSelector({ operators, isLoading, onSelect }: Props) {
  const [selected, setSelected] = useState<Operator | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);

  const handleVerify = async () => {
    if (!selected || pin.length !== 4) return;
    setVerifying(true);
    setError("");
    try {
      const pinHash = await hashPin(pin);
      const { data } = await supabase.rpc("verify_operator_pin", {
        _operator_id: selected.id,
        _pin_hash: pinHash,
      });
      if (data) {
        onSelect(selected);
      } else {
        setError("PIN incorreto");
        setPin("");
      }
    } catch {
      setError("Erro ao verificar PIN");
    } finally {
      setVerifying(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (operators.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4 text-center">
        <Store className="h-12 w-12 text-muted-foreground/30" />
        <p className="text-muted-foreground">Nenhum operador cadastrado.</p>
        <p className="text-sm text-muted-foreground">
          Cadastre operadores na página de <strong>Caixa</strong> antes de usar o PDV.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-8">
      <div className="text-center space-y-2">
        <h2 className="text-xl font-semibold">Ponto de Venda</h2>
        <p className="text-sm text-muted-foreground">Selecione o operador para iniciar</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-lg">
        {operators.map((op, idx) => (
          <button
            key={op.id}
            onClick={() => { setSelected(op); setPin(""); setError(""); }}
            className="flex flex-col items-center gap-3 p-5 rounded-xl border border-border/60 bg-card hover:border-primary/50 hover:shadow-md transition-all"
          >
            <Avatar className="h-14 w-14">
              <AvatarFallback className={`${avatarColors[idx % avatarColors.length]} font-bold text-lg`}>
                {op.name[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium truncate max-w-full">{op.name}</span>
          </button>
        ))}
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>PIN de {selected?.name}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4" onKeyDown={(e) => { if (e.key === "Enter" && pin.length === 4) handleVerify(); }}>
            <InputOTP maxLength={4} value={pin} onChange={(v) => setPin(v)} autoFocus>
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
              </InputOTPGroup>
            </InputOTP>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              className="w-full"
              disabled={pin.length !== 4 || verifying}
              onClick={handleVerify}
            >
              {verifying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Entrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
