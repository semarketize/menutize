import { HeadphonesIcon, MessageCircle, Mail, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const SUPPORT_WHATSAPP = "5511999999999"; // ajuste conforme necessário
const SUPPORT_EMAIL = "suporte@marketize.com.br";

export function PaymentSupportCard() {
  const whatsappLink = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
    "Olá! Preciso de ajuda com a ativação do pagamento online (Pagar.me) no Marketize.",
  )}`;
  const whatsappExistingLink = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
    "Olá! Já tenho uma conta na Pagar.me e preciso de ajuda para vincular ao Marketize.",
  )}`;

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background">
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-primary/10 p-2 shrink-0">
            <HeadphonesIcon className="h-5 w-5 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">Precisa de ajuda? Fale com o nosso time</CardTitle>
            <CardDescription>
              Nosso suporte acompanha você em cada etapa da ativação. Tire dúvidas antes de iniciar o cadastro ou
              durante a análise — sem custo adicional.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-semibold">Já tem conta na Pagar.me?</p>
              <p className="text-sm text-muted-foreground">
                Se você já possui uma conta ativa na Pagar.me (direta ou via outro parceiro), <strong>não inicie um
                novo cadastro</strong>. Fale com o nosso time para vincular sua conta existente ao Marketize sem
                duplicidade e sem perder seu histórico.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-2">
                <a href={whatsappExistingLink} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" /> Falar sobre conta existente
                </a>
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Button asChild variant="default" className="justify-start">
            <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" /> WhatsApp do suporte
            </a>
          </Button>
          <Button asChild variant="outline" className="justify-start">
            <a href={`mailto:${SUPPORT_EMAIL}?subject=Ativação de pagamento online`}>
              <Mail className="h-4 w-4" /> {SUPPORT_EMAIL}
            </a>
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Atendimento humano em horário comercial (seg–sex, 9h–18h). Em casos urgentes de pagamento, sinalize na
          mensagem que é prioridade.
        </p>
      </CardContent>
    </Card>
  );
}