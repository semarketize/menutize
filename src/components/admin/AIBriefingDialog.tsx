import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Sparkles, Loader2, Check, RefreshCw } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  triggerType: string;
  initialTone?: string;
  restaurantContext?: string;
  onApprove: (template: string) => void;
}

type Question = {
  id: string;
  label: string;
  options?: string[];
  placeholder?: string;
};

type Step = "loading" | "briefing" | "generating" | "preview";

export function AIBriefingDialog({ open, onClose, triggerType, initialTone, restaurantContext, onApprove }: Props) {
  const [step, setStep] = useState<Step>("loading");
  const [intro, setIntro] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [template, setTemplate] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const startBriefing = async () => {
    setStep("loading");
    setAnswers({});
    setTemplate("");
    try {
      const { data, error } = await supabase.functions.invoke("generate-whatsapp-template", {
        body: { mode: "briefing", trigger_type: triggerType, tone: initialTone },
      });
      if (error) throw error;
      const briefing = (data as any)?.briefing || {};
      setIntro(briefing.intro || "Vamos personalizar sua mensagem.");
      setQuestions(briefing.questions || []);
      setStep("briefing");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao iniciar briefing");
      onClose();
    }
  };

  // Inicia ao abrir.
  if (open && step === "loading" && questions.length === 0) {
    void startBriefing();
  }

  const handleGenerate = async () => {
    setStep("generating");
    try {
      const briefing = questions.map((q) => ({ question: q.label, answer: answers[q.id] || "" }));
      const { data, error } = await supabase.functions.invoke("generate-whatsapp-template", {
        body: {
          mode: "generate",
          trigger_type: triggerType,
          briefing,
          restaurant_context: restaurantContext,
        },
      });
      if (error) throw error;
      setTemplate((data as any)?.template || "");
      setWarnings((data as any)?.warnings || []);
      setStep("preview");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao gerar template");
      setStep("briefing");
    }
  };

  const handleApprove = () => {
    onApprove(template);
    onClose();
  };

  const handleClose = () => {
    setStep("loading");
    setQuestions([]);
    setAnswers({});
    setTemplate("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Gerar mensagem com IA
          </DialogTitle>
        </DialogHeader>

        {step === "loading" && (
          <div className="py-8 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Preparando o briefing...</p>
          </div>
        )}

        {step === "briefing" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{intro}</p>
            {questions.map((q) => (
              <div key={q.id} className="space-y-2">
                <Label>{q.label}</Label>
                {q.options ? (
                  <div className="flex flex-wrap gap-2">
                    {q.options.map((opt) => (
                      <Badge
                        key={opt}
                        variant={answers[q.id] === opt ? "default" : "outline"}
                        className="cursor-pointer"
                        onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                      >
                        {opt}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <Input
                    placeholder={q.placeholder || ""}
                    value={answers[q.id] || ""}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  />
                )}
              </div>
            ))}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={handleClose}>Cancelar</Button>
              <Button onClick={handleGenerate}>
                <Sparkles className="h-4 w-4 mr-1" /> Gerar mensagem
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "generating" && (
          <div className="py-8 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Escrevendo a mensagem perfeita...</p>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div>
              <Label>Sugestão da IA</Label>
              <Textarea
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                rows={8}
                className="mt-1 font-mono text-xs"
              />
              {warnings.length > 0 && (
                <div className="mt-2 rounded-md border border-warning/30 bg-warning/10 p-2 text-xs text-foreground">
                  {warnings.map((w, i) => (<div key={i}>⚠️ {w}</div>))}
                </div>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Você pode editar livremente antes de aprovar.
              </p>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setStep("briefing")}>
                <RefreshCw className="h-4 w-4 mr-1" /> Refazer
              </Button>
              <Button onClick={handleApprove} disabled={!template.trim()}>
                <Check className="h-4 w-4 mr-1" /> Usar esta mensagem
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}