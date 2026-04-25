import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Zap, Eye, Ticket, Loader2 } from "lucide-react";
import {
  STATUS_UPDATE_DEFAULT_TEMPLATE,
  PIX_GENERATED_DEFAULT_TEMPLATE,
  CARD_DECLINED_DEFAULT_TEMPLATE,
} from "@/lib/whatsapp-templates";
import { Sparkles, BookOpen } from "lucide-react";
import { AIBriefingDialog } from "@/components/admin/AIBriefingDialog";
import { useQuery } from "@tanstack/react-query";

const triggerTypes = [
  { value: "post_first_order", label: "Pós-primeiro pedido", desc: "Enviar boas-vindas após o 1º pedido do cliente", configLabel: "" },
  { value: "inactive_days", label: "Cliente inativo", desc: "Sem pedido há X dias", configLabel: "Dias sem comprar" },
  { value: "frequency_drop", label: "Queda de frequência", desc: "Cliente frequente que reduziu ritmo de compra", configLabel: "Multiplicador do intervalo médio" },
  { value: "anniversary", label: "Aniversário de cliente", desc: "Completou X meses desde o primeiro pedido", configLabel: "Meses desde o 1º pedido" },
  { value: "vip_inactive", label: "VIP sem compra recente", desc: "Top clientes que não compram há X dias", configLabel: "Dias sem comprar" },
  { value: "post_order", label: "Após pedidos", desc: "Mensagem após a confirmação do pedido", configLabel: "" },
  { value: "status_update", label: "Atualização de status", desc: "Quando o status do pedido muda", configLabel: "" },
  { value: "abandoned_cart", label: "Carrinho abandonado", desc: "Cliente adicionou itens mas não finalizou o pedido", configLabel: "Minutos após abandono" },
  { value: "pix_generated", label: "PIX gerado", desc: "Quando o QR Code do PIX é gerado para o cliente", configLabel: "" },
  { value: "card_declined", label: "Cartão recusado", desc: "Quando a operadora recusa o pagamento com cartão", configLabel: "" },
];

const defaultTemplates: Record<string, string> = {
  post_first_order: "Olá {nome}! 🎉 Muito obrigado pelo seu *primeiro pedido* na {nome_restaurante}!\n\nEsperamos que você ame. Volte sempre — temos novidades te esperando. 💚",
  inactive_days: "Olá {nome}! 😊 Sentimos sua falta na {nome_restaurante}! Faz {dias_ausente} dias que você não pede. Que tal repetir o seu {ultimo_produto}?",
  frequency_drop: "Olá {nome}! Notamos que faz um tempo que você não pede na {nome_restaurante}. Seu pedido favorito está te esperando! 🍕",
  anniversary: "Olá {nome}! 🥳 Você completou mais um marco com a {nome_restaurante}! Com {total_pedidos} pedidos, preparamos algo especial pra você.",
  vip_inactive: "Olá {nome}! 👑 Como cliente VIP da {nome_restaurante}, sentimos muito sua falta! Faz {dias_ausente} dias desde o último pedido. Volte e aproveite um benefício exclusivo!",
  post_order:
    "Olá {nome}! ✅ Recebemos seu pedido *#{numero_pedido}* na {nome_restaurante}.\n\n" +
    "📋 *Itens:*\n{itens_pedido}\n\n" +
    "💰 *Total:* {valor_total}{endereco_entrega}\n" +
    "⏱️ *Tempo estimado:* {tempo_estimado}\n\n" +
    "🔗 Acompanhe em tempo real: {link_rastreamento}\n\n" +
    "Qualquer dúvida é só chamar por aqui. 😊",
  status_update: STATUS_UPDATE_DEFAULT_TEMPLATE,
  abandoned_cart: "Olá {nome}! 🛒 Você deixou itens no carrinho da {nome_restaurante}. Finalize antes que esgote — estamos te esperando! 😊",
  pix_generated: PIX_GENERATED_DEFAULT_TEMPLATE,
  card_declined: CARD_DECLINED_DEFAULT_TEMPLATE,
};

