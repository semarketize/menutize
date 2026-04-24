import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CalendarClock, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "@/hooks/useRestaurant";
import { fmtBRL, WITHDRAW_FIXED_FEE_BRL, WITHDRAW_MIN_AMOUNT_BRL } from "./financeiro-utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type AutoWithdrawFrequency = "off" | "daily" | "weekly";

export interface AutoWithdrawConfig {
  enabled: boolean;
  frequency: AutoWithdrawFrequency;
  /** Limiar mínimo de saldo disponível para disparar o saque automático. */
  minBalance: number;
  /** Dia da semana (0=domingo) usado quando frequency=weekly. */
  weekday: number;
}

const DEFAULT_CONFIG: AutoWithdrawConfig = {
  enabled: false,
  frequency: "weekly",
  minBalance: 50,
  weekday: 1,
};

const WEEKDAYS = [
  { value: 1, label: "Segunda" },
  { value: 2, label: "Terça" },
  { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" },
  { value: 5, label: "Sexta" },
];

export function AutoWithdrawSettings() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const restaurantId = restaurant?.id;

  const [config, setConfig] = useState<AutoWithdrawConfig>(DEFAULT_CONFIG);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const { data, error } = await supabase
        .from("pagarme_auto_withdraw_settings")
        .select("enabled, frequency, weekday, min_balance")
        .eq("restaurant_id", restaurantId)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        console.error("[auto-withdraw] load", error);
        toast.error("Não foi possível carregar a configuração.");
      } else if (data) {
        setConfig({
          enabled: !!data.enabled,
          frequency: (data.frequency as AutoWithdrawFrequency) || "weekly",
          weekday: typeof data.weekday === "number" ? data.weekday : 1,
          minBalance: Number(data.min_balance) || 50,
        });
      } else {
        setConfig(DEFAULT_CONFIG);
      }
      setDirty(false);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  function update<K extends keyof AutoWithdrawConfig>(key: K, value: AutoWithdrawConfig[K]) {
    setConfig((c) => ({ ...c, [key]: value }));
    setDirty(true);
  }

  async function save() {
    if (!restaurantId) return;
    setSaving(true);
    try {
      const payload = {
        restaurant_id: restaurantId,
        enabled: config.enabled,
        frequency: config.frequency === "off" ? "weekly" : config.frequency,
        weekday: config.weekday,
        min_balance: config.minBalance,
        updated_by: user?.id ?? null,
      };
      const { error } = await supabase
        .from("pagarme_auto_withdraw_settings")
        .upsert(payload, { onConflict: "restaurant_id" });
      if (error) throw error;
    setDirty(false);
      toast.success("Configuração de saque automático salva.");
    } catch (err) {
      console.error("[auto-withdraw] save", err);
      toast.error((err as Error).message || "Não foi possível salvar a configuração.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-border/40">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-primary" />
          Saque automático
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Programe saques recorrentes para que o dinheiro disponível caia automaticamente na sua conta.
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-md border bg-muted/20 p-3">
          <div>
            <p className="text-sm font-medium">Habilitar saque automático</p>
            <p className="text-[11px] text-muted-foreground">
              Quando ligado, geramos um saque sempre que o saldo disponível ultrapassar o limite.
            </p>
          </div>
          <Switch checked={config.enabled} onCheckedChange={(v) => update("enabled", v)} />
        </div>

        <div className={config.enabled ? "space-y-5" : "space-y-5 opacity-50 pointer-events-none"}>
          <div className="space-y-2">
            <Label className="text-xs">Frequência</Label>
            <RadioGroup
              value={config.frequency}
              onValueChange={(v) => update("frequency", v as AutoWithdrawFrequency)}
              className="grid grid-cols-2 gap-2"
            >
              <Label
                htmlFor="freq-daily"
                className="flex items-center gap-2 rounded-md border p-3 cursor-pointer hover:bg-accent/40 [&:has([data-state=checked])]:border-primary [&:has([data-state=checked])]:bg-primary/5"
              >
                <RadioGroupItem id="freq-daily" value="daily" />
                <div>
                  <p className="text-sm font-medium">Diário</p>
                  <p className="text-[11px] text-muted-foreground">Todo dia útil pela manhã</p>
                </div>
              </Label>
              <Label
                htmlFor="freq-weekly"
                className="flex items-center gap-2 rounded-md border p-3 cursor-pointer hover:bg-accent/40 [&:has([data-state=checked])]:border-primary [&:has([data-state=checked])]:bg-primary/5"
              >
                <RadioGroupItem id="freq-weekly" value="weekly" />
                <div>
                  <p className="text-sm font-medium">Semanal</p>
                  <p className="text-[11px] text-muted-foreground">Em um dia escolhido da semana</p>
                </div>
              </Label>
            </RadioGroup>
          </div>

          {config.frequency === "weekly" && (
            <div className="space-y-2">
              <Label className="text-xs">Dia da semana</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => update("weekday", d.value)}
                    className={`px-3 py-1.5 rounded-md border text-xs transition-colors ${
                      config.weekday === d.value
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "bg-card hover:bg-accent"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="min-balance" className="text-xs">
              Saldo mínimo para sacar
            </Label>
            <CurrencyInput
              id="min-balance"
              value={config.minBalance}
              onChange={(v) => update("minBalance", v)}
            />
            <p className="text-[11px] text-muted-foreground">
              Sugestão: {fmtBRL(50)}. Saques abaixo de {fmtBRL(WITHDRAW_MIN_AMOUNT_BRL)} são rejeitados pela Pagar.me.
            </p>
          </div>

          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription className="text-xs">
              A tarifa de TED ({fmtBRL(WITHDRAW_FIXED_FEE_BRL)}) é cobrada a cada saque. Programar saques semanais
              normalmente sai mais barato que diários para volumes baixos.
            </AlertDescription>
          </Alert>
        </div>

        <div className="flex justify-end">
          <Button onClick={save} disabled={!dirty || saving || loading}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            {saving ? "Salvando..." : "Salvar configuração"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}