Objetivo: implementar pagamento online com split em modelo white-label dentro do próprio sistema, com onboarding simples para os restaurantes, checkout interno seguro e repasse automático, minimizando o quanto a plataforma assume de risco operacional e de compliance.

1. Atualizar a decisão estratégica com base no novo cenário

- A decisão antiga favorecia Asaas porque o bloqueador do Pagar.me era o contrato/manual PSP.
- Como você informou que esse bloqueador já foi resolvido e o split no Pagar.me já está liberado, a recomendação precisa ser revista.
- Nova leitura:
  - Pagar.me passa a ser o melhor candidato para fase 1 se o objetivo principal for:
    - menor custo fixo
    - checkout white-label interno
    - melhor aprovação de cartão
    - split já aprovado comercialmente
  - Asaas continua sendo o plano B/rota alternativa se o foco principal for:
    - onboarding mais simples por API
    - menor carga operacional de suporte e saque para a Marketize
    - menos responsabilidade da plataforma na operação financeira do restaurante
- Recomendação prática: seguir com arquitetura provider-agnostic, mas implementar primeiro com Pagar.me, já que o bloqueio comercial foi removido e isso atende melhor ao formato que você quer.

2. Definir claramente o modelo operacional e de responsabilidade

- O sistema precisa separar 3 camadas:
  - experiência white-label do restaurante e do cliente final
  - processamento e split no gateway
  - responsabilidade regulatória/compliance do provedor
- Diretriz correta:
  - a Marketize não deve armazenar dados brutos de cartão
  - a Marketize não deve implementar antifraude própria nem cofre próprio
  - a Marketize deve usar tokenização/checkout seguro oficial do provedor
  - a Marketize deve armazenar apenas IDs, status, recipient/subconta e dados operacionais mínimos
- Ponto importante:
  - mesmo com gateway resolvendo PCI/KYC/antifraude, no Pagar.me você tende a ficar mais “no meio da operação” do que no Asaas
  - então o plano precisa tratar isso explicitamente em UX, suporte e governança

3. Fechar a decisão de produto antes de codar

- Registrar no Super Admin Docs uma decisão revisada:
  - “Asaas era a escolha ideal quando o Pagar.me exigia travamento comercial”
  - “Com split já liberado no Pagar.me, a fase 1 passa para Pagar.me”
- Definir também o modelo de monetização, porque isso impacta toda a arquitetura:
  - taxa percentual por transação
  - mensalidade fixa
  - híbrido
- Salvar isso em configuração da plataforma e também permitir override por restaurante no futuro.

4. Projetar a arquitetura white-label correta

- Implementar uma camada interna de “Payments Orchestrator” da plataforma, em vez de acoplar o checkout diretamente ao provedor em vários pontos.
- Essa camada vai decidir:
  - gateway ativo por restaurante
  - configuração de split
  - recipient/subconta daquele restaurante
  - meios habilitados: PIX, cartão, parcelamento
  - regras de fallback para checkout offline
- Resultado:
  - hoje pode começar com Pagar.me
  - amanhã pode coexistir com Asaas sem retrabalho grande
  - o painel admin/superadmin continua consistente

5. Criar o onboarding 100% interno do restaurante

- O restaurante não deve sair do sistema para configurar pagamento.
- Fluxo recomendado no admin:
  - Passo 1: dados da empresa/titular
  - Passo 2: documentos/KYC
  - Passo 3: dados bancários
  - Passo 4: modelo de recebimento e taxa da plataforma
  - Passo 5: ativação dos meios de pagamento
- O backend deve criar e manter:
  - recipient/subconta no gateway
  - status de onboarding
  - motivo de pendência/rejeição
  - conta bancária validada
  - meios liberados
- A UI precisa mostrar estados claros:
  - não iniciado
  - em análise
  - pendente de documentos
  - aprovado
  - reprovado
  - ativo para cobrar

6. Implementar checkout interno da forma correta