const messageVariables = [
  { var: "{nome}", desc: "Nome" },
  { var: "{nome_restaurante}", desc: "Nome do restaurante" },
  { var: "{telefone_restaurante}", desc: "Telefone do restaurante" },
  { var: "{ultimo_produto}", desc: "Último produto" },
  { var: "{dias_ausente}", desc: "Dias ausente" },
  { var: "{ticket_medio}", desc: "Ticket médio" },
  { var: "{total_pedidos}", desc: "Nº pedidos" },
  { var: "{dia_preferido}", desc: "Dia preferido" },
  { var: "{numero_pedido}", desc: "Nº pedido" },
  { var: "{status_pedido}", desc: "Status" },
  { var: "{tempo_estimado}", desc: "Tempo estimado" },
  { var: "{link_rastreamento}", desc: "Link rastreamento" },
  { var: "{itens_pedido}", desc: "Itens do pedido" },
  { var: "{valor_total}", desc: "Valor total" },
  { var: "{endereco_entrega}", desc: "Endereço" },
  { var: "{link_localizacao}", desc: "Link localização" },
  { var: "{forma_pagamento}", desc: "Forma de pagamento" },
  { var: "{taxa_entrega}", desc: "Taxa de entrega" },
  { var: "{codigo_pix}", desc: "Código PIX" },
  { var: "{validade_pix}", desc: "Validade PIX" },
  { var: "{link_pagamento}", desc: "Link pagamento" },
  { var: "{motivo_recusa}", desc: "Motivo da recusa" },
];

interface AutomationData {
  id?: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, any>;
  message_template: string;
  coupon_id: string | null;
  is_active: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  activeCoupons: any[];
  editing?: AutomationData | null;
}

