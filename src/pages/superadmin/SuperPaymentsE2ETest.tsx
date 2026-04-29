import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Loader2, PlayCircle, CheckCircle2, XCircle, AlertTriangle, FlaskConical } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ReportStep = { step: string; ok?: boolean; [k: string]: unknown };

interface E2EReport {
  started_at: string;
  finished_at?: string;
  pagarme_master_recipient_id_set?: boolean;
  steps: ReportStep[];
  pix_result?: Record<string, unknown>;
  card_result?: Record<string, unknown>;
  fatal_error?: string;
}

interface RestaurantOption {
  id: string;
  name: string;
}

export default function SuperPaymentsE2ETest() {
  const { isSuperAdmin, loading } = useAuth();
  const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<E2EReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    supabase
      .from("restaurants")
      .select("id, name")
      .order("name")
      .then(({ data }) => {
        if (data) setRestaurants(data as RestaurantOption[]);
      });
  }, [isSuperAdmin]);

  if (!loading && !isSuperAdmin) return <Navigate to="/auth" replace />;

  const runTest = async () => {
    if (!selectedId) return;
    setRunning(true);
    setError(null);
    setReport(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("pagarme-e2e-test", {
        body: { restaurant_id: selectedId },
      });
      if (invokeError) throw new Error(invokeError.message);
      setReport(data as E2EReport);
    } catch (e: any) {
      setError(e?.message || "Falha ao executar teste E2E.");
    } finally {
      setRunning(false);
    }
  };

  const selected = restaurants.find((r) => r.id === selectedId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Teste End-to-End — Pagar.me</h1>
        <p className="text-sm text-muted-foreground">
          Validação interna (sandbox) do fluxo completo de PIX, cartão, split e gravação em payment_transactions.
        </p>
      </div>

      <Alert>
        <FlaskConical className="h-4 w-4" />
        <AlertDescription>
          <strong>Ambiente sandbox.</strong> Este teste usa as chaves <code>sk_test_</code>/<code>pk_test_</code> da Pagar.me
          configuradas em segredos. Nenhum valor real é movimentado.
        </AlertDescription>
      </Alert>

      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          <strong>Importante:</strong> exige chaves <strong>sandbox</strong> (<code>sk_test_</code> e <code>pk_test_</code>).
          Se os segredos estiverem com chaves <strong>live</strong>, o teste é bloqueado automaticamente — caso contrário
          geraria <strong>cobranças reais</strong>.
        </AlertDescription>
      </Alert>

      <Alert>
        <FlaskConical className="h-4 w-4" />
        <AlertDescription>
          <strong>Validação de split:</strong> apenas <strong>cartão de crédito</strong> sandbox aciona o
          simulador PSP da Pagar.me e valida o array <code>split</code> de ponta a ponta. O <strong>PIX
          sandbox</strong> não simula liquidação com split — para validar PIX com split é preciso uma
          transação real (mínimo R$ 0,01) em produção. Veja{" "}
          <a
            href="https://docs.pagar.me/docs/simulador-psp"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            docs.pagar.me/docs/simulador-psp
          </a>.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Disparar teste</CardTitle>
          <CardDescription>
            Selecione o restaurante alvo. O teste cria um pedido sandbox, gera cobrança PIX e cartão de teste,
            valida split e grava em payment_transactions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Restaurante</Label>
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="max-w-md">
                <SelectValue placeholder="Selecione um restaurante…" />
              </SelectTrigger>
              <SelectContent>
                {restaurants.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <p className="text-xs text-muted-foreground">
                Alvo: <strong>{selected.name}</strong> (<code className="text-[10px]">{selected.id}</code>)
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={runTest} disabled={running || !selectedId} size="lg">
              {running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
              {running ? "Executando…" : "Rodar teste sandbox"}
            </Button>
            {report?.finished_at && (
              <span className="text-xs text-muted-foreground">
                Concluído em {new Date(report.finished_at).toLocaleTimeString()}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {report && <ReportView report={report} />}
    </div>
  );
}

function ReportView({ report }: { report: E2EReport }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Relatório da execução</CardTitle>
            <CardDescription>
              Início: {new Date(report.started_at).toLocaleString()} —
              Master recipient configurado:{" "}
              <Badge variant={report.pagarme_master_recipient_id_set ? "default" : "destructive"}>
                {report.pagarme_master_recipient_id_set ? "Sim" : "Não"}
              </Badge>
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="steps">
          <TabsList>
            <TabsTrigger value="steps">Passos ({report.steps?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="pix">PIX</TabsTrigger>
            <TabsTrigger value="card">Cartão</TabsTrigger>
            <TabsTrigger value="raw">JSON bruto</TabsTrigger>
          </TabsList>

          <TabsContent value="steps" className="space-y-2">
            {(report.steps || []).map((s, i) => (
              <StepRow key={i} step={s} />
            ))}
            {report.fatal_error && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{report.fatal_error}</AlertDescription>
              </Alert>
            )}
          </TabsContent>

          <TabsContent value="pix">
            <ResultBlock label="PIX" data={report.pix_result} />
          </TabsContent>
          <TabsContent value="card">
            <ResultBlock label="Cartão" data={report.card_result} />
          </TabsContent>
          <TabsContent value="raw">
            <pre className="text-[11px] bg-muted p-3 rounded-md overflow-auto max-h-[500px]">
              {JSON.stringify(report, null, 2)}
            </pre>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function StepRow({ step }: { step: ReportStep }) {
  const ok = step.ok !== false && !step.error;
  return (
    <div className="flex items-start gap-3 rounded-md border p-3">
      {ok ? (
        <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
      ) : (
        <XCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{step.step}</p>
        <pre className="text-[10px] text-muted-foreground mt-1 overflow-x-auto">
          {JSON.stringify(
            Object.fromEntries(Object.entries(step).filter(([k]) => k !== "step")),
            null,
            2,
          )}
        </pre>
      </div>
    </div>
  );
}

function ResultBlock({ label, data }: { label: string; data?: Record<string, unknown> }) {
  if (!data) return <p className="text-sm text-muted-foreground">Sem dados de {label}.</p>;
  return (
    <pre className="text-[11px] bg-muted p-3 rounded-md overflow-auto max-h-[400px]">
      {JSON.stringify(data, null, 2)}
    </pre>
  );
}
