# Memory: index.md
Updated: now

# Project Memory

## Core
- **Stack:** Supabase (Auth, RLS, Realtime), Vercel. Native system fonts only (Inter, system-ui).
- **Multi-tenant:** Strict isolation via RLS by `restaurant_id`. Global operations require `super_admin` role.
- **Queries:** Use `.select('*').maybeSingle()`. Enable queries only after auth init (`!!user && !loading`).
- **Cache & Routing:** React Query keys must use URL `slugOrId`, not context data, avoiding redundant requests.
- **Mutations:** Always check `.select()` success, use 10s timeout (`Promise.race`), optimistic updates with rollback.
- **Security:** Public views hide sensitive columns. PII accessed strictly via CORS-protected Edge Functions. Registration disabled.
- **Public Menu UI:** Fixed `#fafafa` background, green prices, red promo badges. Brand color applied dynamically via CSS vars.
- **Image Processing:** Mandatory browser compression using `useWebWorker: false` before upload. 1MB max size limit.
- **Modals & UX:** Modals use fade-in + zoom (95-100%). Mobile details use bottom-sheet. Admin sections: Configurações, Informações, Marketing.
- **Operation Modes:** `/mesa` is read-only (checkout disabled). Waiter mode (`/waiter/:id`) uses single order per table SQL function.

