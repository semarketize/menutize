import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Política de Privacidade — Menutize"
        description="Saiba como a Menutize coleta, utiliza e protege seus dados pessoais conforme a LGPD."
        path="/privacidade"
      />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Button variant="ghost" size="sm" asChild className="mb-6">
          <Link to="/">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>

        <main>
          <h1 className="text-2xl font-bold text-foreground mb-6">Política de Privacidade</h1>
          <div className="prose prose-sm max-w-none text-foreground/80 space-y-4">
          <p><strong>Última atualização:</strong> {new Date().toLocaleDateString("pt-BR")}</p>

          <h2 className="text-lg font-semibold text-foreground">1. Dados Coletados</h2>
          <p>Coletamos apenas os dados necessários para o funcionamento do serviço:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Clientes:</strong> Nome, telefone e endereço de entrega (quando aplicável).</li>
            <li><strong>Estabelecimentos:</strong> Nome do restaurante, CNPJ, endereço, telefone e dados do proprietário.</li>
          </ul>

          <h2 className="text-lg font-semibold text-foreground">2. Uso dos Dados</h2>
          <p>Os dados coletados são utilizados exclusivamente para:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Processar e entregar pedidos.</li>
            <li>Comunicação entre cliente e estabelecimento.</li>
            <li>Melhorar a experiência do usuário na plataforma.</li>
            <li>Programa de fidelidade (quando ativado pelo estabelecimento).</li>
          </ul>

          <h2 className="text-lg font-semibold text-foreground">3. Compartilhamento de Dados</h2>
          <p>Seus dados são compartilhados apenas com o estabelecimento responsável pelo pedido. Não vendemos, alugamos ou compartilhamos dados pessoais com terceiros para fins de marketing.</p>

          <h2 className="text-lg font-semibold text-foreground">4. Armazenamento e Segurança</h2>
          <p>Os dados são armazenados em servidores seguros com criptografia. Adotamos medidas técnicas e organizacionais para proteger suas informações contra acesso não autorizado.</p>

          <h2 className="text-lg font-semibold text-foreground">5. Cookies e Armazenamento Local</h2>
          <p>Utilizamos armazenamento local (localStorage) para manter o carrinho de compras e preferências de sessão. Não utilizamos cookies de rastreamento de terceiros.</p>

          <h2 className="text-lg font-semibold text-foreground">6. Direitos do Titular (LGPD)</h2>
          <p>Em conformidade com a Lei Geral de Proteção de Dados (LGPD), você tem direito a:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Acessar seus dados pessoais.</li>
            <li>Solicitar correção de dados incompletos ou desatualizados.</li>
            <li>Solicitar a exclusão de seus dados.</li>
            <li>Revogar o consentimento a qualquer momento.</li>
          </ul>

          <h2 className="text-lg font-semibold text-foreground">7. Retenção de Dados</h2>
          <p>Os dados de pedidos são mantidos pelo período necessário para fins fiscais e operacionais do estabelecimento. Dados de conta podem ser excluídos mediante solicitação.</p>

          <h2 className="text-lg font-semibold text-foreground">8. Alterações nesta Política</h2>
          <p>Esta política pode ser atualizada periodicamente. Recomendamos a consulta regular para se manter informado sobre como protegemos seus dados.</p>

          <h2 className="text-lg font-semibold text-foreground">9. Contato</h2>
          <p>Para exercer seus direitos ou tirar dúvidas sobre privacidade, entre em contato através dos canais disponíveis na plataforma.</p>
          </div>
        </main>
      </div>
    </div>
  );
}
