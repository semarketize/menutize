import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VariableTextarea } from "@/components/ui/variable-textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Zap, Eye, Ticket, Loader2, Image as ImageIcon, Paperclip, X as XIcon } from "lucide-react";
import { STATUS_UPDATE_DEFAULT_TEMPLATE } from "@/lib/whatsapp-templates";
import { uploadWhatsAppImage } from "@/lib/whatsapp-media-upload";

const triggerTypes = [
  { value: "post_first_order", label: "Pós-primeiro pedido", desc: "Enviar boas-vindas após o 1º pedido do cliente", configLabel: "" },
  { value: "inactive_days", label: "Cliente inativo", desc: "Sem pedido há X dias", configLabel: "Dias sem comprar" },
  { value: "frequency_drop", label: "Queda de frequência", desc: "Cliente frequente que reduziu ritmo de compra", configLabel: "Multiplicador do intervalo médio" },
  { value: "anniversary", label: "Aniversário de cliente", desc: "Completou X meses desde o primeiro pedido", configLabel: "Meses desde o 1º pedido" },
  { value: "vip_inactive", label: "VIP sem compra recente", desc: "Top clientes que não compram há X dias", configLabel: "Dias sem comprar" },
  { value: "post_order", label: "Após pedidos", desc: "Mensagem após a confirmação do pedido", configLabel: "" },
  { value: "status_update", label: "Atualização de status", desc: "Quando o status do pedido muda", configLabel: "" },
  { value: "abandoned_cart", label: "Carrinho abandonado", desc: "Cliente adicionou itens mas não finalizou o pedido", configLabel: "Minutos após abandono" },
  { value: "pickup_reminder", label: "Lembrete de retirada", desc: "Pedido pronto para retirada e ainda não foi buscado", configLabel: "Minutos após ficar pronto" },
  { value: "review_request", label: "Pedir avaliação", desc: "Solicitar avaliação após a entrega para melhorar a reputação", configLabel: "Horas após a entrega" },
  { value: "birthday", label: "Aniversário do cliente", desc: "Mensagem com cupom no aniversário do cliente", configLabel: "Dias de antecedência (0 = no dia)" },
  { value: "pix_pending_reminder", label: "Lembrete de PIX pendente", desc: "Reenviar código PIX para clientes que geraram mas ainda não pagaram", configLabel: "Minutos após gerar o PIX" },
  { value: "payment_link_recovery", label: "Recuperação de carrinho com link", desc: "Enviar link de pagamento para clientes que abandonaram o checkout", configLabel: "Minutos após abandonar" },
  { value: "payment_failed_recovery", label: "Pagamento recusado — recuperação", desc: "Mensagem com link para retry quando o pagamento é recusado/expira", configLabel: "" },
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
  pickup_reminder:
    "Oi {nome}! 👋 Seu pedido *#{numero_pedido}* já está *prontinho* na {nome_restaurante} esperando você. 🛍️\n\n" +
    "Quando puder vir buscar, é só chegar — está quentinho! 🔥",
  review_request:
    "Oi {nome}! 🍽️ Esperamos que você tenha curtido seu pedido na {nome_restaurante}.\n\n" +
    "Se puder, deixe sua avaliação aqui — leva só 10 segundos e nos ajuda muito a melhorar:\n" +
    "{link_rastreamento}\n\n" +
    "Obrigado pela preferência! 💚",
  birthday:
    "Olá {nome}! 🎂🎉 Hoje é seu dia e a {nome_restaurante} quer comemorar com você!\n\n" +
    "Preparamos um mimo especial — aproveite e peça aquilo que você mais gosta. 💚",
  pix_pending_reminder:
    "Oi {nome}! 👋 Vimos que o PIX do seu pedido *#{numero_pedido}* na {nome_restaurante} ainda está aguardando pagamento.\n\n" +
    "Logo abaixo segue o *código PIX copia-e-cola* para você finalizar. 👇\n\n" +
    "💰 Valor: {valor_total}",
  payment_link_recovery:
    "Oi {nome}! 🛒 Você começou um pedido na {nome_restaurante} mas não chegou a finalizar.\n\n" +
    "👉 Continue de onde parou e finalize em segundos:\n{link_pagamento}\n\n" +
    "Estamos prontos para preparar! 🍔",
  payment_failed_recovery:
    "Olá {nome}. Não conseguimos aprovar o pagamento do pedido *#{numero_pedido}* na {nome_restaurante}.\n\n" +
    "Mas calma, é rápido resolver! 👇\n\n" +
    "👉 Você pode:\n• Tentar outro cartão\n• Pagar via PIX (aprovação imediata)\n• Pagar na entrega/retirada\n\n" +
    "🔁 Refaça o pagamento aqui: {link_pagamento}",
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
  { var: "{link_pagamento}", desc: "Link de pagamento" },
  { var: "{itens_pedido}", desc: "Itens do pedido" },
  { var: "{valor_total}", desc: "Valor total" },
  { var: "{endereco_entrega}", desc: "Endereço" },
  { var: "{link_localizacao}", desc: "Link localização" },
  { var: "{forma_pagamento}", desc: "Forma de pagamento" },
  { var: "{taxa_entrega}", desc: "Taxa de entrega" },
];

