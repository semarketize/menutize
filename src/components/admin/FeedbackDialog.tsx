import { useState } from "react";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useRestaurant } from "@/hooks/useRestaurant";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function FeedbackDialog({ open, onOpenChange }: Props) {
  const { user } = useAuth();
  const { restaurant } = useRestaurant();
  const { toast } = useToast();
  const [tab, setTab] = useState<"sugestao" | "nps">("sugestao");

  // Sugestão
  const [type, setType] = useState<"suggestion" | "feature_request" | "outro">("suggestion");
  const [message, setMessage] = useState("");

  // NPS
  const [score, setScore] = useState<number | null>(null);
  const [npsComment, setNpsComment] = useState("");

  const [loading, setLoading] = useState(false);

  const reset = () => {
    setMessage("");
    setScore(null);
    setNpsComment("");
    setType("suggestion");
  };

  const submit = async () => {
    if (!user || !restaurant?.id) {
      toast({ title: "Sessão inválida", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      if (tab === "sugestao") {
        const parsed = z.object({ message: z.string().trim().min(10).max(2000) }).safeParse({ message });
        if (!parsed.success) {
          toast({ title: "Escreva pelo menos 10 caracteres", variant: "destructive" });
          setLoading(false);
          return;
        }
        const { error } = await supabase.from("platform_feedback").insert({
          restaurant_id: restaurant.id,
          created_by: user.id,
          type,
          message: parsed.data.message,
        });
        if (error) throw error;
      } else {
        if (score === null) {
          toast({ title: "Selecione uma nota de 0 a 10", variant: "destructive" });
          setLoading(false);
          return;
        }
        const { error } = await supabase.from("platform_feedback").insert({
          restaurant_id: restaurant.id,
          created_by: user.id,
          type: "nps",
          nps_score: score,
          message: npsComment.trim() || null,
        });
        if (error) throw error;
      }
      toast({ title: "Obrigado!", description: "Sua mensagem foi enviada para nossa equipe." });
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
          <DialogTitle>Enviar feedback</DialogTitle>
          <DialogDescription>Sua opinião nos ajuda a evoluir a plataforma.</DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="sugestao">Sugestão</TabsTrigger>
            <TabsTrigger value="nps">NPS</TabsTrigger>
          </TabsList>

          <TabsContent value="sugestao" className="space-y-4 pt-4">
            <div>
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="suggestion">Sugestão geral</SelectItem>
                  <SelectItem value="feature_request">Pedido de funcionalidade</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Mensagem</Label>
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={2000} placeholder="Conte sua ideia ou sugestão..." />
            </div>
          </TabsContent>

          <TabsContent value="nps" className="space-y-4 pt-4">
            <div>
              <Label className="block mb-2">Em uma escala de 0 a 10, o quanto recomendaria a plataforma?</Label>
              <div className="grid grid-cols-11 gap-1">
                {Array.from({ length: 11 }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setScore(i)}
                    className={cn(
                      "h-10 rounded-md border text-sm font-semibold transition-colors",
                      score === i ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-accent",
                    )}
                  >
                    {i}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                <span>Pouco provável</span><span>Muito provável</span>
              </div>
            </div>
            <div>
              <Label>Comentário (opcional)</Label>
              <Textarea value={npsComment} onChange={(e) => setNpsComment(e.target.value)} rows={3} maxLength={1000} placeholder="Conte o que motivou sua nota..." />
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancelar</Button>
          <Button onClick={submit} disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}