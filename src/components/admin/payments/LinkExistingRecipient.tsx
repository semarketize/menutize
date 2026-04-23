import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Link2, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface Props {
  restaurantId: string;
  platformPct: number;
  platformFixed: number;
  onLinked: () => void;
  onBack: () => void;
}

export function LinkExistingRecipient({ restaurantId, platformPct, platformFixed, onLinked, onBack }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [recipientId, setRecipientId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("pagarme-link-recipient", {
        body: {
          restaurant_id: restaurantId,
          recipient_id: recipientId.trim(),
          accepted_fees: { platform_pct: platformPct, platform_fixed: platformFixed },
        },
      });
      if (invokeError) throw new Error(invokeError.message || "Falha ao vincular conta.");
      if (data?.error) throw new Error(data.error);

      toast({
        title: data?.is_approved ? "Conta vinculada e aprovada!" : "Conta vinculada — em revisão",
        description: data?.is_approved
          ? "Você já pode ativar o pagamento online."
          : `Status na Pagar.me: ${data?.provider_status || "verificando"}.`,
      });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-settings", restaurantId] });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-public", restaurantId] });
      onLinked();
    } catch (e: any) {
      setError(e?.message || "Não foi possível vincular a conta.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border p-4 space-y-2 bg-muted/30">
        <div className="flex items-start gap-2">
          <Link2 className="h-4 w-4 mt-0.5 text-primary shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Vincular conta Pagar.me existente</p>
            <p className="text-xs text-muted-foreground">
              Use esta opção se você já tem uma conta aprovada na Pagar.me/Stone. Pegue o
              <strong> Recipient ID</strong> no painel da Pagar.me em <em>Recebedores → Detalhes</em>
              (formato <code>rp_...</code>). A conta precisa estar sob a mesma master account
              configurada na Marketize.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="recipient_id">Recipient ID</Label>
        <Input
          id="recipient_id"
          value={recipientId}
          onChange={(e) => setRecipientId(e.target.value)}
          placeholder="rp_xxxxxxxxxxxxxxxx"
          autoComplete="off"
        />
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack} disabled={submitting}>
          Voltar
        </Button>
        <Button type="button" onClick={submit} disabled={!recipientId.trim() || submitting}>
          {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Vincular conta
        </Button>
      </div>
    </div>
  );
}