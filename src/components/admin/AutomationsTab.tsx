import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/admin/EmptyState";
import { AutomationDialog } from "@/components/admin/AutomationDialog";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CRMCustomer } from "@/hooks/useCRM";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { enqueueWhatsAppMessages } from "@/lib/whatsapp-queue";
import { Zap, Plus, Play, Pencil, Trash2, MessageCircle, Loader2, Sparkles, Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const triggerLabels: Record<string, string> = {
  post_first_order: "Pós-primeiro pedido",
  inactive_days: "Cliente inativo",
  frequency_drop: "Queda de frequência",
  anniversary: "Aniversário de cliente",
  vip_inactive: "VIP sem compra recente",
  post_order: "Após pedidos",
  status_update: "Atualização de status",
  abandoned_cart: "Carrinho abandonado",
  pickup_reminder: "Lembrete de retirada",
  review_request: "Pedir avaliação",
  birthday: "Aniversário do cliente",
  pix_pending_reminder: "PIX pendente",
  payment_link_recovery: "Link de pagamento",
  payment_failed_recovery: "Pagamento recusado",
};

const triggerColors: Record<string, string> = {
  post_first_order: "bg-blue-500/10 text-blue-700 border-blue-200",
  inactive_days: "bg-red-500/10 text-red-700 border-red-200",
  frequency_drop: "bg-amber-500/10 text-amber-700 border-amber-200",
  anniversary: "bg-purple-500/10 text-purple-700 border-purple-200",
  vip_inactive: "bg-orange-500/10 text-orange-700 border-orange-200",
  post_order: "bg-emerald-500/10 text-emerald-700 border-emerald-200",
  status_update: "bg-cyan-500/10 text-cyan-700 border-cyan-200",
  abandoned_cart: "bg-slate-500/10 text-slate-700 border-slate-200",
  pickup_reminder: "bg-indigo-500/10 text-indigo-700 border-indigo-200",
  review_request: "bg-yellow-500/10 text-yellow-700 border-yellow-200",
  birthday: "bg-pink-500/10 text-pink-700 border-pink-200",
  pix_pending_reminder: "bg-amber-500/10 text-amber-700 border-amber-200",
  payment_link_recovery: "bg-blue-500/10 text-blue-700 border-blue-200",
  payment_failed_recovery: "bg-rose-500/10 text-rose-700 border-rose-200",
};

interface Props {
  automations: any[];
  restaurantId: string;
  activeCoupons: any[];
  evaluateAutomation: (automation: any) => CRMCustomer[];
  replaceVariables: (template: string, customer: CRMCustomer) => string;
  logMessage?: (params: { phone: string; name: string | null; text: string; type: string; sourceId?: string }) => Promise<void>;
}

export function AutomationsTab({ automations, restaurantId, activeCoupons, evaluateAutomation, replaceVariables, logMessage }: Props) {
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [executing, setExecuting] = useState<string | null>(null);
  const qc = useQueryClient();
  const { canUseAutomation } = useWhatsAppIntegration();
  const [searchParams, setSearchParams] = useSearchParams();

  // Suporte a deep-link "?edit=<automationId>" vindo da Biblioteca de templates (aba "Em uso").
  // Quando presente, abre o diálogo de edição da automação correspondente.
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId || !automations?.length) return;
    const target = automations.find((a) => a.id === editId);
    if (target) {
      setEditing(target);
      setShowDialog(true);
      const next = new URLSearchParams(searchParams);
      next.delete("edit");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, automations, setSearchParams]);

  const handleToggle = async (id: string, active: boolean) => {
    const target = automations.find((a: any) => a.id === id);
    const isDefault = target?.trigger_config && typeof target.trigger_config === "object" && (target.trigger_config as any).is_default;
    if (isDefault && !active) {
      toast.warning("Esta automação é recomendada pela plataforma e não pode ser desativada. Você pode editar a mensagem se quiser personalizar.");
      return;
    }
    const { error } = await supabase.from("campaign_automations").update({ is_active: active }).eq("id", id);
    if (error) {
      toast.error("Erro ao atualizar automação");
      return;
    }
    qc.invalidateQueries({ queryKey: ["crm-automations"] });
    toast.success(active ? "Automação ativada" : "Automação desativada");
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta automação?")) return;
    const { error } = await supabase.from("campaign_automations").delete().eq("id", id);
    if (error) {
      toast.error("Erro ao excluir");
      return;
    }
    qc.invalidateQueries({ queryKey: ["crm-automations"] });
    toast.success("Automação excluída");
  };

  const handleExecute = async (automation: any) => {
    if (!canUseAutomation) {
      toast.error("Conecte a Z-API antes de executar automações.");
      return;
    }
    const eligible = evaluateAutomation(automation);
    if (eligible.length === 0) {
      toast.info("Nenhum cliente elegível para esta automação no momento.");
      return;
    }

    setExecuting(automation.id);
    try {
      // Log the execution
      const logs = eligible.map(c => ({
        campaign_id: automation.id,
        customer_phone: c.phone,
        customer_name: c.name,
        coupon_code: null,
      }));

      // We reuse campaign_logs — campaign_id here refers to the automation id
      // Since the schema uses uuid and it's the same format, this works
      // But we need a campaign entry first
      const { data: campaign, error: campErr } = await supabase.from("customer_campaigns").insert({
        restaurant_id: restaurantId,
        name: `Auto: ${automation.name}`,
        type: "automation",
        message_template: automation.message_template,
        target_segment: { automation_id: automation.id, trigger_type: automation.trigger_type },
        status: "sent",
        sent_count: eligible.length,
        coupon_id: automation.coupon_id,
      }).select().single();

      if (campErr) throw campErr;

      if (campaign) {
        const logEntries = eligible.map(c => ({
          campaign_id: campaign.id,
          customer_phone: c.phone,
          customer_name: c.name,
          coupon_code: null,
        }));
        await supabase.from("customer_campaign_logs").insert(logEntries);
      }

      // Update last_run_at
      await supabase.from("campaign_automations").update({ last_run_at: new Date().toISOString() }).eq("id", automation.id);

      const batch = eligible;
      const coupon = automation.coupon_id
        ? activeCoupons.find((c: any) => c.id === automation.coupon_id)
        : null;

      const rows = batch.map((c) => {
        let msg = replaceVariables(automation.message_template || "", c);
        if (coupon) {
          const discountLabel = coupon.discount_type === "percentage" ? `${coupon.discount_value}%` : `R$ ${coupon.discount_value}`;
          msg += `\n\n🎁 Use o cupom ${coupon.code} e ganhe ${discountLabel} de desconto!`;
        }
        const imgUrl = (automation as any).image_url ?? null;
        return {
          restaurant_id: restaurantId,
          to_phone: c.phone,
          customer_name: c.name,
          message: imgUrl ? null : msg,
          image_url: imgUrl,
          caption: imgUrl ? msg : null,
          message_type: "automation" as const,
          source_id: automation.id,
        };
      });
      const result = await enqueueWhatsAppMessages(rows);

      qc.invalidateQueries({ queryKey: ["crm-automations"] });
      qc.invalidateQueries({ queryKey: ["crm-campaigns"] });
      qc.invalidateQueries({ queryKey: ["crm-campaign-logs"] });

      const skipped = result.skipped_optout + result.skipped_no_relationship;
      toast.success(
        `${result.enqueued} cliente(s) na fila` +
          (skipped > 0
            ? ` (puladas ${result.skipped_optout} opt-out e ${result.skipped_no_relationship} sem pedido prévio)`
            : ""),
      );
    } catch (e: any) {
      toast.error(e.message || "Erro ao executar automação");
    } finally {
      setExecuting(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-muted-foreground">
          Regras de automação que identificam clientes elegíveis e disparam mensagens via WhatsApp.
        </p>
        <Button onClick={() => { setEditing(null); setShowDialog(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Nova Automação
        </Button>
      </div>

      {/* Aviso sobre as automações padrão da plataforma */}
      <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-foreground flex gap-2 items-start">
        <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-medium">Automações recomendadas já configuradas</p>
          <p className="text-muted-foreground">
            Criamos algumas automações essenciais (confirmação, status, lembrete de retirada, avaliação e aniversário)
            já ativadas com mensagens prontas. Você pode <strong>editar a mensagem</strong> para deixar com a sua cara,
            mas elas <strong>não podem ser desativadas</strong> — são fundamentais para a experiência do cliente.
          </p>
        </div>
      </div>

      {!canUseAutomation && (
        <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
          As automações ficam bloqueadas até a integração Z-API estar conectada.
        </div>
      )}

      {automations.length === 0 ? (
        <EmptyState
          icon={<Zap className="h-10 w-10" />}
          title="Nenhuma automação criada"
          description="Crie regras de automação para enviar mensagens automáticas quando clientes atendem a determinados critérios."
          actionLabel="Criar Automação"
          onAction={() => { setEditing(null); setShowDialog(true); }}
        />
      ) : (
        <div className="space-y-3">
          {automations.map((a: any) => {
            const eligible = evaluateAutomation(a);
            const colorClass = triggerColors[a.trigger_type] || "bg-muted text-foreground";
            const isExec = executing === a.id;
            const isDefault = a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default;

            return (
              <Card key={a.id} className={`border-border/40 ${isDefault ? "bg-primary/[0.02]" : ""}`}>
                <CardContent className="py-4 px-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Zap className="h-4 w-4 text-primary shrink-0" />
                        <p className="font-semibold text-sm truncate">{a.name}</p>
                        <Badge variant="outline" className={`text-[10px] shrink-0 ${colorClass}`}>
                          {triggerLabels[a.trigger_type] || a.trigger_type}
                        </Badge>
                        {isDefault && (
                          <Badge variant="secondary" className="text-[10px] bg-primary/10 text-primary border-primary/20 gap-1">
                            <Sparkles className="h-2.5 w-2.5" /> Padrão da plataforma
                          </Badge>
                        )}
                        {!a.is_active && (
                          <Badge variant="secondary" className="text-[10px]">Inativa</Badge>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-1 mb-2">
                        {a.message_template || "Sem mensagem configurada"}
                      </p>

                      <div className="flex items-center gap-3 text-xs">
                        {a.is_active && (
                          <Badge variant={eligible.length > 0 ? "default" : "secondary"} className="text-[10px]">
                            {eligible.length} elegível(eis)
                          </Badge>
                        )}
                        {a.trigger_config?.days && (
                          <span className="text-muted-foreground">{a.trigger_config.days} dias</span>
                        )}
                        {a.trigger_config?.months && (
                          <span className="text-muted-foreground">{a.trigger_config.months} meses</span>
                        )}
                        {a.trigger_config?.minutes && (
                          <span className="text-muted-foreground">{a.trigger_config.minutes} min</span>
                        )}
                        {a.trigger_config?.hours && (
                          <span className="text-muted-foreground">{a.trigger_config.hours}h após entrega</span>
                        )}
                        {a.trigger_type === "birthday" && (
                          <span className="text-muted-foreground">
                            {(a.trigger_config?.window_days ?? 0) === 0 ? "no dia" : `até ${a.trigger_config.window_days} dia(s) antes`}
                          </span>
                        )}
                        {a.last_run_at && (
                          <span className="text-muted-foreground">
                            Última execução: {new Date(a.last_run_at).toLocaleDateString("pt-BR")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span>
                              <Switch
                                checked={a.is_active}
                                disabled={isDefault}
                                onCheckedChange={v => handleToggle(a.id, v)}
                              />
                            </span>
                          </TooltipTrigger>
                          {isDefault && (
                            <TooltipContent side="left" className="max-w-[220px] text-xs">
                              <div className="flex gap-1.5 items-start">
                                <Lock className="h-3 w-3 mt-0.5 shrink-0" />
                                <span>Automação recomendada pela plataforma. Você pode editar a mensagem, mas ela não pode ser desativada.</span>
                              </div>
                            </TooltipContent>
                          )}
                        </Tooltip>
                      </TooltipProvider>
                      <Button
                        size="sm"
                        variant="outline"
                          disabled={!canUseAutomation || !a.is_active || eligible.length === 0 || isExec}
                        onClick={() => handleExecute(a)}
                      >
                        {isExec ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setEditing(a); setShowDialog(true); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {!isDefault && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDelete(a.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AutomationDialog
        open={showDialog}
        onClose={() => { setShowDialog(false); setEditing(null); }}
        restaurantId={restaurantId}
        activeCoupons={activeCoupons}
        editing={editing}
      />
    </div>
  );
}
