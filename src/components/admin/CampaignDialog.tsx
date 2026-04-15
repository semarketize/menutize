import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { CRMCustomer, CustomerSegment } from "@/hooks/useCRM";
import { MessageCircle, Send, Loader2 } from "lucide-react";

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
  reactivation: "Olá {nome}! 😊 Sentimos sua falta! Que tal aproveitar um desconto especial na sua próxima compra? Estamos esperando por você!",
  loyalty_reward: "Olá {nome}! 🎉 Parabéns! Você ganhou uma recompensa especial por ser um cliente fiel. Venha resgatar!",
  welcome_back: "Olá {nome}! 👋 Que bom te ver de volta! Preparamos algo especial para você. Confira nosso cardápio atualizado!",
  custom: "Olá {nome}! ",
};

interface Props {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  segment: CustomerSegment;
  targetCustomers: CRMCustomer[];
}

export function CampaignDialog({ open, onClose, restaurantId, segment, targetCustomers }: Props) {
  const [name, setName] = useState("");
  const [type, setType] = useState("custom");
  const [template, setTemplate] = useState(templateSuggestions.custom);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const { toast } = useToast();
  const qc = useQueryClient();

  const handleTypeChange = (v: string) => {
    setType(v);
    setTemplate(templateSuggestions[v] || templateSuggestions.custom);
  };

  const handleSave = async (andSend: boolean) => {
    if (!name.trim()) {
      toast({ title: "Nome da campanha é obrigatório", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.from("customer_campaigns").insert({
        restaurant_id: restaurantId,
        name: name.trim(),
        type,
        message_template: template,
        target_segment: { segment, count: targetCustomers.length },
        status: andSend ? "sent" : "draft",
        sent_count: andSend ? targetCustomers.length : 0,
      }).select().single();

      if (error) throw error;

      if (andSend && data) {
        setSending(true);
        // Log sends
        const logs = targetCustomers.map(c => ({
          campaign_id: data.id,
          customer_phone: c.phone,
          customer_name: c.name,
        }));
        await supabase.from("customer_campaign_logs").insert(logs);

        // Open WhatsApp for each (first 10 max to avoid popup blocking)
        const batch = targetCustomers.slice(0, 10);
        for (const c of batch) {
          const msg = template.replace("{nome}", c.name);
          const phone = c.phone.replace(/\D/g, "");
          const fullPhone = phone.startsWith("55") ? phone : `55${phone}`;
          window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`, "_blank");
          await new Promise(r => setTimeout(r, 500));
        }

        if (targetCustomers.length > 10) {
          toast({
            title: `Campanha enviada!`,
            description: `WhatsApp aberto para os primeiros 10 clientes. Total da campanha: ${targetCustomers.length} clientes registrados.`,
          });
        } else {
          toast({ title: "Campanha enviada com sucesso!" });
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
            <Label>Mensagem (use {"{nome}"} para personalizar)</Label>
            <Textarea value={template} onChange={e => setTemplate(e.target.value)} rows={4} />
            <p className="text-[10px] text-muted-foreground">A mensagem será enviada via WhatsApp Web para cada cliente.</p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="secondary" onClick={() => handleSave(false)} disabled={saving}>
            Salvar Rascunho
          </Button>
          <Button onClick={() => handleSave(true)} disabled={saving || sending}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <MessageCircle className="h-4 w-4 mr-1" />}
            Enviar via WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
