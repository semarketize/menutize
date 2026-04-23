import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ShieldCheck, ExternalLink, MessageCircle, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";

interface RefundPolicyDialogProps {
  trigger: ReactNode;
}

const SUPPORT_WHATSAPP = "5511999999999";
const SUPPORT_EMAIL = "suporte@marketize.com.br";

export function RefundPolicyDialog({ trigger }: RefundPolicyDialogProps) {
  const whatsappLink = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
    "Olá! Preciso de ajuda com um reembolso/cancelamento de pedido.",
  )}`;
  const mailtoLink = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    "Ajuda com reembolso de pedido",
  )}`;

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Reembolso e cancelamento
          </DialogTitle>
          <DialogDescription className="text-xs">
            Prazos e como pedir a devolução.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 -mx-6 px-6">
          <div className="space-y-4 text-sm">
            <div className="rounded-md border bg-muted/30 p-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Prazos
              </p>
              <ul className="space-y-1.5 text-xs">
                <li className="flex justify-between gap-2">
                  <span>PIX</span>
                  <span className="text-muted-foreground">Até 1 hora</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Cartão de crédito</span>
                  <span className="text-muted-foreground">1 a 2 faturas</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Cartão de débito</span>
                  <span className="text-muted-foreground">Até 7 dias úteis</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Pago na entrega</span>
                  <span className="text-muted-foreground">Direto com o restaurante</span>
                </li>
              </ul>
            </div>

            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="cancelar">
                <AccordionTrigger className="text-sm">Como cancelar?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Fale com o restaurante pelo WhatsApp informando o número do pedido. Antes do preparo
                    começar, o cancelamento é direto. Depois, depende do restaurante.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="prazo-pix">
                <AccordionTrigger className="text-sm">Paguei no PIX. E agora?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    O dinheiro volta na sua conta em até <strong>1 hora</strong>. Em alguns casos pode
                    levar um pouco mais, dependendo do banco.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="prazo-cartao">
                <AccordionTrigger className="text-sm">Paguei no cartão. Como funciona?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    No crédito, a devolução aparece em <strong>1 ou 2 faturas</strong>, conforme o
                    fechamento do seu cartão. No débito, em até 7 dias úteis. Quem define o prazo é o
                    seu banco.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="parcial">
                <AccordionTrigger className="text-sm">Posso receber só uma parte de volta?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Sim. Se faltou ou veio errado um item, o restaurante pode devolver só o valor da
                    diferença. Combine pelo WhatsApp.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="problema">
                <AccordionTrigger className="text-sm">Tive um problema. O que faço?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Fale com o restaurante pelo WhatsApp com o número do pedido e o que aconteceu. A
                    maioria dos casos se resolve direto com a loja.
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <div className="border-t pt-3 space-y-2">
              <Link
                to="/reembolso"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Ver versão completa
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            <div className="rounded-md border bg-muted/20 p-3 space-y-2">
              <p className="text-xs font-medium text-foreground">Precisa de ajuda?</p>
              <p className="text-[11px] text-muted-foreground">
                Se não conseguiu resolver com o restaurante, fale com nosso suporte.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
                <a
                  href={mailtoLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  E-mail
                </a>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}