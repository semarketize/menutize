import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NumericInput } from "@/components/ui/numeric-input";
import { PercentInput } from "@/components/ui/percent-input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Info } from "lucide-react";

export interface SettlementValues {
  anticipation_enabled: boolean;
  anticipation_volume_percentage: number;
  anticipation_delay: number;
  transfer_enabled: boolean;
  transfer_interval: "daily" | "weekly" | "monthly";
  transfer_day: number;
}

export const DEFAULT_SETTLEMENT: SettlementValues = {
  anticipation_enabled: false,
  anticipation_volume_percentage: 100,
  anticipation_delay: 15,
  transfer_enabled: true,
  transfer_interval: "daily",
  transfer_day: 1,
};

interface Props {
  defaultValues?: Partial<SettlementValues>;
  onBack: () => void;
  onNext: (values: SettlementValues) => void;
}

export function AntecipationTransferStep({ defaultValues, onBack, onNext }: Props) {
  const [v, setV] = useState<SettlementValues>({ ...DEFAULT_SETTLEMENT, ...defaultValues });

  return (
    <div className="space-y-4">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          Estas opções definem **quando** o dinheiro das vendas cai na sua conta. Em caso de dúvida, mantenha o padrão (transferência diária, sem antecipação).
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label className="text-sm font-medium">Antecipação automática</Label>
              <p className="text-xs text-muted-foreground mt-1">
                Receba o valor das vendas no cartão de crédito antes do prazo padrão (D+30). Cobra uma taxa adicional da Pagar.me.
              </p>
            </div>
            <Switch checked={v.anticipation_enabled} onCheckedChange={(c) => setV({ ...v, anticipation_enabled: c })} />
          </div>

          {v.anticipation_enabled && (
            <div className="grid gap-3 md:grid-cols-2 border-t pt-4">
              <div>
                <Label className="text-xs">Volume a antecipar</Label>
                <PercentInput
                  min={1}
                  max={100}
                  decimals={0}
                  value={v.anticipation_volume_percentage}
                  onChange={(n) => setV({ ...v, anticipation_volume_percentage: n || 100 })}
                />
                <p className="text-[11px] text-muted-foreground mt-1">100% = antecipar tudo</p>
              </div>
              <div>
                <Label className="text-xs">Receber em D+</Label>
                <NumericInput
                  min={2}
                  max={31}
                  suffix="dias"
                  value={v.anticipation_delay}
                  onChange={(n) => setV({ ...v, anticipation_delay: n || 15 })}
                />
                <p className="text-[11px] text-muted-foreground mt-1">Padrão: 15 dias após a venda</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label className="text-sm font-medium">Transferência automática para conta bancária</Label>
              <p className="text-xs text-muted-foreground mt-1">
                Quando estiver ligado, a Pagar.me transfere automaticamente o saldo disponível para a sua conta na frequência escolhida. Recomendado.
              </p>
            </div>
            <Switch checked={v.transfer_enabled} onCheckedChange={(c) => setV({ ...v, transfer_enabled: c })} />
          </div>

          {v.transfer_enabled && (
            <div className="grid gap-3 md:grid-cols-2 border-t pt-4">
              <div>
                <Label className="text-xs">Periodicidade</Label>
                <Select value={v.transfer_interval} onValueChange={(val) => setV({ ...v, transfer_interval: val as SettlementValues["transfer_interval"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Diária</SelectItem>
                    <SelectItem value="weekly">Semanal</SelectItem>
                    <SelectItem value="monthly">Mensal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {v.transfer_interval !== "daily" && (
                <div>
                  <Label className="text-xs">
                    {v.transfer_interval === "weekly" ? "Dia da semana (1=seg, 7=dom)" : "Dia do mês (1-28)"}
                  </Label>
                  <NumericInput
                    min={1}
                    max={v.transfer_interval === "weekly" ? 7 : 28}
                    value={v.transfer_day}
                    onChange={(n) => setV({ ...v, transfer_day: n || 1 })}
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
        <Button type="button" onClick={() => onNext(v)}>Avançar</Button>
      </div>
    </div>
  );
}