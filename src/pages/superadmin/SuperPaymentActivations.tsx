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
import { Loader2, Copy, ExternalLink, CheckCircle2, XCircle, FileText, Eye, Star } from "lucide-react";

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
  return `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function SuperPaymentActivations() {
  const { isSuperAdmin, loading } = useAuth();
  const [tab, setTab] = useState<Status>("pending");
  const [selected, setSelected] = useState<ActivationRequest | null>(null);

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ativações de pagamento</h1>
        <p className="text-sm text-muted-foreground">Solicitações enviadas pelos restaurantes para você revisar e cadastrar manualmente na Pagar.me.</p>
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

  const company = request.payload?.company ?? {};
  const partner = request.payload?.partner ?? {};
  const bank = request.payload?.bank ?? {};
  const docs = request.documents ?? {};

  const copyJSON = () => {
    navigator.clipboard.writeText(JSON.stringify(request.payload, null, 2));
    toast({ title: "Copiado!", description: "Cole no painel da Pagar.me." });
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
    if (!recipientId.startsWith("rp_")) {
      toast({ title: "Recipient ID inválido", description: "Deve começar com rp_", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("pagarme-link-recipient", {
        body: { restaurant_id: request.restaurant_id, recipient_id: recipientId },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);

      await (supabase as any)
        .from("payment_activation_requests")
        .update({
          status: "linked",
          linked_recipient_id: recipientId,
          reviewed_at: new Date().toISOString(),
          notes_admin: adminNote || request.notes_admin,
        })
        .eq("id", request.id);

      toast({ title: "Conta vinculada!", description: "O restaurante já pode ativar PIX/cartão." });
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
          <SheetTitle>{restaurantName || company.legal_name}</SheetTitle>
          <SheetDescription>Solicitação de ativação enviada em {new Date(request.created_at).toLocaleString("pt-BR")}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <Section title="Empresa">
            <Field label="Tipo" value={company.legal_type === "pj" ? "Pessoa Jurídica" : "Pessoa Física"} />
            <Field label={company.legal_type === "pj" ? "CNPJ" : "CPF"} value={company.document} />
            <Field label={company.legal_type === "pj" ? "Razão social" : "Nome"} value={company.legal_name} />
            {company.legal_type === "pj" && (
              <>
                <Field label="Nome fantasia" value={company.trading_name} />
                <Field label="Tipo societário" value={company.company_type} />
                <Field label="Data de fundação" value={company.founding_date} />
                <Field label="Faturamento anual" value={company.annual_revenue ? `R$ ${Number(company.annual_revenue).toLocaleString("pt-BR")}` : "—"} />
              </>
            )}
            <Field label="Faturamento mensal" value={company.monthly_revenue ? `R$ ${Number(company.monthly_revenue).toLocaleString("pt-BR")}` : "—"} />
            <Field label="E-mail" value={company.email} />
            <Field label="Telefone" value={company.phone} />
            <Field label="Endereço" value={`${company.street ?? ""}, ${company.number ?? ""}${company.complement ? " — " + company.complement : ""} • ${company.neighborhood ?? ""} • ${company.city ?? ""}/${company.state ?? ""} • CEP ${company.cep ?? ""}`} />
            {company.reference_point && <Field label="Referência" value={company.reference_point} />}
          </Section>

          <Section title="Sócio responsável">
            <Field label="Nome completo" value={partner.partner_full_name} />
            <Field label="CPF" value={partner.partner_cpf} />
            <Field label="Data de nascimento" value={partner.partner_birth_date} />
            <Field label="Nome da mãe" value={partner.partner_mother_name} />
            <Field label="E-mail" value={partner.partner_email} />
            <Field label="Telefone" value={partner.partner_phone} />
            <Field label="Ocupação" value={partner.partner_occupation} />
            <Field label="Endereço residencial" value={`${partner.partner_street ?? ""}, ${partner.partner_number ?? ""}${partner.partner_complement ? " — " + partner.partner_complement : ""} • ${partner.partner_neighborhood ?? ""} • ${partner.partner_city ?? ""}/${partner.partner_state ?? ""} • CEP ${partner.partner_cep ?? ""}`} />
          </Section>

          <Section title="Conta bancária">
            <Field label="Banco" value={bank.bank_code} />
            <Field label="Agência" value={`${bank.agency ?? ""}${bank.agency_dv ? "-" + bank.agency_dv : ""}`} />
            <Field label="Conta" value={`${bank.account ?? ""}-${bank.account_dv ?? ""}`} />
            <Field label="Tipo" value={bank.type === "checking" ? "Corrente" : "Poupança"} />
            <Field label="Titular" value={`${bank.holder_name ?? ""} (${bank.holder_document ?? ""})`} />
          </Section>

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

            {(request.status === "pending" || request.status === "in_creation") && (
              <div className="rounded-md border p-3 space-y-2">
                <Label className="text-sm font-medium">Vincular Recipient ID</Label>
                <p className="text-xs text-muted-foreground">Após criar manualmente na Pagar.me, cole aqui o ID que começa com <code>rp_</code>.</p>
                <div className="flex gap-2">
                  <Input value={recipientId} onChange={(e) => setRecipientId(e.target.value)} placeholder="rp_..." />
                  <Button type="button" disabled={busy || !recipientId} onClick={linkRecipient}>
                    <CheckCircle2 className="h-4 w-4 mr-2" /> Vincular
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 text-muted-foreground uppercase tracking-wide">{title}</h3>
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