import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, XCircle, Clock, Zap, Loader2, AlertTriangle } from "lucide-react";
import { isRestaurantOpen, type WorkingHourSlot } from "@/lib/restaurant-hours";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Mode = "auto" | "force_open" | "force_closed";

interface Props {
  restaurantId: string;
  workingHours: WorkingHourSlot[];
  manuallyClosed: boolean;
  manuallyOpened: boolean;
}

function getMode(closed: boolean, opened: boolean): Mode {
  if (closed) return "force_closed";
  if (opened) return "force_open";
  return "auto";
}

export function RestaurantStatusControl({ restaurantId, workingHours, manuallyClosed, manuallyOpened }: Props) {
  const qc = useQueryClient();
  const currentMode = getMode(manuallyClosed, manuallyOpened);
  const [pendingMode, setPendingMode] = useState<Mode | null>(null);

  const status = isRestaurantOpen(workingHours, manuallyClosed, manuallyOpened);
  const isOverride = currentMode !== "auto";

  const mutation = useMutation({
    mutationFn: async (mode: Mode) => {
      const updates = {
        manually_closed: mode === "force_closed",
        manually_opened: mode === "force_open",
      };
      const { error } = await supabase.from("restaurants").update(updates).eq("id", restaurantId);
      if (error) throw error;
    },
    onMutate: (mode) => setPendingMode(mode),
    onSuccess: (_, mode) => {
      qc.invalidateQueries({ queryKey: ["restaurant"] });
      qc.invalidateQueries({ queryKey: ["resolved-restaurant"] });
      const labels: Record<Mode, string> = {
        auto: "Modo automático ativado",
        force_open: "Restaurante aberto manualmente",
        force_closed: "Restaurante fechado manualmente",
      };
      toast.success(labels[mode]);
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar status"),
    onSettled: () => setPendingMode(null),
  });

  const options: { mode: Mode; label: string; icon: typeof Clock }[] = [
    { mode: "auto", label: "Automático", icon: Clock },
    { mode: "force_open", label: "Forçar aberto", icon: Zap },
    { mode: "force_closed", label: "Forçar fechado", icon: XCircle },
  ];

  return (
    <Card className={cn("transition-colors", isOverride && "border-amber-300 bg-amber-50/50")}>
      <CardContent className="pt-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="font-semibold text-base">Status do restaurante</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Controle manual sobre se o cardápio aceita pedidos.
            </p>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 text-xs py-1 px-2.5",
              status.open
                ? "border-success/40 bg-success/10 text-success"
                : "border-destructive/40 bg-destructive/10 text-destructive",
            )}
          >
            {status.open ? <CheckCircle className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
            {status.open ? "Aberto agora" : "Fechado agora"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {options.map(({ mode, label, icon: Icon }) => {
            const active = currentMode === mode;
            const loading = pendingMode === mode && mutation.isPending;
            return (
              <Button
                key={mode}
                type="button"
                variant={active ? "default" : "outline"}
                size="sm"
                disabled={mutation.isPending}
                onClick={() => !active && mutation.mutate(mode)}
                className={cn("justify-center gap-2 h-10", active && "shadow-sm")}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
                {label}
              </Button>
            );
          })}
        </div>

        {isOverride ? (
          <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-100/60 rounded-md p-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Você está <strong>forçando o status</strong> manualmente. Volte para <strong>Automático</strong> para
              voltar a usar os horários configurados abaixo.
            </span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No modo automático, o status segue os horários de funcionamento configurados abaixo.
            {!status.open && status.nextOpen && <> {status.nextOpen}.</>}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