export function AutomationDialog({ open, onClose, restaurantId, activeCoupons, editing }: Props) {
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("inactive_days");
  const [triggerConfig, setTriggerConfig] = useState<Record<string, any>>({ days: 30 });
  const [template, setTemplate] = useState(defaultTemplates.inactive_days);
  const [attachCoupon, setAttachCoupon] = useState(false);
  const [selectedCouponId, setSelectedCouponId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const qc = useQueryClient();

  // Carrega biblioteca de templates prontos para o trigger atual.
  const { data: libraryTemplates = [] } = useQuery({
    queryKey: ["whatsapp-template-library", triggerType],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_template_library" as any)
        .select("id, tone, title, description, template")
        .eq("trigger_type", triggerType)
        .eq("is_active", true)
        .order("order_index");
      if (error) return [];
      return (data as any[]) || [];
    },
    enabled: open,
  });

  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setTriggerType(editing.trigger_type);
      setTriggerConfig(editing.trigger_config || { days: 30 });
      setTemplate(editing.message_template || "");
      setIsActive(editing.is_active);
      if (editing.coupon_id) {
        setAttachCoupon(true);
        setSelectedCouponId(editing.coupon_id);
      }
    } else {
      setName("");
      setTriggerType("inactive_days");
      setTriggerConfig({ days: 30 });
      setTemplate(defaultTemplates.inactive_days);
      setAttachCoupon(false);
      setSelectedCouponId("");
      setIsActive(true);
    }
  }, [editing, open]);

  const currentTrigger = triggerTypes.find(t => t.value === triggerType);

  const handleTriggerChange = (v: string) => {
    setTriggerType(v);
    setTemplate(defaultTemplates[v] || "");
    const defaults: Record<string, any> = {
      inactive_days: { days: 30 },
      frequency_drop: { multiplier: 2 },
      anniversary: { months: 12 },
      vip_inactive: { days: 15 },
    };
    setTriggerConfig(defaults[v] || {});
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Nome da automação é obrigatório");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        restaurant_id: restaurantId,
        name: name.trim(),
        trigger_type: triggerType,
        trigger_config: triggerConfig,
        message_template: template,
        coupon_id: attachCoupon && selectedCouponId ? selectedCouponId : null,
        is_active: isActive,
      };

      if (editing?.id) {
        const { error } = await supabase.from("campaign_automations").update(payload).eq("id", editing.id);
        if (error) throw error;
        toast.success("Automação atualizada!");
      } else {
        const { error } = await supabase.from("campaign_automations").insert(payload);
        if (error) throw error;
        toast.success("Automação criada!");
      }

      qc.invalidateQueries({ queryKey: ["crm-automations"] });
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar automação");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            {editing ? "Editar Automação" : "Nova Automação"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Reativação de inativos" />
          </div>

          <div className="space-y-2">
            <Label>Gatilho</Label>
            <Select value={triggerType} onValueChange={handleTriggerChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {triggerTypes.map(t => (
                  <SelectItem key={t.value} value={t.value}>
                    <div>
                      <span>{t.label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {currentTrigger && (
              <p className="text-xs text-muted-foreground">{currentTrigger.desc}</p>
            )}
          </div>

          {/* Trigger-specific config */}
          {currentTrigger?.configLabel && (
            <div className="space-y-2">
              <Label>{currentTrigger.configLabel}</Label>
              {(triggerType === "inactive_days" || triggerType === "vip_inactive") && (
                <Input
                  type="number"
                  min={1}
                  value={triggerConfig.days || 30}
                  onChange={e => setTriggerConfig({ ...triggerConfig, days: parseInt(e.target.value) || 30 })}
                />
              )}
              {triggerType === "frequency_drop" && (
                <Input
                  type="number"
                  min={1}
                  step={0.5}
                  value={triggerConfig.multiplier || 2}
                  onChange={e => setTriggerConfig({ ...triggerConfig, multiplier: parseFloat(e.target.value) || 2 })}
                />
              )}
              {triggerType === "anniversary" && (
                <Input
                  type="number"
                  min={1}
                  value={triggerConfig.months || 12}
                  onChange={e => setTriggerConfig({ ...triggerConfig, months: parseInt(e.target.value) || 12 })}
                />
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Variáveis de personalização</Label>
            <div className="flex flex-wrap gap-1">
              {messageVariables.map(v => (
                <Badge key={v.var} variant="outline" className="text-[10px] cursor-pointer hover:bg-primary/10" onClick={() => setTemplate(prev => prev + v.var)}>
                  {v.var}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Mensagem</Label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowAI(true)}>
                <Sparkles className="h-3.5 w-3.5 mr-1" /> Gerar com IA
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowLibrary((v) => !v)}
                disabled={libraryTemplates.length === 0}
              >
                <BookOpen className="h-3.5 w-3.5 mr-1" />
                Templates prontos ({libraryTemplates.length})
              </Button>
            </div>
            {showLibrary && libraryTemplates.length > 0 && (
              <div className="space-y-2 rounded-md border border-border/40 bg-muted/30 p-2 max-h-56 overflow-y-auto">
                {libraryTemplates.map((tpl: any) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => { setTemplate(tpl.template); setShowLibrary(false); }}
                    className="w-full text-left rounded-md border border-border/40 bg-background p-2 hover:bg-accent transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold">{tpl.title}</span>
                      <Badge variant="outline" className="text-[10px] capitalize">{tpl.tone}</Badge>
                    </div>
                    {tpl.description && (
                      <p className="text-[11px] text-muted-foreground mb-1">{tpl.description}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground line-clamp-2 font-mono">{tpl.template}</p>
                  </button>
                ))}
              </div>
            )}
            <Textarea value={template} onChange={e => setTemplate(e.target.value)} rows={4} />
            {triggerType === "status_update" && (
              <p className="text-xs text-muted-foreground">
                💡 Mantendo a mensagem padrão acima, o sistema envia uma mensagem específica
                para cada status (confirmado, preparando, pronto, saiu para entrega, entregue, cancelado).
                Se você editar este texto, ele será usado em <em>todos</em> os status.
              </p>
            )}
            {triggerType === "pix_generated" && (
              <p className="text-xs text-muted-foreground">
                💡 Essa mensagem é enviada automaticamente quando o QR Code é gerado.
                Use as variáveis <code>{"{codigo_pix}"}</code>, <code>{"{validade_pix}"}</code> e <code>{"{link_pagamento}"}</code>.
              </p>
            )}
            {triggerType === "card_declined" && (
              <p className="text-xs text-muted-foreground">
                💡 Disparada quando a operadora recusa o cartão. Use <code>{"{motivo_recusa}"}</code> e <code>{"{link_pagamento}"}</code>.
              </p>
            )}
          </div>

          <Separator />

          {/* Coupon */}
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
                Selecionar ({activeCoupons.length})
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

          <div className="flex items-center justify-between">
            <Label>Ativa</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
            {editing ? "Salvar" : "Criar Automação"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <AIBriefingDialog
        open={showAI}
        onClose={() => setShowAI(false)}
        triggerType={triggerType}
        onApprove={(t) => setTemplate(t)}
      />
    </Dialog>
  );
}
