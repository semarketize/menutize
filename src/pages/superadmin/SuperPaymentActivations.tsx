import { useMemo, useRef, useState } from "react";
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
import { Loader2, Copy, ExternalLink, CheckCircle2, XCircle, FileText, Eye, Star, AlertTriangle, Link2, History, RefreshCw } from "lucide-react";
import { formatBRL } from "@/lib/format";
import { ManualLinkRecipientDialog } from "@/components/superadmin/ManualLinkRecipientDialog";

type Status = "pending" | "in_creation" | "linked" | "rejected";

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

interface LinkHistoryEntry {
  at: string;
  by_id: string | null;
  by_name: string | null;
  recipient_id: string;
  action: "linked" | "relinked" | "reopened_and_linked";
  previous_status: Status;
  source?: "detail_sheet" | "manual_super_admin";
}

const statusLabels: Record<Status, string> = {
  pending: "Pendente",
  in_creation: "Em criação",
  linked: "Vinculado",
  rejected: "Rejeitado",
};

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
  const [tab, setTab] = useState<Status>("pending");
  const [selected, setSelected] = useState<ActivationRequest | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  const { data: requests, isLoading } = useQuery({
    queryKey: ["payment-activation-requests", tab],
    enabled: !loading && isSuperAdmin,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("payment_activation_requests")
        .select("*")
        .eq("status", tab)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ActivationRequest[];
    },
  });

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
        <Button type="button" onClick={() => setManualOpen(true)}>
          <Link2 className="h-4 w-4 mr-2" /> Vincular recebedor manualmente
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Status)}>
        <TabsList>
          <TabsTrigger value="pending">Pendentes</TabsTrigger>
          <TabsTrigger value="in_creation">Em criação</TabsTrigger>
          <TabsTrigger value="linked">Vinculados</TabsTrigger>
          <TabsTrigger value="rejected">Rejeitados</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando solicitações...</div>
          ) : !requests || requests.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Nenhuma solicitação {statusLabels[tab].toLowerCase()}.</CardContent></Card>
          ) : (
            <div className="grid gap-3">
              {requests.map((req) => {
                const r = restaurants?.[req.restaurant_id];
                const company = req.payload?.company ?? {};
                return (
                  <Card key={req.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => setSelected(req)}>
                    <CardContent className="py-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{r?.name || company.legal_name || req.restaurant_id}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {company.legal_type === "pj" ? "PJ" : "PF"} • {company.document || "—"} • Enviado {new Date(req.created_at).toLocaleString("pt-BR")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="secondary">{statusLabels[req.status]}</Badge>
                        {req.payload?.version === 2 && <Badge variant="outline" className="text-[10px]">v2</Badge>}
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
  const recipientInputRef = useRef<HTMLInputElement>(null);

  if (!request) return null;
  const focusRecipientInput = (prefill?: string | null) => {
    if (prefill) setRecipientId(prefill);
    // Aguarda o próximo tick para garantir que o input já foi renderizado.
    setTimeout(() => {
      recipientInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      recipientInputRef.current?.focus();
      recipientInputRef.current?.select();
    }, 50);
  };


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
    if (!rid.startsWith("rp_")) {
      toast({ title: "Recipient ID inválido", description: "Deve começar com rp_", variant: "destructive" });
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
      const wasAlreadyLinked = !!request.linked_recipient_id;

      // Resolve admin info para histórico legível.
      const { data: auth } = await supabase.auth.getUser();
      const reviewerId = auth?.user?.id ?? null;
      let reviewerName: string | null = auth?.user?.email ?? null;
      if (reviewerId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("user_id", reviewerId)
          .maybeSingle();
        if (profile?.full_name) reviewerName = profile.full_name;
      }

      const historyEntry: LinkHistoryEntry = {
        at: new Date().toISOString(),
        by_id: reviewerId,
        by_name: reviewerName,
        recipient_id: rid,
        action: wasRejected ? "reopened_and_linked" : wasAlreadyLinked ? "relinked" : "linked",
        previous_status: request.status,
        source: "detail_sheet",
      };
      const previousHistory: LinkHistoryEntry[] = Array.isArray(request.payload?.link_history)
        ? request.payload.link_history
        : [];
      const nextPayload = {
        ...(request.payload ?? {}),
        link_history: [...previousHistory, historyEntry],
      };

      await (supabase as any)
        .from("payment_activation_requests")
        .update({
          status: "linked",
          linked_recipient_id: rid,
          reviewed_at: new Date().toISOString(),
          reviewed_by: reviewerId,
          notes_admin: adminNote || request.notes_admin,
          payload: nextPayload,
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

          <LinkHistorySection
            currentRecipientId={request.linked_recipient_id}
            entries={Array.isArray(request.payload?.link_history) ? request.payload.link_history : []}
            currentStatus={request.status}
            onReprocess={(prefill) => focusRecipientInput(prefill)}
          />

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
                  Cole o ID <code>rp_…</code> criado no painel da Pagar.me. Validamos com a API e o restaurante poderá ativar PIX/cartão imediatamente.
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
                    ref={recipientInputRef}
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    placeholder="rp_..."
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

const ACTION_LABELS: Record<LinkHistoryEntry["action"], string> = {
  linked: "Vinculado",
  relinked: "Recipient ID atualizado",
  reopened_and_linked: "Reaberto e vinculado",
};

const SOURCE_LABELS: Record<NonNullable<LinkHistoryEntry["source"]>, string> = {
  detail_sheet: "via solicitação",
  manual_super_admin: "vinculação manual",
};

function LinkHistorySection({
  currentRecipientId,
  entries,
  currentStatus,
  onReprocess,
}: {
  currentRecipientId: string | null;
  entries: LinkHistoryEntry[];
  currentStatus: Status;
  onReprocess: (prefill: string | null) => void;
}) {
  if (!currentRecipientId && entries.length === 0) return null;
  // Mais recente primeiro
  const sorted = [...entries].sort((a, b) => (a.at < b.at ? 1 : -1));
  const lastRecipientId = sorted[0]?.recipient_id ?? currentRecipientId ?? null;
  const isRejected = currentStatus === "rejected";
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <History className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Histórico de vinculação
        </h3>
      </div>
      <div className="rounded-md border p-3 space-y-3 text-sm">
        {isRejected && (
          <div className="flex items-start justify-between gap-3 rounded-md border border-warning/40 bg-warning/10 p-2.5">
            <div className="min-w-0 text-xs">
              <p className="font-medium text-foreground">Solicitação rejeitada</p>
              <p className="text-muted-foreground">
                Reprocesse colando um Recipient ID válido — o status volta para <strong>vinculado</strong> e o motivo de rejeição é removido.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => onReprocess(lastRecipientId)}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Reprocessar
            </Button>
          </div>
        )}
        {currentRecipientId && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Recipient ID atual</p>
              <p className="font-mono text-xs break-all">{currentRecipientId}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-xs shrink-0"
              onClick={() => {
                navigator.clipboard.writeText(currentRecipientId);
              }}
            >
              <Copy className="h-3 w-3 mr-1" /> Copiar
            </Button>
          </div>
        )}
        {sorted.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sem registros detalhados (vinculação anterior à auditoria).
          </p>
        ) : (
          <ul className="space-y-2">
            {sorted.map((e, i) => (
              <li key={i} className="flex flex-col gap-0.5 border-l-2 border-primary/40 pl-3 py-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-medium">
                    {ACTION_LABELS[e.action] ?? e.action}
                    {e.source ? ` • ${SOURCE_LABELS[e.source]}` : ""}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(e.at).toLocaleString("pt-BR")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  por <strong>{e.by_name || "—"}</strong>
                  {" • status anterior: "}
                  <em>{statusLabels[e.previous_status] ?? e.previous_status}</em>
                </p>
                <p className="font-mono text-[11px] break-all text-muted-foreground">
                  {e.recipient_id}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}