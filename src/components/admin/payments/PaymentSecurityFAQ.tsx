import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldQuestion } from "lucide-react";

const faqs: { q: string; a: React.ReactNode; tag: string }[] = [
  {
    tag: "Regulação",
    q: "A Pagar.me é regulada por algum órgão oficial?",
    a: (
      <>
        Sim. A Pagar.me é uma <strong>instituição de pagamento autorizada pelo Banco Central do Brasil</strong> e
        faz parte do Grupo Stone (listado na Nasdaq). Toda movimentação financeira segue as normas do Bacen,
        incluindo segregação patrimonial — o dinheiro dos clientes fica separado do caixa da Pagar.me.
      </>
    ),
  },
  {
    tag: "PCI DSS",
    q: "O que significa PCI DSS Nível 1 e por que isso importa?",
    a: (
      <>
        PCI DSS é o padrão internacional de segurança para qualquer empresa que processa cartões.
        O <strong>Nível 1 é o mais alto</strong>, exigido para quem processa mais de 6 milhões de transações/ano.
        Na prática: dados sensíveis do cartão <em>nunca</em> trafegam pelo seu sistema nem ficam armazenados
        no Marketize. O cliente digita os dados em um campo seguro hospedado pela Pagar.me.
      </>
    ),
  },
  {
    tag: "Antifraude",
    q: "Como funciona o antifraude nas vendas com cartão?",
    a: (
      <>
        Toda transação de cartão passa por uma análise automática de risco da Pagar.me, que cruza
        sinais como dispositivo, IP, histórico do portador, valor e padrão de compra.
        Pedidos de alto risco podem ser <strong>recusados ou colocados em revisão</strong> antes de gerar
        cobrança — reduzindo chargebacks. Você não precisa configurar nada manualmente.
      </>
    ),
  },
  {
    tag: "Repasse",
    q: "Quando o dinheiro cai na minha conta?",
    a: (
      <>
        O repasse é feito direto na sua conta bancária cadastrada, via <strong>split automático</strong>.
        Prazos padrão: <strong>PIX em D+0</strong> (mesmo dia útil) e <strong>cartão de crédito em D+30</strong>
        (ou conforme antecipação contratada). A taxa Marketize é descontada automaticamente em cada
        liquidação — sem boleto, sem fatura no fim do mês.
      </>
    ),
  },
  {
    tag: "Repasse",
    q: "Em que conta o dinheiro é depositado?",
    a: (
      <>
        Apenas na conta bancária que você cadastrar no passo "Conta para repasse" do onboarding.
        A titularidade da conta precisa ser <strong>a mesma do CPF/CNPJ cadastrado</strong> — exigência
        do Bacen para prevenir fraude. Para alterar a conta depois, basta refazer essa etapa no painel.
      </>
    ),
  },
  {
    tag: "Chargeback",
    q: "E se um cliente contestar uma compra?",
    a: (
      <>
        A Pagar.me notifica o chargeback automaticamente e você consegue ver o status no painel
        (em <em>Pedidos → Split de Pagamento</em>). Para vendas legítimas, é possível enviar
        comprovantes (nota, conversa, comprovante de entrega) para defesa. Estornos confirmados
        são debitados do próximo repasse.
      </>
    ),
  },
  {
    tag: "Dados",
    q: "O Marketize tem acesso aos dados do meu cartão ou dos meus clientes?",
    a: (
      <>
        Não. O Marketize armazena apenas metadados não-sensíveis (últimos 4 dígitos, bandeira, status).
        Número completo, CVV e validade ficam exclusivamente no ambiente PCI da Pagar.me.
        Os dados de contato do cliente (nome, telefone, endereço de entrega) ficam na sua base
        protegidos por RLS — só você e sua equipe acessam.
      </>
    ),
  },
];

export function PaymentSecurityFAQ() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-primary/10 p-2">
            <ShieldQuestion className="h-5 w-5 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">Perguntas frequentes de segurança</CardTitle>
            <CardDescription>
              Tire suas dúvidas sobre regulação, PCI DSS, antifraude e repasse antes de ativar
              o pagamento online.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Accordion type="single" collapsible className="w-full">
          {faqs.map((item, idx) => (
            <AccordionItem key={idx} value={`item-${idx}`}>
              <AccordionTrigger className="text-left hover:no-underline">
                <div className="flex items-center gap-3 pr-3">
                  <Badge variant="outline" className="shrink-0 text-[10px] uppercase tracking-wide">
                    {item.tag}
                  </Badge>
                  <span className="text-sm font-medium">{item.q}</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed pl-[4.25rem]">
                {item.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
}