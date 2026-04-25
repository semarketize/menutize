import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Loader2, Copy, ExternalLink, CheckCircle2, XCircle, FileText, Eye, Star, AlertTriangle, Link2, Info, Stethoscope, RefreshCw, Clock } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatBRL } from "@/lib/format";
import { ManualLinkRecipientDialog } from "@/components/superadmin/ManualLinkRecipientDialog";

type Status = "pending" | "in_creation" | "linked" | "rejected";
type Tab = Status | "in_affiliation";

interface ActivationRequest {
  id: string;
  restaurant_id: string;
  requested_by: string;
  status: Status;
  payload: any;
  documents: any;
  notes_admin: string | null;
  rejection_reason: string | null;
  linked_recipient_id: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const statusLabels: Record<Status, string> = {
  pending: "Pendente",
  in_creation: "Em criação",
  linked: "Vinculado",
  rejected: "Rejeitado",
};

const tabLabels: Record<Tab, string> = {
  pending: "Pendente",
  in_creation: "Em criação",
  linked: "Vinculado",
  in_affiliation: "Em afiliação",
  rejected: "Rejeitado",
};

const AFFILIATION_RECIPIENT_STATUSES = ["affiliation", "registration", "under_review"] as const;

function timeSince(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (!isFinite(ms) || ms < 0) return "—";
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return `${Math.max(1, Math.floor(ms / 60_000))} min`;
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)} dia(s)`;
}

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  checking: "Conta corrente",
  savings: "Conta poupança",
  checking_joint: "Conta corrente conjunta",
  savings_joint: "Conta poupança conjunta",
};

const TRANSFER_INTERVAL_LABEL: Record<string, string> = {
  daily: "Diária",
  weekly: "Semanal",
  monthly: "Mensal",
};

function formatPhone(p: any): string {
  if (!p) return "—";
  if (typeof p === "string") return p;
  const ddd = p.area_code ?? "";
  const num = p.number ?? "";
  const type = p.type === "landline" ? " (fixo)" : p.type === "mobile" ? " (celular)" : "";
  if (!ddd && !num) return "—";
  return `(${ddd}) ${num}${type}`;
}

function formatAddress(o: any): string {
  if (!o) return "—";
  const parts = [
    `${o.street ?? ""}, ${o.number ?? ""}${o.complement ? " — " + o.complement : ""}`.trim(),
    o.neighborhood,
    `${o.city ?? ""}/${o.state ?? ""}`,
    o.cep ? `CEP ${o.cep}` : "",
  ].filter((s) => s && s.trim() && s !== ",");
  return parts.join(" • ") || "—";
}

function fmtMoney(v: any): string {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return "—";
  return formatBRL(n);
}

export default function SuperPaymentActivations() {
  const { isSuperAdmin, loading } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("pending");
  const [selected, setSelected] = useState<ActivationRequest | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagResult, setDiagResult] = useState<any>(null);
  const [diagRecipient, setDiagRecipient] = useState("");
  const qc = useQueryClient();
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const runDiagnostics = async (recipientId?: string) => {
    setDiagLoading(true);
    setDiagResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("pagarme-diagnostics", {
        body: recipientId ? { recipient_id: recipientId } : {},
      });
      if (error) throw new Error(error.message);
      setDiagResult(data);
    } catch (e: any) {
      toast({ title: "Falha no diagnóstico", description: e?.message ?? "Tente novamente.", variant: "destructive" });
    } finally {
      setDiagLoading(false);
    }
  };

  const { data: requests, isLoading } = useQuery({
    queryKey: ["payment-activation-requests", tab],
    enabled: !loading && isSuperAdmin,
    queryFn: async () => {
      // Aba "Em afiliação": linked + recipient ainda não 'active'.
      if (tab === "in_affiliation") {
        // 1) Restaurantes com recipient em afiliação/registration/under_review.
        const { data: recs, error: recErr } = await (supabase as any)
          .from("restaurant_payment_recipients")
          .select("restaurant_id, recipient_status, last_synced_at")
          .in("recipient_status", AFFILIATION_RECIPIENT_STATUSES);
        if (recErr) throw recErr;
        const recRows = (recs ?? []) as Array<{
          restaurant_id: string;
          recipient_status: string;
          last_synced_at: string | null;
        }>;
        const ids = recRows.map((r) => r.restaurant_id);
        if (ids.length === 0) return [] as ActivationRequest[];

        // 2) Solicitação 'linked' mais recente desses restaurantes.
        const { data, error } = await (supabase as any)
          .from("payment_activation_requests")
          .select("*")
          .eq("status", "linked")
          .in("restaurant_id", ids)
          .order("created_at", { ascending: false });
        if (error) throw error;

        // Anexa metadados do recipient para o card.
        const byRestaurant = new Map(recRows.map((r) => [r.restaurant_id, r]));
        return ((data ?? []) as ActivationRequest[]).map((r) => ({
          ...r,
          payload: {
            ...(r.payload || {}),
            __recipient: byRestaurant.get(r.restaurant_id),
          },
        }));
      }

      const { data, error } = await (supabase as any)
        .from("payment_activation_requests")
        .select("*")
        .eq("status", tab)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ActivationRequest[];
    },
  });

  const syncRecipient = async (restaurantId: string) => {
    setSyncingId(restaurantId);
    try {
      const { data, error } = await supabase.functions.invoke("pagarme-sync-recipient", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw new Error(error.message);
      const r = data as { became_active?: boolean; pagarme_status?: string };
      if (r?.became_active) {
        toast({ title: "🎉 Conta aprovada na Pagar.me!", description: "Restaurante já pode sacar." });
      } else {
        toast({ title: "Status sincronizado", description: r?.pagarme_status || "ok" });
      }
      qc.invalidateQueries({ queryKey: ["payment-activation-requests"] });
    } catch (e: any) {
      toast({ title: "Falha ao sincronizar", description: e?.message ?? "Tente novamente.", variant: "destructive" });
    } finally {
      setSyncingId(null);
    }
  };

  const restaurantIds = useMemo(() => Array.from(new Set((requests ?? []).map((r) => r.restaurant_id))), [requests]);
  const { data: restaurants } = useQuery({
    queryKey: ["activations-restaurants", restaurantIds.join(",")],
    enabled: restaurantIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("restaurants").select("id, name, slug").in("id", restaurantIds);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.id, r]));
    },
  });

  if (loading) return <div className="p-6 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>;
  if (!isSuperAdmin) return <Navigate to="/auth" replace />;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ativações de pagamento</h1>
          <p className="text-sm text-muted-foreground">
            Solicitações enviadas pelos restaurantes para você revisar e cadastrar manualmente na Pagar.me.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDiagOpen(true);
              setDiagResult(null);
              runDiagnostics();
            }}
          >
            <Stethoscope className="h-4 w-4 mr-2" /> Diagnóstico Pagar.me
          </Button>
          <Button type="button" onClick={() => setManualOpen(true)}>
            <Link2 className="h-4 w-4 mr-2" /> Vincular recebedor manualmente
          </Button>
        </div>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Qual ID copiar do painel da Pagar.me?</AlertTitle>
        <AlertDescription className="text-sm space-y-2 mt-1">
          <p>
            Na lista de recebedores da Pagar.me/Stone aparecem dois identificadores. Use sempre o
            <strong> ID do recebedor</strong>, que está em <em>Informações do recebedor</em>.
          </p>
          <ul className="text-xs list-disc pl-5 space-y-1">
            <li>
              <code className="font-mono">re_…</code> ou <code className="font-mono">rp_…</code> — <strong>Recipient ID</strong>.
              É este que cole no campo de vinculação. Funciona como destino do split.
            </li>
            <li>
              <code className="font-mono">ba_…</code> — <strong>Bank Account ID</strong>. <strong>Não usar.</strong> É apenas
              referência interna da conta bancária e não habilita pagamentos.
            </li>
          </ul>
        </AlertDescription>
      </Alert>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="pending">Pendentes</TabsTrigger>
          <TabsTrigger value="in_creation">Em criação</TabsTrigger>
          <TabsTrigger value="linked">Vinculados</TabsTrigger>
          <TabsTrigger value="in_affiliation">Em afiliação</TabsTrigger>
          <TabsTrigger value="rejected">Rejeitados</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando solicitações...</div>
          ) : !requests || requests.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Nenhuma solicitação {tabLabels[tab].toLowerCase()}.</CardContent></Card>
          ) : (
            <div className="grid gap-3">
              {requests.map((req) => {
                const r = restaurants?.[req.restaurant_id];
                const company = req.payload?.company ?? {};
                const recInfo = (req.payload as any)?.__recipient as
                  | { recipient_status?: string; last_synced_at?: string | null }
                  | undefined;
                const isAffiliationTab = tab === "in_affiliation";
                return (
                  <Card key={req.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => setSelected(req)}>
                    <CardContent className="py-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{r?.name || company.legal_name || req.restaurant_id}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {company.legal_type === "pj" ? "PJ" : "PF"} • {company.document || "—"} • Enviado {new Date(req.created_at).toLocaleString("pt-BR")}
                        </p>
                        {isAffiliationTab && (
                          <p className="text-xs text-amber-700 mt-1 flex items-center gap-1.5">
                            <Clock className="h-3 w-3" />
                            Vinculado há {timeSince(req.reviewed_at || req.created_at)} • Pagar.me: <strong>{recInfo?.recipient_status || "—"}</strong>
                            {recInfo?.last_synced_at && (
                              <span className="opacity-70">• verificado há {timeSince(recInfo.last_synced_at)}</span>
                            )}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="secondary">
                          {isAffiliationTab ? "Em afiliação" : statusLabels[req.status]}
                        </Badge>
                        {req.payload?.version === 2 && <Badge variant="outline" className="text-[10px]">v2</Badge>}
                        {isAffiliationTab && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={syncingId === req.restaurant_id}
                            onClick={(e) => {
                              e.stopPropagation();
                              syncRecipient(req.restaurant_id);
                            }}
                          >
                            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${syncingId === req.restaurant_id ? "animate-spin" : ""}`} />
                            Sincronizar
                          </Button>
                        )}
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ActivationDetailSheet
        request={selected}
        restaurantName={selected ? restaurants?.[selected.restaurant_id]?.name : undefined}
        onClose={() => setSelected(null)}
      />

      <ManualLinkRecipientDialog open={manualOpen} onOpenChange={setManualOpen} />

      <Sheet open={diagOpen} onOpenChange={setDiagOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-primary" /> Diagnóstico Pagar.me
            </SheetTitle>
            <SheetDescription>
              Confere qual conta master a <code>PAGARME_SECRET_KEY</code> está acessando e testa, opcionalmente, um Recipient ID.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            <div className="rounded-md border p-3 space-y-2">
              <Label className="text-sm font-medium">Testar um Recipient ID (opcional)</Label>
              <div className="flex gap-2">
                <Input
                  value={diagRecipient}
                  onChange={(e) => setDiagRecipient(e.target.value)}
                  placeholder="re_... ou rp_..."
                  autoComplete="off"
                />
                <Button
                  type="button"
                  disabled={diagLoading}
                  onClick={() => runDiagnostics(diagRecipient.trim() || undefined)}
                >
                  {diagLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Rodar"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Se o ID retornar erro, ele <strong>não pertence</strong> à master account configurada (ou está em outro ambiente test/live).
              </p>
            </div>

            {diagLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Consultando Pagar.me...
              </div>
            )}

            {diagResult && (
              <div className="space-y-3">
                <div className="rounded-md border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">Chave configurada</Label>
                    <Badge variant={diagResult.recipients_endpoint?.ok ? "default" : "destructive"}>
                      {diagResult.recipients_endpoint?.ok ? "Válida" : "Rejeitada"}
                    </Badge>
                  </div>
                  <div className="text-xs space-y-1">
                    <p><span className="text-muted-foreground">Secret key:</span> <code>{diagResult.secret_key_masked}</code></p>
                    <p>
                      <span className="text-muted-foreground">Ambiente detectado:</span>{" "}
                      <Badge variant={diagResult.environment_from_key === "test" ? "secondary" : "outline"}>
                        {diagResult.environment_from_key}
                      </Badge>
                    </p>
                    {diagResult.configured_account_id && (
                      <p><span className="text-muted-foreground">PAGARME_ACCOUNT_ID:</span> <code>{diagResult.configured_account_id}</code></p>
                    )}
                    {diagResult.configured_master_recipient_id && (
                      <p><span className="text-muted-foreground">PAGARME_MASTER_RECIPIENT_ID:</span> <code>{diagResult.configured_master_recipient_id}</code></p>
                    )}
                  </div>
                </div>

                <div className="rounded-md border p-3 space-y-1 text-xs">
                  <p className="text-sm font-medium">Endpoint /recipients</p>
                  <p><span className="text-muted-foreground">HTTP:</span> {diagResult.recipients_endpoint?.status}</p>
                  <p><span className="text-muted-foreground">Recipients retornados:</span> {diagResult.recipients_endpoint?.count_returned}</p>
                  {diagResult.recipients_endpoint?.first_recipient_id && (
                    <p><span className="text-muted-foreground">Primeiro ID na conta:</span> <code>{diagResult.recipients_endpoint.first_recipient_id}</code></p>
                  )}
                  {diagResult.recipients_endpoint?.error && (
                    <p className="text-destructive">Erro: {diagResult.recipients_endpoint.error}</p>
                  )}
                </div>

                {diagResult.master_recipient_check && (
                  <div className="rounded-md border p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">Master recipient configurado</p>
                      <Badge variant={diagResult.master_recipient_check.ok ? "default" : "destructive"}>
                        {diagResult.master_recipient_check.ok ? "OK" : "Falhou"}
                      </Badge>
                    </div>
                    <p><code>{diagResult.master_recipient_check.recipient_id}</code></p>
                    {diagResult.master_recipient_check.name && (
                      <p><span className="text-muted-foreground">Nome:</span> {diagResult.master_recipient_check.name}</p>
                    )}
                    {diagResult.master_recipient_check.recipient_status && (
                      <p><span className="text-muted-foreground">Status:</span> {diagResult.master_recipient_check.recipient_status}</p>
                    )}
                    {diagResult.master_recipient_check.error && (
                      <p className="text-destructive">Erro: {diagResult.master_recipient_check.error}</p>
                    )}
                  </div>
                )}

                {diagResult.recipient_check && (
                  <div className="rounded-md border p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">Recipient testado</p>
                      <Badge variant={diagResult.recipient_check.ok ? "default" : "destructive"}>
                        {diagResult.recipient_check.ok ? "Pertence à conta" : "Inacessível"}
                      </Badge>
                    </div>
                    <p><code>{diagResult.recipient_check.recipient_id}</code></p>
                    {diagResult.recipient_check.name && (
                      <p><span className="text-muted-foreground">Nome:</span> {diagResult.recipient_check.name}</p>
                    )}
                    {diagResult.recipient_check.recipient_status && (
                      <p><span className="text-muted-foreground">Status na Pagar.me:</span> {diagResult.recipient_check.recipient_status}</p>
                    )}
                    {diagResult.recipient_check.error && (
                      <p className="text-destructive">Erro: {diagResult.recipient_check.error}</p>
                    )}
                  </div>
                )}

                {Array.isArray(diagResult.issues) && diagResult.issues.length > 0 && (
                  <div className="space-y-2">
                    {diagResult.issues.map((issue: any, idx: number) => {
                      const isError = issue.severity === "error";
                      const isWarn = issue.severity === "warning";
                      const Icon = isError ? XCircle : isWarn ? AlertTriangle : CheckCircle2;
                      return (
                        <Alert
                          key={`${issue.code}-${idx}`}
                          variant={isError ? "destructive" : "default"}
                        >
                          <Icon className="h-4 w-4" />
                          <AlertTitle className="text-sm">{issue.title}</AlertTitle>
                          <AlertDescription className="text-xs space-y-2 mt-1">
                            <p>{issue.detail}</p>
                            {Array.isArray(issue.steps) && issue.steps.length > 0 && (
                              <div>
                                <p className="font-medium">Como corrigir:</p>
                                <ol className="list-decimal pl-5 space-y-0.5 mt-1">
                                  {issue.steps.map((s: string, i: number) => (
                                    <li key={i}>{s}</li>
                                  ))}
                                </ol>
                              </div>
                            )}
                          </AlertDescription>
                        </Alert>
                      );
                    })}
                  </div>
                )}

                {diagResult.hint && (
                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription className="text-xs">{diagResult.hint}</AlertDescription>
                  </Alert>
                )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ActivationDetailSheet({ request, restaurantName, onClose }: { request: ActivationRequest | null; restaurantName?: string; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [recipientId, setRecipientId] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (!request) return null;

  const payload = request.payload ?? {};
  const isV2 = payload.version === 2;
  const company = payload.company ?? {};
  const bank = payload.bank ?? {};
  const settlement = payload.settlement ?? null;
  // v1: payload.partner (objeto único). v2: payload.partners (array). Normalizamos para array.
  const partners: any[] = isV2
    ? (Array.isArray(payload.partners) ? payload.partners : [])
    : payload.partner ? [{
        full_name: payload.partner.partner_full_name,
        cpf: payload.partner.partner_cpf,
        birth_date: payload.partner.partner_birth_date,
        mother_name: payload.partner.partner_mother_name,
        email: payload.partner.partner_email,
        phone: payload.partner.partner_phone,
        occupation: payload.partner.partner_occupation,
        is_primary: true,
        cep: payload.partner.partner_cep,
        street: payload.partner.partner_street,
        number: payload.partner.partner_number,
        complement: payload.partner.partner_complement,
        neighborhood: payload.partner.partner_neighborhood,
        city: payload.partner.partner_city,
        state: payload.partner.partner_state,
      }] : [];
  const docs = request.documents ?? {};

  const copyJSON = () => {
    navigator.clipboard.writeText(JSON.stringify(request.payload, null, 2));
    toast({ title: "Copiado!", description: "Cole no painel da Pagar.me." });
  };

  const copyBlock = (label: string, lines: Array<[string, any]>) => {
    const text = lines
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "" && String(v) !== "—")
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    toast({ title: `${label} copiado!`, description: "Cole no campo correspondente do Pagar.me." });
  };

  const setStatus = async (status: Status, extra: Partial<ActivationRequest> = {}) => {
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await (supabase as any)
        .from("payment_activation_requests")
        .update({
          status,
          reviewed_at: new Date().toISOString(),
          reviewed_by: auth?.user?.id,
          notes_admin: adminNote || request.notes_admin,
          ...extra,
        })
        .eq("id", request.id);
      if (error) throw error;
      toast({ title: "Status atualizado" });
      qc.invalidateQueries({ queryKey: ["payment-activation-requests"] });
      onClose();
    } catch (e: any) {
      toast({ title: "Erro", description: e?.message ?? "Tente novamente.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const linkRecipient = async () => {
    const rid = recipientId.trim();
    if (!/^(re|rp)_[A-Za-z0-9]+$/.test(rid)) {
      toast({
        title: "Recipient ID inválido",
        description: "Deve começar com re_ ou rp_. Não use o ID da conta bancária (ba_…).",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("pagarme-link-recipient", {
        body: { restaurant_id: request.restaurant_id, recipient_id: rid },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);

      const wasRejected = request.status === "rejected";
      await (supabase as any)
        .from("payment_activation_requests")
        .update({
          status: "linked",
          linked_recipient_id: rid,
          reviewed_at: new Date().toISOString(),
          notes_admin: adminNote || request.notes_admin,
          // Ao reabrir uma solicitação rejeitada, limpa o motivo para evitar exibição enganosa.
          ...(wasRejected ? { rejection_reason: null } : {}),
        })
        .eq("id", request.id);

      toast({
        title: wasRejected ? "Solicitação reaberta e vinculada!" : "Conta vinculada!",
        description: "O restaurante já pode ativar PIX/cartão.",
      });
      qc.invalidateQueries({ queryKey: ["payment-activation-requests"] });
      onClose();
    } catch (e: any) {
      toast({ title: "Erro ao vincular", description: e?.message ?? "Verifique o Recipient ID.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!rejectReason.trim()) {
      toast({ title: "Informe o motivo", variant: "destructive" });
      return;
    }
    await setStatus("rejected", { rejection_reason: rejectReason });
  };

  const viewDocument = async (path: string) => {
    try {
      const { data, error } = await supabase.storage.from("restaurant-assets").createSignedUrl(path.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/(public|sign)\/restaurant-assets\//, ""), 300);
      if (error || !data?.signedUrl) {
        // path might already be a public URL
        window.open(path, "_blank");
        return;
      }
      window.open(data.signedUrl, "_blank");
    } catch {
      window.open(path, "_blank");
    }
  };

  return (
    <Sheet open={!!request} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {restaurantName || company.legal_name}
            {isV2 && <Badge variant="outline" className="text-[10px]">payload v2</Badge>}
          </SheetTitle>
          <SheetDescription>Solicitação de ativação enviada em {new Date(request.created_at).toLocaleString("pt-BR")}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <Section
            title={company.legal_type === "pj" ? "Empresa" : "Pessoa Física"}
            onCopy={() => copyBlock("Bloco empresa", [
              ["Tipo", company.legal_type === "pj" ? "Pessoa Jurídica" : "Pessoa Física"],
              [company.legal_type === "pj" ? "CNPJ" : "CPF", company.document],
              [company.legal_type === "pj" ? "Razão social" : "Nome", company.legal_name],
              ["Nome fantasia", company.trading_name],
              ["Tipo societário", company.company_type],
              ["Data de fundação", company.founding_date],
              ["Data de nascimento", company.birth_date],
              ["Nome da mãe", company.mother_name],
              ["Ocupação", company.occupation],
              ["Faturamento anual", fmtMoney(company.annual_revenue)],
              ["Faturamento mensal", fmtMoney(company.monthly_revenue)],
              ["E-mail", company.email],
              ["Telefone", formatPhone(company.phone)],
              ["Site", company.website],
              ["Descrição", company.description],
              ["Endereço", formatAddress(company)],
              ["Ponto de referência", company.reference_point],
            ])}
          >
            <Field label="Tipo" value={company.legal_type === "pj" ? "Pessoa Jurídica" : "Pessoa Física"} />
            <Field label={company.legal_type === "pj" ? "CNPJ" : "CPF"} value={company.document} />
            <Field label={company.legal_type === "pj" ? "Razão social" : "Nome"} value={company.legal_name} />
            {company.legal_type === "pj" && (
              <>
                <Field label="Nome fantasia" value={company.trading_name} />
                <Field label="Tipo societário" value={company.company_type} />
                <Field label="Data de fundação" value={company.founding_date} />
                <Field label="Faturamento anual" value={fmtMoney(company.annual_revenue)} />
              </>
            )}
            {company.legal_type === "pf" && (
              <>
                <Field label="Data de nascimento" value={company.birth_date} />
                <Field label="Nome da mãe" value={company.mother_name} />
                <Field label="Ocupação" value={company.occupation} />
              </>
            )}
            <Field label="Faturamento mensal" value={fmtMoney(company.monthly_revenue)} />
            <Field label="E-mail" value={company.email} />
            <Field label="Telefone" value={formatPhone(company.phone)} />
            {company.website && <Field label="Site" value={company.website} />}
            {company.description && <Field label="Descrição" value={company.description} />}
            <Field label="Endereço" value={formatAddress(company)} />
            {company.reference_point && <Field label="Referência" value={company.reference_point} />}
          </Section>

          {company.legal_type === "pj" && partners.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2 text-muted-foreground uppercase tracking-wide">
                Sócios ({partners.length})
              </h3>
              <div className="space-y-3">
                {partners.map((p, i) => (
                  <Section
                    key={i}
                    title={
                      <span className="flex items-center gap-2 normal-case tracking-normal text-foreground">
                        {p.is_primary && <Star className="h-3.5 w-3.5 fill-primary text-primary" />}
                        {p.full_name || `Sócio ${i + 1}`}
                        {p.is_primary && <Badge variant="secondary" className="text-[10px]">Administrador</Badge>}
                      </span>
                    }
                    onCopy={() => copyBlock(`Sócio ${i + 1}`, [
                      ["Nome completo", p.full_name],
                      ["CPF", p.cpf],
                      ["Data de nascimento", p.birth_date],
                      ["Nome da mãe", p.mother_name],
                      ["E-mail", p.email],
                      ["Telefone", formatPhone(p.phone)],
                      ["Ocupação", p.occupation],
                      ["Participação (%)", p.participation_pct],
                      ["Administrador principal", p.is_primary ? "Sim" : "Não"],
                      ["Endereço residencial", formatAddress(p)],
                    ])}
                  >
                    <Field label="CPF" value={p.cpf} />
                    <Field label="Nascimento" value={p.birth_date} />
                    <Field label="Nome da mãe" value={p.mother_name} />
                    <Field label="E-mail" value={p.email} />
                    <Field label="Telefone" value={formatPhone(p.phone)} />
                    <Field label="Ocupação" value={p.occupation} />
                    {typeof p.participation_pct === "number" && p.participation_pct > 0 && (
                      <Field label="Participação" value={`${p.participation_pct}%`} />
                    )}
                    <Field label="Endereço residencial" value={formatAddress(p)} />
                  </Section>
                ))}
              </div>
            </div>
          )}

          <Section
            title="Conta bancária"
            onCopy={() => copyBlock("Bloco banco", [
              ["Banco", bank.bank_code],
              ["Agência", `${bank.agency ?? ""}${bank.agency_dv ? "-" + bank.agency_dv : ""}`],
              ["Conta", `${bank.account ?? ""}-${bank.account_dv ?? ""}`],
              ["Tipo de conta", ACCOUNT_TYPE_LABEL[bank.type] ?? bank.type],
              ["Titular", bank.holder_name],
              ["Documento do titular", bank.holder_document],
              ["Tipo titular", bank.holder_type === "pj" ? "PJ" : "PF"],
            ])}
          >
            <Field label="Banco" value={bank.bank_code} />
            <Field label="Agência" value={`${bank.agency ?? ""}${bank.agency_dv ? "-" + bank.agency_dv : ""}`} />
            <Field label="Conta" value={`${bank.account ?? ""}-${bank.account_dv ?? ""}`} />
            <Field label="Tipo" value={ACCOUNT_TYPE_LABEL[bank.type] ?? bank.type} />
            <Field label="Titular" value={bank.holder_name} />
            <Field label="Documento titular" value={`${bank.holder_document ?? ""} (${bank.holder_type === "pj" ? "PJ" : "PF"})`} />
          </Section>

          {settlement && (
            <Section
              title="Recebimentos & antecipação"
              onCopy={() => copyBlock("Bloco recebimentos", [
                ["Antecipação automática", settlement.anticipation_enabled ? "Sim" : "Não"],
                ...(settlement.anticipation_enabled ? [
                  ["Volume a antecipar (%)", settlement.anticipation_volume_percentage] as [string, any],
                  ["Receber em D+ (dias)", settlement.anticipation_delay] as [string, any],
                ] : []),
                ["Transferência automática", settlement.transfer_enabled ? "Sim" : "Não"],
                ["Frequência", TRANSFER_INTERVAL_LABEL[settlement.transfer_interval] ?? settlement.transfer_interval],
                ...(settlement.transfer_interval !== "daily" ? [
                  ["Dia da transferência", settlement.transfer_day] as [string, any],
                ] : []),
              ])}
            >
              <Field label="Antecipação" value={settlement.anticipation_enabled ? "Ativa" : "Desativada"} />
              {settlement.anticipation_enabled && (
                <>
                  <Field label="Volume a antecipar" value={`${settlement.anticipation_volume_percentage}%`} />
                  <Field label="Receber em" value={`D+${settlement.anticipation_delay}`} />
                </>
              )}
              <Field label="Transferência" value={settlement.transfer_enabled ? "Ativa" : "Desativada"} />
              <Field label="Frequência" value={TRANSFER_INTERVAL_LABEL[settlement.transfer_interval] ?? settlement.transfer_interval} />
              {settlement.transfer_interval !== "daily" && (
                <Field label="Dia" value={String(settlement.transfer_day)} />
              )}
            </Section>
          )}

          <Section title="Documentos">
            <div className="grid gap-2">
              {Object.entries(docs).filter(([, v]) => !!v).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                  <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {k}</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => viewDocument(String(v))}>
                    <ExternalLink className="h-3 w-3 mr-1" /> Abrir
                  </Button>
                </div>
              ))}
              {Object.keys(docs).length === 0 && (
                <p className="text-xs text-muted-foreground">Nenhum documento enviado.</p>
              )}
            </div>
          </Section>

          <Button type="button" variant="outline" size="sm" onClick={copyJSON}>
            <Copy className="h-4 w-4 mr-2" /> Copiar JSON resumo
          </Button>

          <div className="border-t pt-4 space-y-4">
            <div>
              <Label className="text-xs">Mensagem para o restaurante (opcional)</Label>
              <Textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Aparece no painel do restaurante." />
            </div>

            {request.status === "pending" && (
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setStatus("in_creation")}>
                Marcar como em criação
              </Button>
            )}

            {request.status !== "linked" && (
              <div className="rounded-md border p-3 space-y-2">
                <Label className="text-sm font-medium">Vincular Recipient ID</Label>
                <p className="text-xs text-muted-foreground">
                  Cole o <strong>ID do recebedor</strong> (<code>re_…</code> ou <code>rp_…</code>) do painel da Pagar.me — não use o
                  <code> ba_…</code> (conta bancária). Validamos com a API e o restaurante poderá ativar PIX/cartão imediatamente.
                </p>
                {request.status === "rejected" && (
                  <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-foreground">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>
                      Esta solicitação está marcada como <strong>rejeitada</strong>. Ao vincular um Recipient ID, ela será reaberta como
                      <strong> vinculada</strong> e o motivo de rejeição será removido. O restaurante voltará a ver o status de conta ativa.
                    </span>
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    placeholder="re_... ou rp_..."
                  />
                  <Button type="button" disabled={busy || !recipientId} onClick={linkRecipient}>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    {request.status === "rejected" ? "Reabrir e vincular" : "Vincular"}
                  </Button>
                </div>
              </div>
            )}

            {(request.status === "pending" || request.status === "in_creation") && (
              <div className="rounded-md border border-destructive/30 p-3 space-y-2">
                <Label className="text-sm font-medium text-destructive">Rejeitar solicitação</Label>
                <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Motivo (será exibido ao restaurante)" />
                <Button type="button" variant="destructive" disabled={busy} onClick={reject}>
                  <XCircle className="h-4 w-4 mr-2" /> Rejeitar
                </Button>
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children, onCopy }: { title: React.ReactNode; children: React.ReactNode; onCopy?: () => void }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 gap-2">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">{title}</h3>
        {onCopy && (
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={onCopy}>
            <Copy className="h-3 w-3 mr-1" /> Copiar bloco
          </Button>
        )}
      </div>
      <div className="space-y-1.5 rounded-md border p-3 text-sm">{children}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="col-span-2 break-words">{value || "—"}</span>
    </div>
  );
}