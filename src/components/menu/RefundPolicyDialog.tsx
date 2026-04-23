import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ShieldCheck, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";

interface RefundPolicyDialogProps {
  trigger: ReactNode;
}

export function RefundPolicyDialog({ trigger }: RefundPolicyDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Política de Reembolso e Cancelamento
          </DialogTitle>
          <DialogDescription className="text-xs">
            Entenda os prazos e como solicitar o estorno do seu pedido.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 -mx-6 px-6">
          <div className="space-y-4 text-sm">
            <div className="rounded-md border bg-muted/30 p-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Resumo dos prazos
              </p>
              <ul className="space-y-1.5 text-xs">
                <li className="flex justify-between gap-2">
                  <span>PIX</span>
                  <span className="text-muted-foreground">Estorno em até 60 minutos</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Cartão de crédito</span>
                  <span className="text-muted-foreground">1 a 2 faturas (até 90 dias)</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Cartão de débito</span>
                  <span className="text-muted-foreground">Até 7 dias úteis</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span>Pagamento na entrega</span>
                  <span className="text-muted-foreground">Resolvido com o restaurante</span>
                </li>
              </ul>
            </div>

            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="cancelar">
                <AccordionTrigger className="text-sm">Como cancelar um pedido?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Pedidos podem ser cancelados antes de entrarem em preparo. Entre em contato com o restaurante
                    pelo WhatsApp informando o número do pedido. Após o início do preparo, o cancelamento depende
                    da análise do restaurante.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="prazo-pix">
                <AccordionTrigger className="text-sm">Paguei no PIX. Quando recebo o estorno?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    O estorno via PIX é processado automaticamente e cai na sua conta em até <strong>60 minutos</strong>
                    após a aprovação. Em casos raros, pode levar algumas horas dependendo do seu banco.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="prazo-cartao">
                <AccordionTrigger className="text-sm">Paguei no cartão. Como funciona?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Estornos no cartão de crédito aparecem em <strong>1 a 2 faturas</strong> (podendo levar até 90 dias),
                    conforme o ciclo do seu cartão. No débito, o valor retorna em até 7 dias úteis.
                  </p>
                  <p>
                    O prazo é definido pela operadora do cartão — não pelo restaurante nem pela plataforma.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="parcial">
                <AccordionTrigger className="text-sm">Posso ter reembolso parcial?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Sim. Se um item do pedido veio errado ou faltou, o restaurante pode realizar o estorno apenas
                    da diferença, mantendo o restante da venda. Combine com o restaurante pelo WhatsApp.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="arrependimento">
                <AccordionTrigger className="text-sm">Direito de arrependimento (CDC)</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    O Art. 49 do Código de Defesa do Consumidor garante 7 dias para arrependimento em compras online.
                    Para alimentação preparada, esse direito se aplica antes do início do preparo, já que o produto
                    é perecível.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="problema">
                <AccordionTrigger className="text-sm">Tive um problema com o pedido. O que faço?</AccordionTrigger>
                <AccordionContent className="text-xs text-muted-foreground space-y-2">
                  <p>
                    Fale primeiro com o restaurante pelo WhatsApp informando o número do pedido e descrevendo o
                    problema (item errado, atraso, qualidade). A maioria dos casos é resolvida diretamente com a loja.
                  </p>
                  <p>
                    Se não houver solução, registre uma contestação junto à operadora do seu cartão (chargeback).
                    Mantenha comprovantes da conversa para acelerar a análise.
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <div className="border-t pt-3 space-y-2">
              <Link
                to="/reembolso"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Ler versão completa em tela cheia
                <ExternalLink className="h-3 w-3" />
              </Link>
              <p className="text-[11px] text-muted-foreground">
                Pagamentos online são processados pela Pagar.me (Grupo Stone), instituição regulada pelo Banco Central
                do Brasil com certificação PCI DSS Nível 1.
              </p>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}