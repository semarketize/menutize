import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  Info,
  Loader2,
  Save,
  ShieldCheck,
  TimerReset,
  Users,
} from "lucide-react";

import { PageHeader } from "@/components/admin/PageHeader";
import {
  SuperAdminMetricCard,
  SuperAdminSurface,
} from "@/components/superadmin/SuperAdminPrimitives";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate } from "react-router-dom";

interface QueueSettings {
  whatsapp_daily_limit: number;
  whatsapp_send_window_start: number;
  whatsapp_send_window_end: number;
  whatsapp_min_interval_seconds: number;
}

const DEFAULT_SETTINGS: QueueSettings = {
  whatsapp_daily_limit: 80,
  whatsapp_send_window_start: 9,
  whatsapp_send_window_end: 21,
  whatsapp_min_interval_seconds: 25,
};

/**
 * Calcula um "score de risco de banimento" entre 0 e 100 com base nas configurações.
 * Quanto maior, mais perigoso. Heurística baseada em boas práticas anti-spam de números pessoais.
 */
function computeRiskScore(s: QueueSettings): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  // Limite diário — acima de 100 começa a pesar; acima de 200 é crítico
  if (s.whatsapp_daily_limit > 200) {
    score += 50;
    reasons.push("Limite diário acima de 200 mensagens — risco crítico de banimento");
  } else if (s.whatsapp_daily_limit > 150) {
    score += 35;
    reasons.push("Limite diário entre 150 e 200 mensagens — risco alto");
  } else if (s.whatsapp_daily_limit > 100) {
    score += 20;
    reasons.push("Limite diário entre 100 e 150 mensagens — risco moderado");
  } else if (s.whatsapp_daily_limit > 80) {
    score += 10;
  }

  // Intervalo entre envios — abaixo de 15s é arriscado, abaixo de 8s é crítico
  if (s.whatsapp_min_interval_seconds < 8) {
    score += 40;
    reasons.push("Intervalo abaixo de 8 segundos parece envio em massa automatizado");
  } else if (s.whatsapp_min_interval_seconds < 15) {
    score += 25;
    reasons.push("Intervalo entre 8 e 15 segundos é considerado agressivo");
  } else if (s.whatsapp_min_interval_seconds < 20) {
    score += 10;
  }

  // Janela horária — fora do horário comercial (8h-22h) é suspeito
  const start = s.whatsapp_send_window_start;
  const end = s.whatsapp_send_window_end;

  if (start < 7 || end > 23) {
    score += 25;
    reasons.push("Janela cruza horário noturno (antes das 7h ou depois das 23h) — alto risco de denúncia");
  } else if (start < 8 || end > 22) {
    score += 10;
    reasons.push("Janela próxima de horários sensíveis — clientes podem incomodar");
  }

  // Janela curta demais concentra envios e dispara filtros antispam
  const hours = end - start;
  if (hours <= 0) {
    score += 30;
    reasons.push("Janela inválida: hora de fim deve ser maior que hora de início");
  } else if (hours < 4) {
    score += 20;
    reasons.push("Janela menor que 4h concentra mensagens e parece envio em massa");
  } else if (hours < 6) {
    score += 10;
  }

  return { score: Math.min(100, score), reasons };
}

function getRiskLevel(score: number) {
  if (score >= 70) return { label: "Crítico", color: "destructive" as const, bar: "bg-destructive" };
  if (score >= 40) return { label: "Alto", color: "destructive" as const, bar: "bg-destructive/80" };
  if (score >= 20) return { label: "Moderado", color: "secondary" as const, bar: "bg-warning" };
  return { label: "Seguro", color: "secondary" as const, bar: "bg-success" };
}

