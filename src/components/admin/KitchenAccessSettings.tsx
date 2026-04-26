import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Tv, Copy, RefreshCw, ExternalLink, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

function generateCode(): string {
  // 6 dígitos numéricos — fácil de digitar e ler.
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Bloco de configuração do "Modo Cozinha":
 * - Liga/desliga o painel público da cozinha
 * - Gera/troca o código de acesso (revoga TVs antigas)
 * - Mostra link copiável pronto para abrir na TV
 *
 * Salvamento independente do formulário principal — evita conflitos
 * com o react-hook-form de Restaurant.tsx.
 */
export function KitchenAccessSettings() {
  const { restaurant } = useRestaurant();
  const { toast } = useToast();
  const qc = useQueryClient();

  const enabled = !!(restaurant as any)?.kitchen_access_enabled;
  const code = ((restaurant as any)?.kitchen_access_code as string | null) || "";
  const slug = (restaurant as any)?.slug || restaurant?.id;

  const [draftCode, setDraftCode] = useState(code);

  const update = useMutation({
    mutationFn: async (patch: { kitchen_access_enabled?: boolean; kitchen_access_code?: string | null }) => {
      if (!restaurant?.id) throw new Error("Restaurante não encontrado");
      const { error } = await supabase
        .from("restaurants")
        .update(patch as any)
        .eq("id", restaurant.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restaurant"] });
      toast({ title: "Modo Cozinha atualizado" });
    },
    onError: (e) => {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    },
  });

  const publicUrl =
    enabled && code && slug
      ? `${window.location.origin}/kitchen/${slug}?code=${encodeURIComponent(code)}`
      : null;

  const handleToggle = (next: boolean) => {
    // Ao ativar pela primeira vez, garante um código.
    if (next && !code) {
      const fresh = generateCode();
      setDraftCode(fresh);
      update.mutate({ kitchen_access_enabled: true, kitchen_access_code: fresh });
    } else {
      update.mutate({ kitchen_access_enabled: next });
    }
  };

  const handleSaveCode = () => {
    const trimmed = draftCode.trim();
    if (trimmed.length < 4) {
      toast({ title: "Código muito curto", description: "Use pelo menos 4 caracteres.", variant: "destructive" });
      return;
    }
    update.mutate({ kitchen_access_code: trimmed });
  };

  const handleGenerate = () => {
    const fresh = generateCode();
    setDraftCode(fresh);
    update.mutate({ kitchen_access_code: fresh });
  };

  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(
      () => toast({ title: `${label} copiado` }),
      () => toast({ title: "Não foi possível copiar", variant: "destructive" }),
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Tv className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Modo Cozinha (TV)</CardTitle>
        </div>
        <CardDescription>
          Tela enxuta para deixar fixa numa TV/tablet da cozinha mostrando os pedidos em preparo e os prontos
          para retirada. Sem valores, sem endereços — só o que a equipe precisa ver.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between rounded-md border bg-muted/20 p-3">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">Ativar Modo Cozinha</Label>
            <p className="text-xs text-muted-foreground">
              Quando ativo, libera o link público para abrir na TV.
            </p>
          </div>
          <Switch checked={enabled} onCheckedChange={handleToggle} disabled={update.isPending} />
        </div>

        <div className="space-y-2">
          <Label className="text-sm">Código de acesso</Label>
          <div className="flex gap-2">
            <Input
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value.replace(/\s+/g, "").slice(0, 16))}
              placeholder="Ex.: 482931"
              className="font-mono"
            />
            <Button variant="outline" onClick={handleSaveCode} disabled={update.isPending || !draftCode || draftCode === code}>
              Salvar
            </Button>
            <Button variant="outline" onClick={handleGenerate} disabled={update.isPending} title="Gerar novo código">
              <RefreshCw className={update.isPending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Trocar o código revoga o acesso da TV antiga automaticamente.
          </p>
        </div>

        {publicUrl ? (
          <div className="space-y-2">
            <Label className="text-sm">Link da TV</Label>
            <div className="flex gap-2">
              <Input value={publicUrl} readOnly className="font-mono text-xs" />
              <Button variant="outline" onClick={() => copy(publicUrl, "Link")}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" onClick={() => window.open(publicUrl, "_blank", "noopener,noreferrer")}>
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Abra esse link na TV/tablet da cozinha. Recomendamos colocar em tela cheia.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Ative o Modo Cozinha e defina um código para gerar o link da TV.
          </p>
        )}

        {update.isPending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Salvando…
          </div>
        )}
      </CardContent>
    </Card>
  );
}
