import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, Coffee } from "lucide-react";

interface TableSelectorProps {
  restaurantId: string;
  totalTables: number;
  selectedTable: string;
  onSelectTable: (table: string) => void;
}

export function TableSelector({ restaurantId, totalTables, selectedTable, onSelectTable }: TableSelectorProps) {
  // Fetch all active dine_in orders to determine occupied tables
  const { data: activeOrders = [] } = useQuery({
    queryKey: ["waiter-active-orders", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("table_number, id")
        .eq("restaurant_id", restaurantId)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"]);
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 10000,
  });

  const occupiedTables = new Set(activeOrders.map((o) => o.table_number).filter(Boolean));
  const tables = Array.from({ length: totalTables }, (_, i) => String(i + 1));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Coffee className="h-5 w-5 text-primary" />
          Selecione uma mesa
        </CardTitle>
        <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" /> Livre
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-amber-500 inline-block" /> Ocupada
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-primary inline-block" /> Selecionada
          </span>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2">
          {tables.map((t) => {
            const isOccupied = occupiedTables.has(t);
            const isSelected = selectedTable === t;

            return (
              <button
                key={t}
                onClick={() => onSelectTable(t)}
                className={`
                  relative flex flex-col items-center justify-center rounded-xl border-2 p-3 transition-all
                  ${isSelected 
                    ? "border-primary bg-primary/10 shadow-md scale-105" 
                    : isOccupied 
                      ? "border-amber-400 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 dark:border-amber-600" 
                      : "border-border bg-background hover:bg-muted hover:border-emerald-400"
                  }
                `}
              >
                <span className={`text-lg font-bold ${isSelected ? "text-primary" : isOccupied ? "text-amber-700 dark:text-amber-400" : "text-foreground"}`}>
                  {t}
                </span>
                {isOccupied && (
                  <Users className="h-3 w-3 text-amber-600 dark:text-amber-400 mt-0.5" />
                )}
                {isSelected && (
                  <Badge variant="default" className="absolute -top-2 -right-2 h-5 w-5 p-0 flex items-center justify-center text-[10px]">
                    ✓
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
