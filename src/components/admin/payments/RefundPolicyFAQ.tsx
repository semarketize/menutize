import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertCircle,
  Clock,
  CreditCard,
  Headphones,
  QrCode,
  Receipt,
  RotateCcw,
  ShieldAlert,
  User,
} from "lucide-react";

/**
 * Resumo objetivo da política de estorno/reembolso da plataforma + FAQ de atendimento.
 * Foco em alinhar a equipe sobre prazos, impacto no cliente e mensagens padrão.
 */
export function RefundPolicyFAQ() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <RotateCcw className="h-5 w-5 text-primary" /> Política de estorno e reembolso
            </CardTitle>
            <CardDescription>
              Resumo executivo + FAQ de atendimento. Mantenha a equipe alinhada para evitar prometer prazos diferentes
              do que a Pagar.me realmente cumpre.
            </CardDescription>
          </div>
          <Badge variant="outline">Atendimento</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Resumo executivo — 3 cards rápidos */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-md border bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <QrCode className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">PIX</p>
              <Badge variant="outline" className="ml-auto text-[10px] bg-background">até 1h</Badge>
            </div>
            <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
              Estorno cai na conta do cliente em <strong>até 60 minutos</strong>.
              Você pode reembolsar parcial ou integral pelo painel.
            </p>
          </div>

          <div className="rounded-md border bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <CreditCard className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <p className="text-sm font-semibold text-blue-900 dark:text-blue-200">Cartão</p>
              <Badge variant="outline" className="ml-auto text-[10px] bg-background">1 a 90 dias</Badge>
            </div>
            <p className="text-xs text-blue-900/80 dark:text-blue-200/80">
              O crédito aparece na próxima fatura ou em até 2 faturas, dependendo do banco emissor.
              <strong> Não é instantâneo.</strong>
            </p>
          </div>

          <div className="rounded-md border bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <Receipt className="h-4 w-4 text-amber-700 dark:text-amber-400" />
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Pagamento offline</p>
              <Badge variant="outline" className="ml-auto text-[10px] bg-background">manual</Badge>
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
              Dinheiro, maquininha física ou fiado: o reembolso é feito por você diretamente ao cliente.
              Marketize/Pagar.me não participam.
            </p>
          </div>
        </div>

        {/* Direitos do cliente / CDC */}
        <div className="rounded-md border bg-muted/30 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            <p className="text-sm font-semibold">Direito legal do cliente (Art. 49 do CDC)</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Em compras feitas <strong>fora do estabelecimento físico</strong> (delivery online, retirada agendada via cardápio),
            o cliente pode <strong>desistir em até 7 dias corridos</strong> e exigir reembolso integral, incluindo a taxa de entrega.
            Esse prazo é obrigatório por lei e não pode ser reduzido em termos de uso.
          </p>
          <p className="text-xs text-muted-foreground">
            Para alimentos perecíveis já preparados, o direito de arrependimento <em>não se aplica após o consumo</em>,
            mas se aplica antes da entrega ou em caso de defeito (item errado, atraso excessivo, qualidade comprometida).
          </p>
        </div>

        <Separator />

        {/* FAQ */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
            FAQ de atendimento
          </p>
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="q1">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-emerald-600" />
                  Em quanto tempo o cliente recebe o estorno do PIX?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  Em <strong>até 60 minutos</strong>, na mesma conta que originou o pagamento.
                  O comprovante de devolução (E2E) fica no seu painel e pode ser enviado ao cliente por WhatsApp.
                </p>
                <p className="text-xs text-muted-foreground">
                  📋 <strong>Mensagem padrão:</strong> "Olá! Seu reembolso de R$ X foi processado e cai em até 1 hora
                  na conta de origem do PIX. Qualquer coisa, é só me avisar 🙂"
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q2">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  Por que o estorno do cartão demora tanto?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  A Pagar.me processa o estorno em até 24h, mas o crédito só aparece na fatura quando o
                  <strong> banco emissor do cartão</strong> processa internamente — o que costuma levar de
                  1 a 90 dias dependendo da bandeira e do fechamento da fatura.
                </p>
                <p>
                  Se a fatura já foi <strong>fechada</strong>, o crédito vai para a fatura seguinte.
                  Se foi <strong>paga</strong>, o banco pode devolver o dinheiro ou abater nas próximas compras.
                </p>
                <p className="text-xs text-muted-foreground">
                  📋 <strong>Mensagem padrão:</strong> "Estornei a cobrança agora! O crédito aparece na sua próxima
                  fatura — esse prazo é do seu banco, não conseguimos antecipar. Se preferir, posso fazer reembolso via PIX."
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q3">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-violet-600" />
                  Posso fazer reembolso parcial?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  <strong>Sim</strong>, tanto para PIX quanto cartão. Útil quando um item do pedido faltou ou veio errado.
                  As taxas Pagar.me e Marketize são devolvidas <strong>proporcionalmente</strong> ao valor estornado.
                </p>
                <p className="text-xs text-muted-foreground">
                  Exemplo: pedido de R$ 100 com R$ 20 reembolsados → você recebe de volta 20% das taxas pagas naquela transação.
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q4">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  O cliente pediu cancelamento depois que já saí com a entrega. O que faço?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  Se o pedido <strong>já foi preparado</strong>, você não é obrigado a reembolsar 100% — pode cobrar o custo
                  do produto e da entrega já realizada, desde que isso esteja claro nos termos do estabelecimento.
                </p>
                <p>
                  Para evitar atrito, o ideal é <strong>negociar uma reposição</strong> (crédito para próximo pedido)
                  em vez de estornar — preserva relacionamento e evita perda de taxa.
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q5">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-destructive" />
                  E se o cliente abrir um chargeback no banco em vez de pedir o estorno?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  O valor é <strong>debitado automaticamente</strong> do seu saldo Pagar.me e você é notificado.
                  Você tem <strong>7 dias corridos</strong> para enviar provas (comprovante de entrega, conversa no WhatsApp,
                  nota fiscal, fotos) e contestar.
                </p>
                <p>
                  Se vencer a contestação, o valor volta integralmente. Se perder, ele permanece estornado e ainda há
                  uma <strong>taxa de chargeback</strong> cobrada pela Pagar.me. Por isso, sempre tente resolver pelo
                  reembolso amigável <em>antes</em> que o cliente abra contestação no banco.
                </p>
                <p className="text-xs text-muted-foreground">
                  📋 <strong>Boa prática:</strong> sempre confirme entrega no painel (status "Entregue") e peça ao cliente
                  uma confirmação por WhatsApp — vira prova em caso de chargeback.
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q6">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-foreground" />
                  E se o cliente pediu reembolso e meu saldo Pagar.me não tem o valor?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  A Pagar.me deixa o saldo <strong>negativo</strong> e desconta automaticamente das próximas vendas
                  até zerar. Você não precisa transferir dinheiro de volta manualmente.
                </p>
                <p>
                  Se o saldo ficar negativo por muito tempo sem novas vendas, a Pagar.me pode <strong>solicitar quitação</strong>
                  via boleto.
                </p>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q7">
              <AccordionTrigger className="text-sm">
                <div className="flex items-center gap-2">
                  <Headphones className="h-4 w-4 text-primary" />
                  Como o cliente pede reembolso? Existe canal direto com a Pagar.me?
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm space-y-2">
                <p>
                  <strong>Não.</strong> O cliente <strong>sempre fala com você</strong> (estabelecimento), nunca com a Pagar.me.
                  Você é o responsável legal pela venda — a Pagar.me só processa o pagamento.
                </p>
                <p>
                  Reembolsos são disparados pelo seu painel admin (rota Pedidos → ação "Estornar"), e a Pagar.me executa
                  no mesmo dia. O cliente recebe o valor sem precisar fazer nada.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
          <AlertCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          <p>
            <strong>Recomendação:</strong> publique este resumo na sua página de "Política de Trocas e Reembolsos"
            e cole o link no rodapé do cardápio. Reduz drasticamente atrito no atendimento e protege juridicamente
            o estabelecimento em caso de disputa.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}