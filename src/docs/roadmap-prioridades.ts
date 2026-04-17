export const ROADMAP_PRIORIDADES_DOC = `# Roadmap Priorizado — Próximas Implementações

> **Atualizado em:** 2026-04-17
> **Objetivo:** Ordenar os 4 documentos estratégicos da plataforma por **urgência × impacto × esforço**, definindo a sequência ideal de execução.

---

## TL;DR — Ordem de execução recomendada

| # | Projeto | Urgência | Impacto | Esforço | Quando |
|---|---|---|---|---|---|
| **1º** | 💳 **Pagamento Online (Asaas)** | 🔴 Crítica | 🔥 Altíssimo | ~10 dias | **Agora** |
| **2º** | 📱 **WhatsApp Cloud API** | 🟠 Alta | 🔥 Alto | ~12 dias | Depois do #1 |
| **3º** | 🌐 **Domínio Personalizado** | 🟡 Média | 📈 Médio-Alto | ~7 dias | Q3 |
| **4º** | 🏢 **Multi-Estabelecimento** | 🟢 Baixa (hoje) | 🔥 Altíssimo | ~6 semanas | Q4 / 2027 |

---

## 🥇 Prioridade 1 — Pagamento Online via Asaas

**Status atual:** Checkout 100% offline (PIX/Dinheiro/Cartão na entrega). Mercado Pago foi descontinuado.

### Por que é o mais urgente

1. **Receita imediata da plataforma** — habilita o split de fee Marketize (1,5–4% por transação). Hoje a plataforma só monetiza via mensalidade; com pagamento online, **toda transação vira receita recorrente**.
2. **Bloqueio comercial** — clientes que vêm de iFood/Rappi esperam pagar online. Hoje perdemos esse perfil de cliente final na conversão do checkout.
3. **Reduz inadimplência do dono** — pedidos PIX/cartão na entrega têm taxa de cancelamento de 8–12%; pagos antes caem para <2%.
4. **Habilita features futuras** — agendamento, fidelidade com cashback real, programa de afiliados — tudo depende de ter dinheiro entrando pela plataforma.
5. **Onboarding self-service via API** já está mapeado no doc — não tem bloqueador comercial (diferente de Pagar.me que exige contrato PSP manual).

### Riscos de não fazer
- Continuamos competindo só por preço de mensalidade.
- Nenhum upside financeiro com crescimento de volume dos clientes.
- Cliente final percebe a plataforma como "menos profissional" que iFood.

### Próximo passo concreto
- Definir modelo de cobrança (mensalidade fixa, % por transação ou híbrido — seção 7 do doc).
- Criar conta master Asaas + sandbox.
- Iniciar **Fase 1** do roadmap (onboarding + subconta) — ~3 dias.

---

## 🥈 Prioridade 2 — WhatsApp Cloud API

**Status atual:** Automações de CRM e notificações abrem \`wa.me\` em nova aba. Limite rígido de 10 envios/execução. Admin precisa estar fisicamente clicando.

### Por que vem depois do #1 (e não antes)

- **Não bloqueia receita direta da plataforma** (diferente do pagamento online).
- **Funciona hoje em pequena escala** — clientes com até 50 mensagens/dia conseguem operar.
- **Dependência operacional do dono:** sem isso resolvido, ele não escala campanhas — mas isso é dor dele, não nossa.

### Por que é o segundo (e não o terceiro)

1. **Diferencial competitivo direto** vs concorrentes (Anota.AI, Cardápio Web). Nenhum oferece envio automático em background hoje.
2. **Reduz churn** — donos que conseguem rodar campanhas de recuperação de carrinho/clientes inativos faturam mais e cancelam menos.
3. **Habilita o módulo de CRM** que já está construído mas subutilizado — RFV, segmentação, cohort tudo perde valor sem disparo confiável.
4. **Free tier de 1.000 conversas/mês** cobre praticamente todos os clientes pequenos sem custo adicional pra gente.
5. **Possível receita extra:** vender "pacotes de mensagens" para quem ultrapassar o free tier.

### Bloqueador potencial
- Cada restaurante precisa de **Meta Business Account verificada + número dedicado**. Onboarding mais complexo que o Asaas.
- Templates HSM levam 24–48h pra aprovar — primeira experiência do cliente pode ser frustrante.

### Próximo passo concreto
- POC com 1 cliente piloto (verificação Meta + 3 templates aprovados).
- Construir tabelas \`whatsapp_templates\`, \`whatsapp_messages\`, \`whatsapp_conversations\` e edge function de fila com cron.

---

## 🥉 Prioridade 3 — Domínio Personalizado

**Status atual:** Cardápio acessível via \`app.menutize.com.br/menu/<slug>\`.

### Por que vem em terceiro

- **Branding e marketing offline** (cartão de visita, panfleto, redes sociais) ficam muito mais fortes com URL própria.
- **SEO concentra no cliente**, não na plataforma — bom pra ele, neutro pra nós.
- **Não bloqueia operação nem receita** — é um "wow factor" e diferencial premium.

### Por que não é mais alto

- Cliente médio (90% da base) não tem domínio próprio nem sabe configurar DNS.
- Os 10% que têm e pedem isso são geralmente os clientes maiores — perfil que já estaria pronto pro plano Pro/Enterprise.
- Implementação envolve **Cloudflare for SaaS** ou alternativa, o que adiciona dependência externa nova.

### Por que não é mais baixo

- É o tipo de feature que **fecha venda enterprise** ("vocês oferecem domínio próprio?" é pergunta comum em grupos maiores).
- Pode ser **monetizado como add-on** (R$ 29/mês por domínio) ou exclusivo do plano Pro+.
- Implementação relativamente isolada — não mexe em tabelas críticas.

### Próximo passo concreto
- Criar conta Cloudflare for SaaS (ou avaliar alternativas como Approximated.app).
- Implementar Fase 1 do doc (cadastro + verificação DNS) — ~3 dias.

---

## 🏅 Prioridade 4 — Multi-Estabelecimento (Redes/Franquias)

**Status atual:** 1 conta = 1 restaurante. Donos com várias unidades operam workarounds (várias contas).

### Por que vem por último (apesar do impacto altíssimo)

1. **Esforço gigante:** ~6 semanas de trabalho, mexe em RLS, migrations, todo o admin, cobrança, CRM, fidelidade.
2. **Risco alto de regressão:** todas as features existentes precisam ser testadas novamente.
3. **Demanda atual baixa:** poucos clientes pedem hoje. A maioria opera 1 unidade.
4. **Pré-requisito não cumprido:** o próprio doc exige **validar com 2-3 clientes piloto antes de codar**. Sem isso, é tiro no escuro.
5. **Dependência das outras prioridades:** quando isso vier, vai precisar do **Asaas** (split por estabelecimento) e da **WhatsApp API** (notificações por loja). Fazer antes = retrabalho.

### Quando deve ser priorizado

- Quando atingirmos **5+ clientes pedindo explicitamente** (sinal de demanda real).
- Quando o **Asaas e o WhatsApp API estiverem estáveis** em produção.
- Quando tivermos **bandwidth de 6 semanas** sem outras urgências competindo.

### Risco de adiar demais
- Concorrentes (Cardápio Web, Anota.AI Pro) já oferecem multi-loja.
- Perdemos o tipo de cliente "rede com 3-5 lojas" — geralmente o que paga melhor.

### Próximo passo concreto (preparatório)
- **Fase 0 silenciosa (1 dia):** já criar a tabela \`organizations\` vazia e a coluna \`organization_id\` em \`restaurants\` com migration de cada restaurante existente vinculado a uma org de 1 loja. Isso **não muda nada visível**, mas elimina uma migration grande no futuro.
- Iniciar conversas com clientes que têm múltiplas unidades pra entender expectativas.

---

## Critérios usados na priorização

| Dimensão | Peso | Como avaliamos |
|---|---|---|
| **Receita direta da plataforma** | 40% | Quanto isso aumenta MRR/transação ativa? |
| **Diferencial competitivo** | 25% | Concorrentes têm? Atende dor não resolvida? |
| **Esforço técnico** | 20% | Dias de dev × risco de regressão |
| **Demanda atual dos clientes** | 15% | Quantos clientes pediram nos últimos 30 dias? |

---

## Fora do top 4 — Backlog estratégico

Itens que **não estão documentados ainda** mas merecem virar doc próprio quando ganharem maturidade:

1. **Integração iFood/Rappi** (sincronização de cardápio + recepção de pedidos) — alto impacto, depende de homologação com cada plataforma.
2. **App mobile do entregador** (PWA → app nativo) — quando volume de pedidos delivery ultrapassar X/dia em média.
3. **Programa de fidelidade com cashback real** — depende do Asaas funcionando.
4. **Marketplace público de restaurantes** (\`menutize.com.br\` como portal) — só faz sentido com 100+ restaurantes ativos.
5. **API pública para integrações** (Zapier, n8n, ERPs) — só após base estável de clientes enterprise.
6. **Loyalty / Cashback automatizado** — precisa de pagamento online primeiro.

---

## Recomendação final

**Comece pela Asaas agora.** É o único projeto desta lista que muda o **modelo de negócio** da plataforma — todos os outros melhoram a operação ou aumentam ticket médio dos clientes existentes, mas só o pagamento online cria uma nova fonte de receita recorrente proporcional ao crescimento da base.

Os outros três podem rodar em paralelo (designer/produto pensando em UX, dev em outras frentes), mas o **foco principal de engenharia deve ser Asaas pelos próximos ~10 dias úteis.**
`;
