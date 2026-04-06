import { useRestaurant } from "@/hooks/useRestaurant";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, UtensilsCrossed, Copy, ExternalLink, Users, Coffee, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function WaiterMode() {
  const { restaurant, isLoading } = useRestaurant();
  const { toast } = useToast();

  // Active orders to determine occupied tables
  const { data: activeOrders = [] } = useQuery({
    queryKey: ["admin-waiter-active-orders", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("table_number")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"]);
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Modo Garçom" />
        <EmptyState icon={<UtensilsCrossed className="h-8 w-8" />} title="Restaurante não configurado" description="Configure seu restaurante primeiro." />
      </div>
    );
  }

  const waiterLink = `${window.location.origin}/waiter/${restaurant.id}`;
  const occupiedTables = new Set(activeOrders.map((o) => o.table_number).filter(Boolean));
  const totalTables = restaurant.total_tables || 10;
  const tables = Array.from({ length: totalTables }, (_, i) => String(i + 1));

  const handleCopyLink = () => {
    navigator.clipboard.writeText(waiterLink);
    toast({ title: "Link copiado!" });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Modo Garçom" icon={<UtensilsCrossed className="h-6 w-6" />} description="Gerencie o acesso dos garçons e visualize o status das mesas." />

      {/* Link do Garçom */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ExternalLink className="h-5 w-5 text-primary" />
            Link do Modo Garçom
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Compartilhe este link com seus garçons. Eles poderão acessar o modo garçom sem precisar de login no painel administrativo.
          </p>
          <div className="flex gap-2">
            <Input value={waiterLink} readOnly className="font-mono text-sm" />
            <Button onClick={handleCopyLink} variant="outline" className="shrink-0">
              <Copy className="h-4 w-4 mr-2" /> Copiar
            </Button>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div>
              <Label className="text-muted-foreground">Código de acesso</Label>
              <p className="font-mono font-bold">{restaurant.waiter_access_code || "Não definido"}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">Status</Label>
              <p>
                {restaurant.waiter_access_enabled ? (
                  <Badge className="bg-emerald-500 text-white">Ativo</Badge>
                ) : (
                  <Badge variant="secondary">Desativado</Badge>
                )}
              </p>
            </div>
          </div>
          {!restaurant.waiter_access_enabled && (
            <p className="text-sm text-amber-600">
              ⚠️ O modo garçom está desativado. Ative em Configurações → Informações para que os garçons possam acessar.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Visão Geral das Mesas */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Coffee className="h-5 w-5 text-primary" />
              Visão Geral das Mesas
            </CardTitle>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" /> Livre ({totalTables - occupiedTables.size})
              </span>
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full bg-amber-500 inline-block" /> Ocupada ({occupiedTables.size})
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
            {tables.map((t) => {
              const isOccupied = occupiedTables.has(t);
              return (
                <div
                  key={t}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 p-3 transition-all ${
                    isOccupied 
                      ? "border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-600"
                      : "border-border bg-background"
                  }`}
                >
                  <span className={`text-lg font-bold ${isOccupied ? "text-amber-700 dark:text-amber-400" : "text-foreground"}`}>
                    {t}
                  </span>
                  {isOccupied ? (
                    <Users className="h-3 w-3 text-amber-600 dark:text-amber-400 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-emerald-500 mt-0.5" />
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