- Para cartão:
  - usar SDK/tokenização oficial do provedor
  - renderizar checkout interno no app com aparência white-label
  - não usar formulário artesanal capturando cartão em campo próprio
- Para PIX:
  - criar cobrança via backend
  - exibir QR/copia e cola dentro da própria interface
  - confirmar por webhook + polling de backup
- Sobre “iframe”:
  - o plano deve validar se o provedor suporta de fato o formato desejado sem degradar UX ou segurança
  - se o iframe puro limitar customização ou 3DS, priorizar embedded checkout oficial/tokenização segura no próprio layout
- Meta:
  - aparência 100% da plataforma
  - segurança delegada ao provedor
  - sem tocar em PAN/CVV no backend da Marketize

7. Implementar o split e o repasse automático

- A configuração de split deve nascer junto com a ativação financeira do restaurante.
- Estrutura alvo:
  - pedido criado
  - cobrança criada no gateway
  - split aplicado automaticamente
  - parte da plataforma separada
  - saldo do restaurante direcionado ao recipient/subconta/conta vinculada
- O painel deve deixar claro:
  - quanto vai para o restaurante
  - quanto fica para a plataforma
  - taxas do gateway
  - líquido previsto
- Isso reduz dúvidas e evita suporte manual.

8. Preparar o banco e o modelo de dados

- Adicionar estrutura de pagamentos online por restaurante, sem poluir a tabela `restaurants`.
- Recomendo:
  - tabela de configuração de gateway por restaurante
  - tabela de recipients/subcontas
  - tabela de onboarding/KYC
  - tabela de eventos e webhooks
  - tabela de tentativas/transações
- Também adicionar campos operacionais em pedidos para:
  - gateway usado
  - payment_intent / charge id / pix id
  - split snapshot
  - status de pagamento
  - timestamps de autorização/captura/pagamento/estorno
- Não salvar dados sensíveis de cartão nem dados bancários crus.

9. Revisar o fluxo atual do checkout e reativar as rotas certas

- Hoje o checkout principal está configurado como offline.
- Já existem peças antigas de pagamento online que precisam ser revistas, não simplesmente reaproveitadas cegamente:
  - `src/pages/Checkout.tsx`
  - `src/pages/PixPayment.tsx`
  - `src/pages/CardPayment.tsx`
  - funções antigas de Mercado Pago
- O plano correto é:
  - reintroduzir pagamento online como capability opcional por restaurante
  - manter offline como fallback
  - reaproveitar o que for estrutural (telas, polling, tracking), mas trocar o gateway e o modelo operacional

10. Construir painel administrativo do restaurante

- Nova seção em `/admin/configuracoes/pagamentos` com:
  - status da ativação
  - recipient/subconta
  - conta de recebimento
  - meios ativos
  - taxa da plataforma
  - taxa do gateway
  - toggle “ativar pagamento online”
  - histórico financeiro básico
- A linguagem deve ser simples:
  - “Receber online”
  - “Conta para repasse”
  - “Status da análise”
  - “Seu repasse líquido”
  - “Taxa da plataforma”

11. Construir painel Super Admin de governança

- O Super Admin precisa enxergar:
  - qual gateway está ativo por restaurante
  - quantos restaurantes estão em onboarding
  - quantos aprovados
  - volume transacionado
  - volume da taxa da plataforma
  - falhas de webhook
  - divergências de split
  - chargebacks/estornos
- Também precisa haver documentação viva no `/superadmin/docs`:
  - decisão atual do provedor principal
  - responsabilidades da plataforma
  - política de suporte
  - modelo de receita
  - fluxo operacional do restaurante

12. Tratar segurança e compliance de forma robusta

- O objetivo é reduzir sua responsabilidade técnica e regulatória ao mínimo razoável:
  - tokenização client-side oficial
  - webhooks assinados
  - idempotência em criação/captura
  - trilha de auditoria
  - segregação entre config de plataforma e config do restaurante
  - sem armazenamento de dados sensíveis
