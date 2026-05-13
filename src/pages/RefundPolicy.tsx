import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";

export default function RefundPolicy() {
  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Trocas e Reembolsos — Menutize"
        description="Política de trocas e reembolsos da Menutize: prazos, regras e como solicitar o estorno de pedidos."
        path="/reembolso"
      />
      <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12">
        <Button variant="ghost" size="sm" asChild className="mb-6 -ml-2">
          <Link to="/">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar
          </Link>
        </Button>

        <main>
          <header className="mb-8 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Política do consumidor
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Trocas e reembolsos
          </h1>
          <p className="text-sm text-muted-foreground">
            Última atualização: {new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
          </p>
          </header>

        <article className="prose prose-sm max-w-none space-y-6 text-sm leading-relaxed text-foreground/90">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">1. Quem é responsável pelo pedido</h2>
            <p>
              Cada pedido é vendido e preparado diretamente pelo restaurante exibido no cardápio. A plataforma Marketize
              atua como intermediadora tecnológica e facilitadora dos pagamentos online (processados pela Pagar.me, do
              Grupo Stone, instituição regulada pelo Banco Central do Brasil).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">2. Cancelamento antes do preparo</h2>
            <p>
              Pedidos podem ser cancelados sem custo enquanto não tiverem entrado em preparo. Para cancelar, entre em
              contato com o restaurante pelo WhatsApp informando o número do pedido. Após o início do preparo, o
              cancelamento depende da análise da loja, considerando que se trata de produto perecível.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">3. Direito de arrependimento (Art. 49 do CDC)</h2>
            <p>
              O Art. 49 do Código de Defesa do Consumidor garante ao consumidor o direito de desistir da compra
              realizada fora do estabelecimento comercial (incluindo internet) no prazo de <strong>7 dias corridos</strong>{" "}
              a contar do recebimento.
            </p>
            <p>
              Para alimentação preparada e demais produtos perecíveis, esse direito se aplica somente <strong>antes do
              início do preparo</strong>, pois, uma vez iniciado, o produto perde a possibilidade de ser revendido nas
              mesmas condições, conforme entendimento consolidado dos órgãos de defesa do consumidor.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">4. Prazos de estorno</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>PIX:</strong> estorno automático em até <strong>60 minutos</strong> após a aprovação. Em casos
                raros pode levar algumas horas, dependendo do banco recebedor.
              </li>
              <li>
                <strong>Cartão de crédito:</strong> o estorno aparece em <strong>1 a 2 faturas</strong> (até 90 dias),
                conforme o ciclo de fechamento do seu cartão. O prazo é definido pela operadora.
              </li>
              <li>
                <strong>Cartão de débito:</strong> retorno em até <strong>7 dias úteis</strong>.
              </li>
              <li>
                <strong>Pagamento na entrega (dinheiro/maquininha):</strong> resolvido diretamente com o restaurante,
                pois o valor não passou pela plataforma.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">5. Reembolso parcial</h2>
            <p>
              Caso um item venha errado, faltando ou em desacordo com o pedido, o restaurante pode realizar o estorno
              apenas da diferença, mantendo o restante da venda. O ajuste deve ser combinado diretamente com a loja.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">6. Trocas</h2>
            <p>
              Por se tratar de alimentação preparada, não realizamos troca do produto entregue. Quando aplicável, o
              restaurante poderá oferecer a substituição do item ou a devolução proporcional do valor pago, conforme
              avaliação do caso.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">7. Como solicitar</h2>
            <ol className="list-decimal pl-5 space-y-1.5">
              <li>Entre em contato com o restaurante pelo WhatsApp informando o número do pedido e o ocorrido.</li>
              <li>Quando possível, envie fotos do produto recebido para acelerar a análise.</li>
              <li>
                O restaurante avaliará a solicitação e, se aprovada, iniciará o estorno pela própria plataforma de
                pagamento. O valor será devolvido pelo mesmo meio utilizado na compra.
              </li>
              <li>
                Caso não haja acordo com o restaurante, o consumidor pode registrar contestação (chargeback) junto à
                operadora do cartão, mantendo os comprovantes da conversa.
              </li>
            </ol>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">8. Chargeback e contestações</h2>
            <p>
              Em caso de contestação aberta na operadora do cartão, o restaurante pode apresentar evidências de entrega
              (conversas, comprovantes, registros de pedido) para defender a transação dentro do prazo definido pela
              adquirente.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">9. Atendimento e dúvidas</h2>
            <p>
              Dúvidas sobre o pedido devem ser tratadas diretamente com o restaurante responsável pela venda. Para
              questões técnicas relacionadas à plataforma ou ao processamento do pagamento, nossa equipe de suporte está
              disponível para orientar tanto o consumidor quanto o estabelecimento.
            </p>
          </section>

          <p className="text-xs text-muted-foreground border-t pt-4 mt-8">
            Esta política observa o Código de Defesa do Consumidor (Lei 8.078/90), em especial os artigos 18, 35 e 49,
            e as regras das bandeiras de cartão e do Banco Central do Brasil para meios de pagamento eletrônicos.
          </p>
        </article>
        </main>
      </div>
    </div>
  );
}