import { useState } from "react";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useRestaurant } from "@/hooks/useRestaurant";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

const schema = z.object({
  subject: z.string().trim().min(3, "Assunto muito curto").max(150),
  category: z.enum(["bug", "duvida", "financeiro", "outro"]),
  priority: z.enum(["baixa", "normal", "alta"]),
  message: z.string().trim().min(10, "Descreva com pelo menos 10 caracteres").max(2000),
});

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function SupportTicketDialog({ open, onOpenChange }: Props) {
  const { user } = useAuth();
  const { restaurant } = useRestaurant();
  const { toast } = useToast();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<"bug" | "duvida" | "financeiro" | "outro">("duvida");
  const [priority, setPriority] = useState<"baixa" | "normal" | "alta">("normal");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setSubject("");
    setCategory("duvida");
    setPriority("normal");
    setMessage("");
  };

  const onSubmit = async () => {
    const parsed = schema.safeParse({ subject, category, priority, message });
    if (!parsed.success) {
      toast({ title: "Verifique os campos", description: parsed.error.errors[0]?.message, variant: "destructive" });
      return;
    }
    if (!user || !restaurant?.id) {
      toast({ title: "Sessão inválida", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.from("support_tickets").insert({
        restaurant_id: restaurant.id,
        created_by: user.id,
        subject: parsed.data.subject,
        message: parsed.data.message,
        category: parsed.data.category,
        priority: parsed.data.priority,
      });
      if (error) throw error;
      toast({ title: "Chamado enviado!", description: "Nosso time vai responder em breve." });
      reset();
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Erro ao enviar", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Falar com o suporte</DialogTitle>
          <DialogDescription>Envie sua dúvida ou problema. Responderemos no menor tempo possível.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Assunto</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Resumo do problema" maxLength={150} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Categoria</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="duvida">Dúvida</SelectItem>
                  <SelectItem value="bug">Bug / Erro</SelectItem>
                  <SelectItem value="financeiro">Financeiro</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Descrição</Label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={2000} placeholder="Conte com detalhes o que está acontecendo..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancelar</Button>
          <Button onClick={onSubmit} disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Enviar chamado
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}