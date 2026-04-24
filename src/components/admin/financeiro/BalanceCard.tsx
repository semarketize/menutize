import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowDownToLine, RefreshCw, Wallet, Clock, Truck, AlertCircle } from "lucide-react";
import { fmtBRL } from "./financeiro-utils";
import type { PagarmeBalance } from "@/hooks/usePagarmeBalance";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface BalanceCardProps {
  balance: PagarmeBalance | undefined;
  isLoading: boolean;
  onRefresh: () => void;
  onWithdraw: () => void;
  isRefreshing?: boolean;
}

export function BalanceCard({
  balance,
  isLoading,
  onRefresh,
  onWithdraw,
  isRefreshing,
}: BalanceCardProps) {
  const available = balance?.available_amount ?? 0;
  const waiting = balance?.waiting_funds_amount ?? 0;
  const transferred = balance?.transferred_amount ?? 0;
  const isMock = !!balance?.isMock;

  return (
    <Card className="border-border/40 overflow-hidden">
      <CardContent className="p-5 space-y-4">
        {isMock && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 leading-relaxed">
              <span className="font-semibold">Visualização de demonstração.</span>{" "}
              A integração com a API de saldo da Pagar.me será ativada na próxima fase. Os valores reais aparecerão aqui automaticamente.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Tile
            icon={Wallet}
            label="Disponível para saque"
            value={fmtBRL(available)}
            tone="success"
            loading={isLoading}
          />
          <Tile
            icon={Clock}
            label="A receber"
            value={fmtBRL(waiting)}
            hint="PIX em D+1 e cartão em D+30"
            loading={isLoading}
          />
          <Tile
            icon={Truck}
            label="Em trânsito"
            value={fmtBRL(transferred)}
            hint="Saques já solicitados"
            loading={isLoading}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between pt-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              {balance
                ? `Atualizado ${format(new Date(balance.updated_at), "dd/MM 'às' HH:mm", { locale: ptBR })}`
                : "Carregando saldo..."}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing || isLoading}
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
            <Button size="sm" onClick={onWithdraw} disabled={isMock || available <= 0}>
              <ArrowDownToLine className="h-4 w-4" />
              Solicitar saque
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  loading,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint?: string;
  tone?: "success";
  loading?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-card p-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span>{label}</span>
      </div>
      <p
        className={`mt-2 text-2xl font-bold tabular-nums ${
          tone === "success" ? "text-green-700" : "text-foreground"
        }`}
      >
        {loading ? "—" : value}
      </p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      {tone === "success" && !loading && (
        <Badge variant="outline" className="mt-2 text-[10px] font-medium">
          Pode sacar agora
        </Badge>
      )}
    </div>
  );
}