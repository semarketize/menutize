import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2 } from "lucide-react";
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
        <p className="text-muted-foreground">Nenhum operador cadastrado.</p>
        <p className="text-sm text-muted-foreground">
          Cadastre operadores na página de <strong>Caixa</strong> antes de usar o PDV.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
      <h2 className="text-xl font-semibold">Selecione o Operador</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-md">
        {operators.map((op) => (
          <button
            key={op.id}
            onClick={() => { setSelected(op); setPin(""); setError(""); }}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border hover:bg-accent transition-colors"
          >
            <Avatar className="h-12 w-12">
              <AvatarFallback className="bg-primary/10 text-primary font-bold">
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
          <div className="flex flex-col items-center gap-4 py-4">
            <InputOTP maxLength={4} value={pin} onChange={(v) => setPin(v)}>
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
