import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Lightbulb } from "lucide-react";
import { CRMCustomer } from "@/hooks/useCRM";
import { useMemo } from "react";

export interface RFVSegment {
  key: string;
  label: string;
  description: string;
  color: string;
  bgColor: string;
  customers: CRMCustomer[];
}

const RFV_SEGMENTS: Omit<RFVSegment, "customers">[] = [
  { key: "champions", label: "Campeões", description: "Compraram recentemente, compram sempre e gastam muito", color: "text-emerald-700", bgColor: "bg-emerald-500/10 border-emerald-200" },
  { key: "loyal", label: "Leais", description: "Compram com frequência e gastam bem", color: "text-blue-700", bgColor: "bg-blue-500/10 border-blue-200" },
  { key: "potential", label: "Promessas", description: "Compraram recentemente e gastaram bastante, mas ainda poucos pedidos", color: "text-violet-700", bgColor: "bg-violet-500/10 border-violet-200" },
  { key: "at_risk", label: "Em Risco", description: "Costumavam comprar muito, mas estão sumindo", color: "text-amber-700", bgColor: "bg-amber-500/10 border-amber-200" },
  { key: "need_attention", label: "Precisam Atenção", description: "Ticket médio razoável, mas compraram poucas vezes recentemente", color: "text-orange-700", bgColor: "bg-orange-500/10 border-orange-200" },
  { key: "hibernating", label: "Hibernando", description: "Baixa em tudo — raramente compram, gastam pouco e sumiram", color: "text-red-700", bgColor: "bg-red-500/10 border-red-200" },
];

function calcRFVScores(customers: CRMCustomer[]) {
  if (customers.length === 0) return [];
  const now = Date.now();
  const recencies = customers.map(c => c.lastOrder ? (now - new Date(c.lastOrder).getTime()) / (1000 * 60 * 60 * 24) : 999);
  const frequencies = customers.map(c => c.totalOrders);
  const values = customers.map(c => c.totalSpent);

  const percentile = (arr: number[], val: number) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = sorted.findIndex(v => v >= val);
    return idx < 0 ? 100 : (idx / sorted.length) * 100;
  };

  return customers.map((c, i) => {
    // Recency: lower is better, so invert percentile
    const rPct = 100 - percentile(recencies, recencies[i]);
    const fPct = percentile(frequencies, frequencies[i]);
    const vPct = percentile(values, values[i]);

    const rScore = rPct >= 66 ? 3 : rPct >= 33 ? 2 : 1;
    const fScore = fPct >= 66 ? 3 : fPct >= 33 ? 2 : 1;
    const vScore = vPct >= 66 ? 3 : vPct >= 33 ? 2 : 1;

    let segment: string;
    const total = rScore + fScore + vScore;
    if (rScore >= 3 && fScore >= 3 && vScore >= 3) segment = "champions";
    else if (fScore >= 3 && vScore >= 2) segment = "loyal";
    else if (rScore >= 3 && vScore >= 2 && fScore <= 2) segment = "potential";
    else if (rScore <= 1 && fScore >= 2 && vScore >= 2) segment = "at_risk";
    else if (total >= 5) segment = "need_attention";
    else segment = "hibernating";

    return { customer: c, rScore, fScore, vScore, segment };
  });
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  customers: CRMCustomer[];
  onSelectCustomer?: (c: CRMCustomer) => void;
}

export function RFVMatrix({ customers, onSelectCustomer }: Props) {
  const segments = useMemo<RFVSegment[]>(() => {
    const scored = calcRFVScores(customers);
    return RFV_SEGMENTS.map(seg => ({
      ...seg,
      customers: scored.filter(s => s.segment === seg.key).map(s => s.customer),
    }));
  }, [customers]);

  const totalCustomers = customers.length;

  return (
    <div className="space-y-6">
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="py-4 px-5 flex items-start gap-3">
          <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">Segmentação RFV (Recência, Frequência, Valor)</p>
            <p>Cada cliente recebe uma pontuação de 1 a 3 em três dimensões: <strong>Recência</strong> (quão recente foi o último pedido), <strong>Frequência</strong> (quantas vezes comprou) e <strong>Valor</strong> (quanto gastou no total). A combinação dessas pontuações define em qual segmento cada cliente se encaixa.</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {segments.map(seg => {
          const pct = totalCustomers > 0 ? ((seg.customers.length / totalCustomers) * 100).toFixed(1) : "0";
          const totalRevenue = seg.customers.reduce((s, c) => s + c.totalSpent, 0);
          return (
            <Card key={seg.key} className={`border ${seg.bgColor}`}>
              <CardHeader className="pb-2 pt-4 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className={`text-sm font-semibold ${seg.color}`}>{seg.label}</CardTitle>
                  <Badge variant="secondary" className="text-xs font-bold">{seg.customers.length}</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">{seg.description}</p>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                  <span>{pct}% da base</span>
                  <span>{formatCurrency(totalRevenue)}</span>
                </div>
                {seg.customers.length > 0 && (
                  <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                    {seg.customers.slice(0, 8).map(c => (
                      <div
                        key={c.phone}
                        className="flex items-center justify-between text-xs p-1.5 rounded hover:bg-background/50 cursor-pointer"
                        onClick={() => onSelectCustomer?.(c)}
                      >
                        <span className="truncate font-medium">{c.name}</span>
                        <span className="tabular-nums text-muted-foreground">{formatCurrency(c.totalSpent)}</span>
                      </div>
                    ))}
                    {seg.customers.length > 8 && (
                      <p className="text-[10px] text-muted-foreground text-center pt-1">
                        +{seg.customers.length - 8} clientes
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