const FIELD_DOCS: Record<keyof QueueSettings, { title: string; what: string; why: string; safeRange: string }> = {
  whatsapp_daily_limit: {
    title: "Limite por dia",
    what: "Número máximo de mensagens automáticas que cada restaurante pode enviar em 24h.",
    why: "Números pessoais (não-Cloud API) são banidos rapidamente quando ultrapassam ~100-150 mensagens/dia para contatos diferentes. Esse limite é a primeira defesa contra banimento em massa.",
    safeRange: "Recomendado: 60 a 100 msgs/dia.",
  },
  whatsapp_send_window_start: {
    title: "Janela início (hora)",
    what: "Hora do dia em que a fila pode começar a enviar mensagens (formato 24h, fuso de Brasília).",
    why: "Enviar de madrugada é a forma mais rápida de receber denúncia de spam, o que leva ao banimento. O WhatsApp pondera muito esse tipo de comportamento.",
    safeRange: "Recomendado: a partir das 8h ou 9h.",
  },
  whatsapp_send_window_end: {
    title: "Janela fim (hora)",
    what: "Última hora em que a fila pode enviar mensagens no dia.",
    why: "Mensagens depois das 22h tem alta taxa de denúncia. A janela define o horário comercial em que clientes esperam ser contatados.",
    safeRange: "Recomendado: até as 21h ou 22h.",
  },
  whatsapp_min_interval_seconds: {
    title: "Intervalo mínimo (segundos)",
    what: "Tempo mínimo entre uma mensagem e a próxima (com variação aleatória adicional).",
    why: "Envios muito rápidos (<10s) são o sinal mais óbvio de bot. O WhatsApp detecta cadência inumana e suspende o número. Intervalos maiores imitam comportamento humano.",
    safeRange: "Recomendado: 20 a 40 segundos.",
  },
};