interface AutomationData {
  id?: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, any>;
  message_template: string;
  coupon_id: string | null;
  is_active: boolean;
  image_url?: string | null;
  image_caption?: string | null;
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
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const isDefault = !!(editing && (editing as any).trigger_config && typeof (editing as any).trigger_config === "object" && ((editing as any).trigger_config as any).is_default);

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
      setImageUrl((editing as any).image_url ?? null);
    } else {
      setName("");
      setTriggerType("inactive_days");
      setTriggerConfig({ days: 30 });
      setTemplate(defaultTemplates.inactive_days);
      setAttachCoupon(false);
      setSelectedCouponId("");
      setIsActive(true);
      setImageUrl(null);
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
      pickup_reminder: { minutes: 10 },
      review_request: { hours: 1 },
      birthday: { window_days: 0 },
      abandoned_cart: { minutes: 30 },
      pix_pending_reminder: { minutes: 5 },
      payment_link_recovery: { minutes: 30 },
      payment_failed_recovery: {},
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
      const payload: any = {
        restaurant_id: restaurantId,
        name: name.trim(),
        trigger_type: triggerType,
        trigger_config: triggerConfig,
        message_template: template,
        coupon_id: attachCoupon && selectedCouponId ? selectedCouponId : null,
        is_active: isDefault ? true : isActive,
        image_url: imageUrl,
        image_caption: imageUrl ? template : null,
      };

      // Se for padrão da plataforma, preserva is_default e o trigger original
      if (isDefault && editing) {
        payload.trigger_type = (editing as any).trigger_type;
        payload.trigger_config = { ...(editing as any).trigger_config, ...triggerConfig, is_default: true };
      }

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
          {isDefault && (
            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
              <p className="font-medium text-primary">✨ Automação recomendada pela plataforma</p>
              <p className="text-muted-foreground">
                Você pode personalizar a mensagem, ajustar o tempo do gatilho e anexar um cupom.
                O tipo de gatilho e a ativação são fixos para garantir a melhor experiência ao cliente.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>Nome</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Reativação de inativos" disabled={isDefault} />
          </div>

          <div className="space-y-2">
            <Label>Gatilho</Label>
            <Select value={triggerType} onValueChange={handleTriggerChange} disabled={isDefault}>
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
              {(triggerType === "pickup_reminder" || triggerType === "abandoned_cart" || triggerType === "pix_pending_reminder" || triggerType === "payment_link_recovery") && (
                <Input
                  type="number"
                  min={1}
                  value={triggerConfig.minutes || (triggerType === "pickup_reminder" ? 10 : triggerType === "pix_pending_reminder" ? 5 : 30)}
                  onChange={e => setTriggerConfig({ ...triggerConfig, minutes: parseInt(e.target.value) || 10 })}
                />
              )}
              {triggerType === "review_request" && (
                <Input
                  type="number"
                  min={1}
                  value={triggerConfig.hours || 1}
                  onChange={e => setTriggerConfig({ ...triggerConfig, hours: parseInt(e.target.value) || 1 })}
                />
              )}
              {triggerType === "birthday" && (
                <Input
                  type="number"
                  min={0}
                  max={30}
                  value={triggerConfig.window_days ?? 0}
                  onChange={e => setTriggerConfig({ ...triggerConfig, window_days: parseInt(e.target.value) || 0 })}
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
            <VariableTextarea value={template} onChange={setTemplate} rows={4} />
            {triggerType === "status_update" && (
              <p className="text-xs text-muted-foreground">
                💡 Mantendo a mensagem padrão acima, o sistema envia uma mensagem específica
                para cada status (confirmado, preparando, pronto, saiu para entrega, entregue, cancelado).
                Se você editar este texto, ele será usado em <em>todos</em> os status.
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

          {/* Image */}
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
                  toast.error(err?.message || "Erro no upload da imagem");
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
                  <p>A mensagem acima será enviada como legenda da imagem.</p>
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

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Ativa</Label>
              {isDefault && (
                <p className="text-[11px] text-muted-foreground">Sempre ativa — automação essencial.</p>
              )}
            </div>
            <Switch checked={isDefault ? true : isActive} onCheckedChange={setIsActive} disabled={isDefault} />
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
    </Dialog>
  );
}