## Memories
- [Visão Geral](mem://projeto/visao-geral) — Sistema de cardápio digital (delivery, retirada, mesa) com módulos admin, garçom e cliente
- [Backend e Segurança](mem://arquitetura/backend-e-seguranca) — Supabase, RLS (admin/user), e Realtime para pedidos
- [Produtos e Combos](mem://funcionalidades/produtos-e-combos) — Lógica de promos (is_on_sale, sale_days) e opções (única/múltipla)
- [Processamento de Imagens](mem://tecnico/processamento-de-imagens) — Compressão no browser usando useWebWorker: false
- [Integrações Marketing](mem://funcionalidades/integracoes-marketing) — Facebook Pixel e Google Tag Manager (GTM)
- [Fluxo de Sessão](mem://auth/fluxo-de-sessao) — Redirecionamento admin, aguardar isAdmin antes de carregar aplicação
- [Fluxo de Checkout](mem://funcionalidades/fluxo-de-checkout) — Rotas separadas (delivery/local), auto-preenchimento ViaCEP
- [Lógica do Carrinho](mem://funcionalidades/logica-do-carrinho) — ID único por produto+opções, persistência via localStorage
- [Terminologia do Sistema](mem://ux/terminologia-do-sistema) — Configurações, Informações e Marketing na navegação admin
- [Formatação de Campos](mem://tecnico/formatacao-de-campos) — Máscaras automáticas para CNPJ, Telefone e CEP
- [Estabilidade de Mutações](mem://tecnico/estabilidade-de-mutacoes) — Confirmação via .select(), fechar dialog apenas após salvar
- [Sincronização Auth Queries](mem://tecnico/sincronizacao-auth-queries) — Queries requerem !!user && !loading; staleTime 1 min
- [Painel Super Admin](mem://funcionalidades/painel-super-admin) — Gestão global via /superadmin, Edge Functions (Service Role)
- [Isolamento Multi-Tenant](mem://tecnico/isolamento-multi-tenant) — Filtro RLS por restaurant_id, validação security definer
- [Notificações Realtime](mem://funcionalidades/notificacoes-em-tempo-real) — Alerta sonoro, toast e badge pulsante para novos pedidos admin
- [Gestão de Horários](mem://funcionalidades/gestao-de-horarios) — Turnos, controle manual de sobreposição, bloqueio automático
- [QR Code Mesas](mem://funcionalidades/qr-code-mesas) — Parâmetro de URL ?table=, impressão em lote
- [Relatórios de Vendas](mem://funcionalidades/relatorios-de-vendas) — Faturamento, ticket médio, métricas via itens em JSONB
- [Controle de Estoque Automático](mem://tecnico/controle-de-estoque-automatico) — Trigger SQL para decrementar stock_quantity automaticamente
- [Modo Garçom](mem://funcionalidades/modo-garcom) — Link /waiter/:id, single order per table via add_items_to_table_order
- [Cardápio Público Premium](mem://funcionalidades/cardapio-publico-premium) — Fundo fixo, variáveis CSS para marca, apenas fontes nativas
- [Impressão Térmica](mem://funcionalidades/impressao-termica) — ESC/POS 80mm via Web USB/Bluetooth, exclusivo para Chrome/Edge
- [Gestão de Pedidos Avançada](mem://funcionalidades/gestao-de-pedidos-avancada) — Tabela/Kanban, cronômetros de status, update via dropdown
- [Delivery e Taxas](mem://funcionalidades/logica-de-delivery-e-taxas) — Zonas/faixas de CEP personalizadas, tempos por modalidade
- [Marketing e Retenção](mem://funcionalidades/marketing-e-retencao) — Cupons, fidelidade por telefone, avaliações 1-5 estrelas
- [Restrições e Recuperação](mem://auth/restricoes-e-recuperacao) — Registro público desativado (WhatsApp contato), rota /reset-password
- [Slugs Amigáveis](mem://funcionalidades/slugs-amigaveis) — Acesso via /menu/slug, retrocompatibilidade com UUID
- [Sistema Visual e Layout](mem://design/sistema-visual-e-layout) — Navegação inferior mobile, containers relative para absolutos
- [Gestão Operacional de Produtos](mem://funcionalidades/gestao-operacional-produtos) — 'Pausa Rápida' (is_paused) para ocultar itens esgotados
- [Configuração Vercel Deploy](mem://tecnico/configuracao-vercel-deploy) — vercel.json, SPA rewrites, security headers
- [Otimização de Performance](mem://tecnico/otimizacao-de-performance) — Fallback HTML estático no root (LCP), lazy loading
- [Estabilidade Preview Admin](mem://tecnico/estabilidade-da-interface-e-preview) — Atualizações auth em background p/ evitar flickering no iframe
- [Especificações Cardápio](mem://design/cardapio-publico-especificacoes) — Preços verdes, badges vermelhos, cor primária nos elementos
- [Acessibilidade Mobile](mem://ux/acessibilidade-mobile) — Detalhes do produto em 'bottom-sheet' com rodapé fixo
- [Validação e Modos de Consumo](mem://funcionalidades/validacao-e-modos-de-consumo) — Rota /mesa é read-only, desativa carrinho e checkout
- [Estabilidade Mutações Admin](mem://tecnico/estabilidade-de-mutacoes-admin) — Promise.race 10s timeout, atualizações otimistas com rollback
- [Organização de Detalhes do Pedido](mem://ux/organizacao-de-detalhes-do-pedido) — Itens, opções e adicionais agrupados por categoria
- [Rastreamento e Histórico](mem://funcionalidades/rastreamento-e-historico-do-cliente) — Progress bar horizontal, busca de pedidos via localStorage
- [Interface Flutuante Mobile](mem://ux/interface-flutuante-mobile) — FABs no canto inferior direito para Carrinho/WhatsApp
- [Roteamento e Cache](mem://tecnico/roteamento-e-cache) — Cache do React Query usa slugOrId da URL
- [Segurança Backend](mem://tecnico/seguranca-backend) — Views públicas mascaram dados, PII em Edge Functions CORS
- [Orientação de Upload](mem://ux/orientacao-de-upload) — Logo 400x400, Banner 1200x675, Prod 600x600, limit 1MB
- [Interações e Animações](mem://design/interacoes-e-animacoes) — Modais com fade-in e zoom 95-100%, fade-up no checkout
- [Resiliência de Queries e Schema](mem://tecnico/resiliencia-de-queries-e-schema) — Hooks usam .select('*').maybeSingle()
- [Geração de Descrição IA](mem://funcionalidades/geracao-de-descricao-ia) — Copywriter via Edge Function, max 150 chars, sem emojis
- [PDV (Ponto de Venda)](mem://funcionalidades/pdv-ponto-de-venda) — Venda balcão (counter), controle de caixa, operadores com PIN, split de pagamento
- [CMV](mem://funcionalidades/cmv-custo-mercadoria) — Insumos, fichas técnicas, compras, análise CMV ideal/real, integrado ao DRE
- [Entregadores](mem://funcionalidades/entregadores) — CRUD de entregadores, atribuição ao pedido delivery no status out_for_delivery
- [Pagamentos Mercado Pago](mem://funcionalidades/pagamentos-mercadopago) — Gateway atual MP (substituiu Asaas). PIX direto via /v1/payments, cartão via Checkout Pro preference. Webhook em /functions/v1/mercadopago-webhook
- [KDS (Cozinha)](mem://funcionalidades/kds-cozinha) — Tela dedicada para cozinha com colunas de status, Realtime, alertas e fullscreen
- [Agendamento de Pedidos](mem://funcionalidades/agendamento-pedidos) — Cliente agenda data/hora no checkout, admin configura em Informações
- [Fiado (Customer Tabs)](mem://funcionalidades/fiado-customer-tabs) — Controle de vendas fiadas com saldo, transações e pagamentos parciais
- [Carrinho Abandonado](mem://funcionalidades/carrinho-abandonado) — Salva carrinho ao preencher telefone, automação CRM para recuperação
- [Estratégia Pagamento Asaas vs Pagar.me](mem://funcionalidades/estrategia-pagamento-asaas-vs-pagarme) — PLANEJAMENTO futuro: Asaas com onboarding self-service via API, split por subconta, PIX→cartão em fases
- [WhatsApp Cloud API](mem://funcionalidades/whatsapp-cloud-api) — Integração oficial Meta multi-tenant via Embedded Signup. Cada restaurante usa próprio número e paga direto à Meta. Edge functions exchange-code/send/webhook/sync-templates. Página /admin/whatsapp-api
- [Sincronização Caixa × Pagamentos](mem://funcionalidades/sincronizacao-caixa-pagamentos) — Webhook Pagar.me lança cash_movement automático ao pagar; receita filtrada via helper isRevenueOrder em relatórios/CRM/dashboard
- [Talheres no Checkout](mem://funcionalidades/talheres-no-checkout) — Pergunta sim/não + quantidade no checkout (delivery/pickup), configurável em 2 níveis, exibida em comprovante/KDS/tracking/WhatsApp
- [Split Pagamentos Pagar.me](mem://funcionalidades/split-pagamentos-pagarme) — Taxa padrão 1,5% no split. Guardas em buildSplit + bloqueio de checkout se onboarding != approved. Backfill aplicado em registros zerados; default da coluna agora é 1.5
- [Suporte e Feedback](mem://funcionalidades/suporte-e-feedback) — FAB admin abre tickets/NPS; painel /superadmin/atendimento com tabs
