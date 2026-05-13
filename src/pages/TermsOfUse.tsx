import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";

export default function TermsOfUse() {
  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Termos de Uso — Menutize"
        description="Conheça os Termos de Uso da Menutize: regras para clientes e estabelecimentos que utilizam nossa plataforma de cardápio digital."
        path="/termos"
      />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Button variant="ghost" size="sm" asChild className="mb-6">
          <Link to="/">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>

        <main>
          <h1 className="text-2xl font-bold text-foreground mb-6">Termos de Uso</h1>
          <div className="prose prose-sm max-w-none text-foreground/80 space-y-4">
          <p><strong>Última atualização:</strong> {new Date().toLocaleDateString("pt-BR")}</p>

          <h2 className="text-lg font-semibold text-foreground">1. Aceitação dos Termos</h2>
          <p>Ao acessar e utilizar a plataforma Menutize, você concorda com estes Termos de Uso. Se não concordar, não utilize o serviço.</p>

          <h2 className="text-lg font-semibold text-foreground">2. Descrição do Serviço</h2>
          <p>A Menutize é uma plataforma de cardápio digital que permite a restaurantes disponibilizarem seus produtos online para pedidos de delivery, retirada e consumo no local.</p>

          <h2 className="text-lg font-semibold text-foreground">3. Responsabilidades do Usuário</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Fornecer informações corretas ao realizar pedidos.</li>
            <li>Manter seus dados de contato atualizados.</li>
            <li>Não utilizar a plataforma para fins ilegais ou não autorizados.</li>
          </ul>

          <h2 className="text-lg font-semibold text-foreground">4. Responsabilidades do Estabelecimento</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Manter o cardápio atualizado com preços e disponibilidade corretos.</li>
            <li>Cumprir os pedidos aceitos dentro do prazo informado.</li>
            <li>Garantir a qualidade dos produtos oferecidos.</li>
          </ul>

          <h2 className="text-lg font-semibold text-foreground">5. Pedidos e Pagamentos</h2>
          <p>Os pedidos realizados através da plataforma são de responsabilidade do estabelecimento. A Menutize atua como intermediária tecnológica e não se responsabiliza por problemas na entrega ou qualidade dos produtos.</p>

          <h2 className="text-lg font-semibold text-foreground">6. Cancelamentos</h2>
          <p>Cancelamentos devem ser solicitados diretamente ao estabelecimento. As políticas de cancelamento e reembolso são definidas por cada restaurante.</p>

          <h2 className="text-lg font-semibold text-foreground">7. Limitação de Responsabilidade</h2>
          <p>A Menutize não se responsabiliza por indisponibilidades temporárias, erros de terceiros ou danos indiretos decorrentes do uso da plataforma.</p>

          <h2 className="text-lg font-semibold text-foreground">8. Alterações nos Termos</h2>
          <p>Reservamo-nos o direito de alterar estes termos a qualquer momento. Alterações significativas serão comunicadas através da plataforma.</p>

          <h2 className="text-lg font-semibold text-foreground">9. Contato</h2>
          <p>Para dúvidas sobre estes termos, entre em contato através dos canais disponíveis na plataforma.</p>
          </div>
        </main>
      </div>
    </div>
  );
}
