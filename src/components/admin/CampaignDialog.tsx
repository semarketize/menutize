import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VariableTextarea } from "@/components/ui/variable-textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { CRMCustomer, CustomerSegment } from "@/hooks/useCRM";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { enqueueWhatsAppMessages } from "@/lib/whatsapp-queue";
import { MessageCircle, Send, Loader2, Eye, Ticket, Image as ImageIcon, X as XIcon, Paperclip, Library, CalendarClock, Clock } from "lucide-react";
import { uploadWhatsAppImage } from "@/lib/whatsapp-media-upload";
import { useRef } from "react";
import { TemplateLibrarySheet } from "@/components/admin/whatsapp/TemplateLibrarySheet";
import type { TemplateCategory } from "@/hooks/useWhatsAppTemplates";

const segmentLabels: Record<CustomerSegment, string> = {
  all: "Todos os Clientes",
  new: "Novos Clientes",
  active: "Clientes Ativos",
  inactive: "Clientes Inativos",
  vip: "Clientes VIP",
  frequent: "Clientes Frequentes",
};

const campaignTypes = [
  { value: "reactivation", label: "Reativação" },
  { value: "loyalty_reward", label: "Recompensa de Fidelidade" },
  { value: "welcome_back", label: "Boas-vindas de Volta" },
  { value: "custom", label: "Personalizada" },
];

const templateSuggestions: Record<string, string> = {
  reactivation: "Olá {nome}! 😊 Sentimos sua falta! Faz {dias_ausente} dias que você não pede. Que tal {ultimo_produto} novamente? Estamos esperando por você!",
  loyalty_reward: "Olá {nome}! 🎉 Com {total_pedidos} pedidos, você ganhou uma recompensa especial! Venha resgatar!",
  welcome_back: "Olá {nome}! 👋 Que bom te ver de volta! Você costuma pedir {dia_preferido}. Confira nosso cardápio atualizado!",
  custom: "Olá {nome}! ",
};

const messageVariables = [
  { var: "{nome}", desc: "Nome" },
  { var: "{ultimo_produto}", desc: "Último produto" },
  { var: "{dias_ausente}", desc: "Dias ausente" },
  { var: "{ticket_medio}", desc: "Ticket médio" },
  { var: "{total_pedidos}", desc: "Nº pedidos" },
  { var: "{dia_preferido}", desc: "Dia preferido" },
];

// Variáveis adicionais que só fazem sentido quando há um cupom anexado.
const couponVariables = [
  { var: "{cupom_codigo}", desc: "Código do cupom" },
  { var: "{cupom_desconto}", desc: "Valor do desconto" },
];

interface Props {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  segment: CustomerSegment;
  targetCustomers: CRMCustomer[];
  replaceVariables?: (
    template: string,
    customer: CRMCustomer,
    orderContext?: {
      coupon?: { code: string; discount_type: string; discount_value: number } | null;
      [key: string]: any;
    },
  ) => string;
  logMessage?: (params: { phone: string; name: string | null; text: string; type: string; sourceId?: string }) => Promise<void>;
}