- O gateway continua responsável por:
  - PCI
  - antifraude
  - processamento
  - KYC/conta recebedora conforme modelo contratado
- A plataforma continua responsável por:
  - UX do onboarding
  - estado dos pedidos
  - conciliação de status
  - exposição correta de taxas, repasses e falhas

13. Fases recomendadas de implementação

- Fase 0 — decisão e documentação
  - revisar doc Asaas vs Pagar.me
  - registrar decisão nova
  - definir modelo de monetização
- Fase 1 — onboarding financeiro do restaurante
  - recipient/subconta
  - KYC
  - conta bancária
  - ativação
- Fase 2 — PIX online com split
  - menor risco
  - maior clareza operacional
  - confirma webhooks e repasse
- Fase 3 — cartão online com checkout interno seguro
  - tokenização
  - 3DS quando suportado/necessário
  - parcelamento
- Fase 4 — painel financeiro e conciliação
  - saldo, taxas, repasses, histórico, falhas
- Fase 5 — fallback multi-gateway
  - habilitar Asaas como alternativa por restaurante ou por cenário comercial

14. Passo a passo recomendado para configurar do jeito que você quer

- Passo 1: consolidar a decisão de que o Pagar.me será o gateway principal da fase 1
- Passo 2: revisar no Super Admin Docs a estratégia anterior e substituí-la por “Pagar.me primeiro, Asaas como fallback/alternativa”
- Passo 3: definir exatamente o modelo de cobrança da plataforma
- Passo 4: mapear o onboarding white-label do restaurante dentro do admin
- Passo 5: modelar banco e entidades de payment gateway / recipient / onboarding
- Passo 6: construir funções backend para criar recipient/subconta e atualizar status
- Passo 7: ativar PIX online com split
- Passo 8: validar webhooks, conciliação e atualização do pedido
- Passo 9: implementar checkout interno de cartão usando SDK oficial do gateway
- Passo 10: criar painel financeiro do restaurante e monitoramento no superadmin
- Passo 11: manter fallback offline e preparar suporte a Asaas sem retrabalho estrutural

15. Resultado esperado da arquitetura final

```text
Restaurante entra no admin
├─ ativa “Receber online”
├─ preenche dados/KYC/conta bancária
├─ plataforma cria recipient/subconta no gateway
├─ status fica aprovado
├─ restaurante liga PIX/cartão
└─ cliente paga dentro do checkout da plataforma

Cliente paga
├─ cobrança criada no gateway
├─ split aplicado automaticamente
├─ gateway processa segurança/antifraude
├─ pedido atualiza por webhook
└─ repasse vai para a conta do restaurante configurada

Super Admin
├─ vê onboarding por restaurante
├─ monitora split, webhooks e falhas
├─ acompanha receita da plataforma
└─ mantém docs e governança da operação
```

Detalhes técnicos

- Base existente relevante:
  - o checkout atual está offline por padrão
  - existem rotas/telas antigas de pagamento online (`PixPayment.tsx`, `CardPayment.tsx`)
  - existem funções antigas ligadas ao Mercado Pago que servem como referência de fluxo, não como solução final
  - há documentação estratégica no `/superadmin/docs`
- Arquivos que devem evoluir na implementação:
  - `src/pages/Checkout.tsx`
  - `src/pages/PixPayment.tsx`
  - `src/pages/CardPayment.tsx`
  - `src/pages/superadmin/SuperDocs.tsx`
  - `src/docs/asaas-vs-pagarme.ts`
  - novas edge functions para onboarding, cobrança, webhook e conciliação do gateway escolhido
- Direção arquitetural recomendada:
  - não acoplar o app inteiro a um único provedor
  - criar camada interna de orquestração
  - implementar primeiro com Pagar.me
  - manter Asaas preparado como alternativa estratégica