export default function SuperWhatsAppAntibanQueue() {
  const { isSuperAdmin, loading } = useAuth();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<QueueSettings | null>(null);
  const [saving, setSaving] = useState(false);

  // Carrega configuração padrão (a primeira encontrada — ou usa default).
  // Como queremos governança global, tomamos a moda dos valores ou o primeiro restaurante.
  const settingsQuery = useQuery({
    queryKey: ["super-antiban-settings"],
    enabled: !loading && isSuperAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("whatsapp_daily_limit, whatsapp_send_window_start, whatsapp_send_window_end, whatsapp_min_interval_seconds")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as QueueSettings | null) ?? DEFAULT_SETTINGS;
    },
  });

  const restaurantsCountQuery = useQuery({
    queryKey: ["super-antiban-restaurants-count"],
    enabled: !loading && isSuperAdmin,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("restaurants")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  useEffect(() => {
    if (settingsQuery.data && !draft) {
      setDraft(settingsQuery.data);
    }
  }, [settingsQuery.data, draft]);

  const risk = useMemo(() => (draft ? computeRiskScore(draft) : { score: 0, reasons: [] }), [draft]);
  const level = getRiskLevel(risk.score);

  if (loading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!isSuperAdmin) return <Navigate to="/admin" replace />;

  const handleSave = async () => {
    if (!draft) return;
    if (draft.whatsapp_send_window_end <= draft.whatsapp_send_window_start) {
      toast.error("A hora de fim precisa ser maior que a hora de início.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("restaurants")
        .update({
          whatsapp_daily_limit: draft.whatsapp_daily_limit,
          whatsapp_send_window_start: draft.whatsapp_send_window_start,
          whatsapp_send_window_end: draft.whatsapp_send_window_end,
          whatsapp_min_interval_seconds: draft.whatsapp_min_interval_seconds,
        })
        .gte("created_at", "1970-01-01"); // afeta todos os restaurantes
      if (error) throw error;
      toast.success(`Configuração aplicada a ${restaurantsCountQuery.data ?? 0} restaurante(s).`);
      qc.invalidateQueries({ queryKey: ["super-antiban-settings"] });
      qc.invalidateQueries({ queryKey: ["wa-restaurant-settings"] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar configuração global.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Fila antibanimento (governança global)"
        description="Esses limites se aplicam a TODOS os restaurantes da plataforma. Donos não conseguem alterar — só você."
      />

      {/* Painel de risco */}
      <Card className="border-border/40">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Gauge className="h-5 w-5 text-primary" />
                Score de risco de banimento
              </CardTitle>
              <CardDescription>
                Calculado em tempo real conforme você ajusta os limites abaixo.
              </CardDescription>
            </div>
            <Badge variant={level.color} className="text-sm">
              {level.label} — {risk.score}/100
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full transition-all duration-300", level.bar)}
              style={{ width: `${risk.score}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Seguro</span>
            <span>Moderado</span>
            <span>Alto</span>
            <span>Crítico</span>
          </div>

          {risk.reasons.length === 0 ? (
            <Alert className="border-success/30 bg-success/5">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <AlertTitle className="text-success">Configuração dentro da faixa segura</AlertTitle>
              <AlertDescription className="text-success/80">
                Esses limites imitam comportamento humano e respeitam as boas práticas do WhatsApp pessoal.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert variant={risk.score >= 40 ? "destructive" : "default"}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>O que pode causar banimento</AlertTitle>
              <AlertDescription>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                  {risk.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Métricas globais */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SuperAdminMetricCard
          icon={<Users className="h-4 w-4" />}
          title="Restaurantes afetados"
          value={String(restaurantsCountQuery.data ?? "—")}
          description="Toda alteração se aplica a todos eles"
        />
        <SuperAdminMetricCard
          icon={<ShieldCheck className="h-4 w-4" />}
          title="Limite atual / dia"
          value={String(draft?.whatsapp_daily_limit ?? "—")}
          description="Mensagens automáticas por restaurante"
        />
        <SuperAdminMetricCard
          icon={<TimerReset className="h-4 w-4" />}
          title="Intervalo mínimo"
          value={draft ? `${draft.whatsapp_min_interval_seconds}s` : "—"}
          description="Pausa entre envios consecutivos"
        />
      </div>

      {/* Configuração */}
      <SuperAdminSurface
        title="Limites globais de envio"
        description="Ajuste os parâmetros abaixo. O score de risco no topo atualiza em tempo real."
      >
        {settingsQuery.isLoading || !draft ? (
          <div className="space-y-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <div className="space-y-6">
            {(Object.keys(FIELD_DOCS) as Array<keyof QueueSettings>).map((key) => {
              const doc = FIELD_DOCS[key];
              const isHour = key === "whatsapp_send_window_start" || key === "whatsapp_send_window_end";
              const min = key === "whatsapp_daily_limit" ? 1 : key === "whatsapp_min_interval_seconds" ? 5 : 0;
              const max = key === "whatsapp_daily_limit" ? 500 : key === "whatsapp_min_interval_seconds" ? 120 : 23;

              return (
                <div key={key} className="rounded-lg border border-border/40 bg-card p-4">
                  <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                    {/* Documentação */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {key === "whatsapp_daily_limit" && <ShieldCheck className="h-4 w-4 text-primary" />}
                        {key === "whatsapp_send_window_start" && <Clock className="h-4 w-4 text-primary" />}
                        {key === "whatsapp_send_window_end" && <Clock className="h-4 w-4 text-primary" />}
                        {key === "whatsapp_min_interval_seconds" && <TimerReset className="h-4 w-4 text-primary" />}
                        <h3 className="text-sm font-semibold">{doc.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">O que é: </span>
                        {doc.what}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Por que importa: </span>
                        {doc.why}
                      </p>
                      <div className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-1.5">
                        <Info className="h-3.5 w-3.5 text-primary" />
                        <p className="text-xs text-primary">{doc.safeRange}</p>
                      </div>
                    </div>

                    {/* Controle */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label htmlFor={key} className="text-xs">Valor atual</Label>
                        <span className="text-2xl font-bold tabular-nums">
                          {draft[key]}
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                            {key === "whatsapp_daily_limit" && "msgs"}
                            {isHour && "h"}
                            {key === "whatsapp_min_interval_seconds" && "s"}
                          </span>
                        </span>
                      </div>
                      <Slider
                        id={key}
                        value={[draft[key]]}
                        min={min}
                        max={max}
                        step={1}
                        onValueChange={(v) => setDraft({ ...draft, [key]: v[0] })}
                      />
                      <Input
                        type="number"
                        min={min}
                        max={max}
                        value={draft[key]}
                        onChange={(e) => {
                          const v = Math.max(min, Math.min(max, Number(e.target.value) || 0));
                          setDraft({ ...draft, [key]: v });
                        }}
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3 pt-2 border-t">
              <p className="text-xs text-muted-foreground sm:mr-auto">
                Salvar aplica imediatamente em <strong>{restaurantsCountQuery.data ?? 0}</strong> restaurante(s).
              </p>
              <Button
                variant="outline"
                onClick={() => setDraft(settingsQuery.data ?? DEFAULT_SETTINGS)}
                disabled={saving}
              >
                Restaurar
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Aplicar globalmente
              </Button>
            </div>
          </div>
        )}
      </SuperAdminSurface>
    </div>
  );
}