export function CampaignDialog({ open, onClose, restaurantId, segment, targetCustomers, replaceVariables, logMessage }: Props) {
  const [name, setName] = useState("");
  const [type, setType] = useState("custom");
  const [template, setTemplate] = useState(templateSuggestions.custom);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [attachCoupon, setAttachCoupon] = useState(false);
  const [selectedCouponId, setSelectedCouponId] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Cliente usado na prévia. Permite alternar entre destinatários reais para
  // verificar como cada substituição (nome, último produto, etc.) ficará.
  const [previewIndex, setPreviewIndex] = useState(0);
  // Agendamento (opcional). Quando habilitado, a campanha entra na fila com
  // `scheduled_for` futuro e fica salva como `scheduled` em customer_campaigns.
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const qc = useQueryClient();
  const { canSendMessages } = useWhatsAppIntegration();

  const couponsQuery = useQuery({
    queryKey: ["campaign-coupons", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true);
      if (error) throw error;
      return data || [];
    },
  });

  const activeCoupons = couponsQuery.data || [];

  // Limites da fila (definidos pela plataforma) — usados para mostrar
  // ao dono o cronograma estimado antes de disparar.
  const queueSettingsQuery = useQuery({
    queryKey: ["wa-queue-settings-dialog", restaurantId],
    enabled: !!restaurantId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("whatsapp_daily_limit, whatsapp_send_window_start, whatsapp_send_window_end")
        .eq("id", restaurantId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const dailyLimit = queueSettingsQuery.data?.whatsapp_daily_limit ?? 150;
  const windowStart = queueSettingsQuery.data?.whatsapp_send_window_start ?? 9;
  const windowEnd = queueSettingsQuery.data?.whatsapp_send_window_end ?? 20;
  const recipientCount = targetCustomers.length;
  const etaDays = recipientCount > 0 ? Math.ceil(recipientCount / Math.max(1, dailyLimit)) : 0;
  const etaDate = (() => {
    if (etaDays === 0) return null;
    const d = new Date();
    d.setDate(d.getDate() + etaDays);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
  })();

  const handleTypeChange = (v: string) => {
    setType(v);
    setTemplate(templateSuggestions[v] || templateSuggestions.custom);
  };

  // Preview — usa o cliente escolhido pelo dono e já leva em conta o cupom
  // anexado, para que o que se vê seja exatamente o que cada cliente receberá.
  const safePreviewIndex = Math.min(previewIndex, Math.max(0, targetCustomers.length - 1));
  const previewCustomer = targetCustomers[safePreviewIndex];
  const previewCoupon = attachCoupon
    ? activeCoupons.find((c: any) => c.id === selectedCouponId)
    : null;
  // Aplica também o sufixo automático "Use o cupom..." quando houver cupom,
  // para a prévia bater com a mensagem real enviada.
  const templateForPreview = (() => {
    if (!previewCoupon) return template;
    const discountLabel =
      previewCoupon.discount_type === "percentage"
        ? `${previewCoupon.discount_value}%`
        : `R$ ${previewCoupon.discount_value}`;
    return `${template}\n\n🎁 Use o cupom ${previewCoupon.code} e ganhe ${discountLabel} de desconto!`;
  })();
  const previewMessage = previewCustomer && replaceVariables
    ? replaceVariables(templateForPreview, previewCustomer, previewCoupon ? { coupon: previewCoupon as any } : undefined)
    : templateForPreview;

  // Combina data + hora locais em ISO. Retorna null se inválido / passado.
  const buildScheduledISO = (): { iso: string; date: Date } | null => {
    if (!scheduleEnabled) return null;
    if (!scheduleDate || !scheduleTime) return null;
    const dt = new Date(`${scheduleDate}T${scheduleTime}`);
    if (isNaN(dt.getTime())) return null;
    if (dt.getTime() <= Date.now() + 60_000) return null; // mínimo 1 min no futuro
    return { iso: dt.toISOString(), date: dt };
  };

  const handleSave = async (mode: "draft" | "send" | "schedule") => {
    const andSend = mode === "send" || mode === "schedule";
    if (andSend && !canSendMessages) {
      toast({ title: "Conecte a Z-API para enviar campanhas", variant: "destructive" });
      return;
    }
    if (!name.trim()) {
      toast({ title: "Nome da campanha é obrigatório", variant: "destructive" });
      return;
    }
    let scheduled: { iso: string; date: Date } | null = null;
    if (mode === "schedule") {
      scheduled = buildScheduledISO();
      if (!scheduled) {
        toast({
          title: "Data e horário inválidos",
          description: "Escolha uma data e horário pelo menos 1 minuto no futuro.",
          variant: "destructive",
        });
        return;
      }
    }
    setSaving(true);
    try {
      const selectedCoupon = attachCoupon ? activeCoupons.find((c: any) => c.id === selectedCouponId) : null;
      let finalTemplate = template;
      if (selectedCoupon) {
        const discountLabel = selectedCoupon.discount_type === "percentage" ? `${selectedCoupon.discount_value}%` : `R$ ${selectedCoupon.discount_value}`;
        finalTemplate += `\n\n🎁 Use o cupom ${selectedCoupon.code} e ganhe ${discountLabel} de desconto!`;
      }

      // Status:
      //  - "draft"     → só salva
      //  - "send"      → enfileira agora (status "sent" mantém compatibilidade com histórico atual)
      //  - "schedule"  → enfileira com scheduled_for futuro (status "scheduled")
      const campaignStatus =
        mode === "draft" ? "draft" : mode === "schedule" ? "scheduled" : "sent";

      const { data, error } = await supabase.from("customer_campaigns").insert({
        restaurant_id: restaurantId,
        name: name.trim(),
        type,
        message_template: finalTemplate,
        target_segment: { segment, count: targetCustomers.length },
        status: campaignStatus,
        sent_count: andSend ? targetCustomers.length : 0,
        coupon_id: selectedCoupon?.id || null,
        scheduled_for: scheduled?.iso ?? null,
      }).select().single();

      if (error) throw error;

      if (andSend && data) {
        setSending(true);
        const logs = targetCustomers.map(c => ({
          campaign_id: data.id,
          customer_phone: c.phone,
          customer_name: c.name,
          coupon_code: selectedCoupon?.code || null,
        }));
        await supabase.from("customer_campaign_logs").insert(logs);

        // Enfileira tudo. O worker (cron 1 min) cuida de:
        // - respeitar janela horária / limite diário / pausa
        // - intervalo + jitter entre envios (anti-ban)
        // - pular opt-outs e clientes sem nenhum pedido prévio
        // Quando agendada, todas as linhas vão com `scheduled_for` futuro
        // e o worker só vai começar a despachar a partir desse instante.
        const rows = targetCustomers.map((c) => {
          const msg = replaceVariables
            ? replaceVariables(finalTemplate, c, selectedCoupon ? { coupon: selectedCoupon as any } : undefined)
            : finalTemplate.replace(/\{nome\}/g, c.name);
          return {
            restaurant_id: restaurantId,
            to_phone: c.phone,
            customer_name: c.name,
            message: imageUrl ? null : msg,
            image_url: imageUrl,
            caption: imageUrl ? msg : null,
            message_type: "campaign" as const,
            source_id: data.id,
            scheduled_for: scheduled?.iso,
          };
        });
        try {
          const result = await enqueueWhatsAppMessages(rows);
          const skipped = result.skipped_optout + result.skipped_no_relationship;
          const whenLabel = scheduled
            ? ` Início agendado para ${scheduled.date.toLocaleString("pt-BR", { day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}.`
            : "";
          toast({
            title: `${result.enqueued} mensagem(ns) na fila`,
            description:
              (skipped > 0
                ? `Puladas ${skipped}: ${result.skipped_optout} opt-out e ${result.skipped_no_relationship} sem pedido prévio. `
                : "") +
              "Envio gradual respeitando janela e limite diário." +
              whenLabel,
          });
        } catch (queueErr: any) {
          // Falha ao enfileirar: marca a campanha como "failed" para feedback.
          await supabase
            .from("customer_campaigns")
            .update({ status: "failed" })
            .eq("id", data.id);
          throw queueErr;
        }
      } else {
        toast({ title: "Campanha salva como rascunho" });
      }

      qc.invalidateQueries({ queryKey: ["crm-campaigns"] });
      onClose();
    } catch (e: any) {
      toast({ title: "Erro ao salvar campanha", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" /> Nova Campanha
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Segmento:</span>
            <Badge variant="secondary">{segmentLabels[segment]}</Badge>
            <Badge variant="outline">{targetCustomers.length} clientes</Badge>
          </div>

          {/* Cronograma estimado — só mostra quando há destinatários */}
          {recipientCount > 0 && (
            <div className="rounded-lg border bg-primary/5 border-primary/20 p-3 flex items-start gap-2.5">
              <CalendarClock className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-medium text-foreground">
                  Cronograma estimado:
                  {etaDays <= 1 ? (
                    <> entrega <strong>hoje mesmo</strong> dentro da janela.</>
                  ) : (
                    <> ~<strong>{etaDays} dias</strong> (até {etaDate}).</>
                  )}
                </p>
                <p className="text-muted-foreground">
                  {recipientCount.toLocaleString("pt-BR")} mensagem{recipientCount === 1 ? "" : "s"} • limite de {dailyLimit}/dia entre{" "}
                  {String(windowStart).padStart(2, "0")}h e {String(windowEnd).padStart(2, "0")}h.
                  {" "}O envio é gradual para proteger seu número — você pode pausar a qualquer momento.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label>Nome da Campanha</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Reativação Janeiro" />
          </div>

          <div className="space-y-2">
            <Label>Tipo</Label>
            <Select value={type} onValueChange={handleTypeChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {campaignTypes.map(t => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Variáveis de personalização</Label>
            <div className="flex flex-wrap gap-1">
              {messageVariables.map(v => (
                <Badge key={v.var} variant="outline" className="text-[10px] cursor-pointer hover:bg-primary/10" onClick={() => setTemplate(prev => prev + v.var)}>
                  {v.var}
                </Badge>
              ))}
              {attachCoupon && selectedCouponId &&
                couponVariables.map(v => (
                  <Badge
                    key={v.var}
                    variant="outline"
                    className="text-[10px] cursor-pointer hover:bg-primary/10 border-primary/40 text-primary"
                    onClick={() => setTemplate(prev => prev + v.var)}
                    title={v.desc}
                  >
                    {v.var}
                  </Badge>
                ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Clique para inserir. Cada cliente recebe a mensagem com seus próprios dados.
              {attachCoupon && selectedCouponId && (
                <> O cupom anexado preenche automaticamente <code className="text-primary">{"{cupom_codigo}"}</code> e <code className="text-primary">{"{cupom_desconto}"}</code>.</>
              )}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Mensagem</Label>
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setLibraryOpen(true)}>
                <Library className="h-3.5 w-3.5 mr-1" /> Escolher template
              </Button>
            </div>
            <VariableTextarea value={template} onChange={setTemplate} rows={4} />
          </div>

          {/* Preview */}
          {previewCustomer && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label className="text-xs flex items-center gap-1">
                  <Eye className="h-3 w-3" /> Prévia para
                </Label>
                {targetCustomers.length > 1 && (
                  <Select
                    value={String(safePreviewIndex)}
                    onValueChange={(v) => setPreviewIndex(Number(v))}
                  >
                    <SelectTrigger className="h-7 text-xs w-auto min-w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {targetCustomers.slice(0, 50).map((c, i) => (
                        <SelectItem key={c.phone} value={String(i)} className="text-xs">
                          {c.name} • {c.phone}
                        </SelectItem>
                      ))}
                      {targetCustomers.length > 50 && (
                        <div className="px-2 py-1 text-[10px] text-muted-foreground">
                          Mostrando 50 de {targetCustomers.length}
                        </div>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{previewMessage}</div>
              <p className="text-[11px] text-muted-foreground">
                Esta é exatamente a mensagem que <strong>{previewCustomer.name}</strong> vai receber.
              </p>
            </div>
          )}

          <Separator />

          {/* Coupon attachment */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-primary" />
              <Label>Anexar Imagem (opcional)</Label>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (e.target) e.target.value = "";
                if (!file) return;
                setUploadingImage(true);
                try {
                  const uploaded = await uploadWhatsAppImage(restaurantId, file);
                  setImageUrl(uploaded.url);
                } catch (err: any) {
                  toast({ title: "Erro no upload", description: err?.message || "Tente novamente.", variant: "destructive" });
                } finally {
                  setUploadingImage(false);
                }
              }}
            />
            {imageUrl ? (
              <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2">
                <img src={imageUrl} alt="Anexo" className="h-16 w-16 rounded object-cover" />
                <div className="flex-1 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">Imagem anexada</p>
                  <p>Será enviada para todos os clientes da campanha junto com o texto como legenda.</p>
                </div>
                <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setImageUrl(null)} aria-label="Remover imagem">
                  <XIcon className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingImage}>
                {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Paperclip className="h-4 w-4 mr-1" />}
                Anexar imagem (JPG/PNG/WEBP, até 5MB)
              </Button>
            )}
          </div>

          <Separator />

          {/* Coupon attachment */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-primary" />
              <Label>Anexar Cupom</Label>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant={!attachCoupon ? "default" : "outline"} onClick={() => setAttachCoupon(false)}>
                Sem cupom
              </Button>
              <Button size="sm" variant={attachCoupon ? "default" : "outline"} onClick={() => setAttachCoupon(true)} disabled={activeCoupons.length === 0}>
                Selecionar cupom ({activeCoupons.length})
              </Button>
            </div>
            {attachCoupon && (
              <Select value={selectedCouponId} onValueChange={setSelectedCouponId}>
                <SelectTrigger><SelectValue placeholder="Selecione um cupom..." /></SelectTrigger>
                <SelectContent>
                  {activeCoupons.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.discount_type === "percentage" ? `${c.discount_value}%` : `R$ ${c.discount_value}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <Separator />

          {/* Agendamento */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <Label htmlFor="schedule-toggle" className="cursor-pointer">
                  Agendar envio
                </Label>
              </div>
              <Switch
                id="schedule-toggle"
                checked={scheduleEnabled}
                onCheckedChange={(v) => {
                  setScheduleEnabled(v);
                  if (v && !scheduleDate) {
                    // Pré-preenche com amanhã 09:00 como padrão sensato.
                    const d = new Date();
                    d.setDate(d.getDate() + 1);
                    setScheduleDate(d.toISOString().slice(0, 10));
                    setScheduleTime("09:00");
                  }
                }}
              />
            </div>
            {scheduleEnabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Data</Label>
                    <Input
                      type="date"
                      value={scheduleDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setScheduleDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Horário</Label>
                    <Input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  As mensagens entram na fila imediatamente, mas o envio só inicia a partir do horário escolhido — sempre respeitando a janela horária e o limite diário do anti-banimento.
                </p>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="secondary" onClick={() => handleSave("draft")} disabled={saving}>
            Salvar Rascunho
          </Button>
          {scheduleEnabled ? (
            <Button onClick={() => handleSave("schedule")} disabled={saving || sending || !canSendMessages}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Clock className="h-4 w-4 mr-1" />}
              Agendar envio
            </Button>
          ) : (
            <Button onClick={() => handleSave("send")} disabled={saving || sending || !canSendMessages}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <MessageCircle className="h-4 w-4 mr-1" />}
              Enviar via WhatsApp
            </Button>
          )}
        </DialogFooter>
      </DialogContent>

      <TemplateLibrarySheet
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        restaurantId={restaurantId}
        defaultCategory={(type === "reactivation" ? "reactivation" : type === "loyalty_reward" ? "loyalty" : type === "welcome_back" ? "welcome" : "coupon") as TemplateCategory}
        renderPreview={(body) => previewCustomer && replaceVariables ? replaceVariables(body, previewCustomer) : body}
        hint="Selecione um template pronto para preencher a mensagem da campanha."
        onSelect={(body) => {
          if (template.trim() && template !== templateSuggestions[type] && !confirm("Substituir o texto atual pela mensagem do template?")) return;
          setTemplate(body);
        }}
      />
    </Dialog>
  );
}
