
Objetivo: transformar o painel superadministrativo em um centro de comando realmente executivo, mais organizado, mais intuitivo e mais completo, com navegação clara, visão global da operação, workflows acionáveis e módulos preparados para escalar a plataforma.

1. Reorganizar o painel como produto de “gestão global”
- Hoje o superadmin está funcional, mas ainda parece um conjunto de páginas isoladas:
  - menu lateral curto e pouco hierárquico
  - dashboard com pouca capacidade de decisão
  - telas muito tabeladas e com pouca priorização visual
- A proposta é reposicionar o painel como um cockpit operacional com 3 camadas:
  - Visão geral
  - Operação da plataforma
  - Governança e configuração global

Arquitetura sugerida
```text
Super Admin
├── Visão Geral
│   ├── Dashboard Executivo
│   ├── Alertas e Pendências
│   └── Atividade Recente
├── Operação
│   ├── Restaurantes
│   ├── Pedidos Globais
│   ├── Usuários e Acessos
│   ├── WhatsApp / Canais
│   └── Saúde da Plataforma
├── Inteligência
│   ├── Métricas e Receita
│   ├── Adoção por funcionalidade
│   ├── Conversão / retenção
│   └── Relatórios executivos
└── Governança
    ├── Documentação estratégica
    ├── Configurações globais
    ├── Auditoria / logs
    └── Perfil / sessão
```

2. Reestruturar o menu lateral para navegação por domínio
- O menu atual lista páginas, mas ainda não comunica prioridades nem fluxo.
- Nova organização recomendada:

Menu lateral sugerido
- Visão Geral
  - Dashboard
  - Central de Alertas
- Operação
  - Restaurantes
  - Pedidos
  - Usuários
  - WhatsApp
- Inteligência
  - Métricas
  - Relatórios
  - Adoção da plataforma
- Estratégia
  - Roadmap / Docs
- Conta
  - Perfil
  - Sair
  - Ir para painel do restaurante

Melhorias de UX no menu
- Separadores visuais mais claros por grupo
- Ícones consistentes por contexto
- item ativo mais forte
- badges de contagem:
  - restaurantes pendentes
  - usuários com acesso inconsistente
  - canais WhatsApp com erro
  - pedidos críticos
- seção fixa no topo com:
  - nome do ambiente
  - descrição curta do papel do superadmin
- seção fixa no rodapé com:
  - perfil
  - atalho de troca de painel
  - logout

3. Criar um Dashboard Executivo de verdade
- O dashboard atual mostra poucos números e um gráfico único.
- Ele deve virar uma página de priorização e decisão.

Blocos recomendados
- KPIs principais
  - restaurantes ativos
  - GMV/faturamento da rede
  - pedidos hoje
  - ticket médio global
  - crescimento vs período anterior
- Saúde operacional
  - restaurantes inativos
  - canais WhatsApp desconectados
  - contas com acesso inconsistente
  - restaurantes sem configuração mínima
- Top listas
  - top restaurantes por faturamento
  - top restaurantes por volume de pedidos
  - restaurantes com queda recente
- Feed de atividade
  - últimos restaurantes criados
  - últimos usuários criados
  - últimos eventos operacionais importantes
- Ações rápidas
  - novo usuário
  - revisar restaurantes pendentes
  - abrir painel de WhatsApp
  - ver pedidos com erro/cancelamento

4. Adicionar uma Central de Alertas e Pendências
- Isso é uma das maiores ausências atuais.
- O superadmin precisa enxergar o que exige atenção sem abrir várias telas.

Tipos de alerta recomendados
- restaurante criado mas não configurado
- restaurante inativo há muitos dias
- integração WhatsApp com erro
- usuário admin sem perfil/restaurante consistente
- queda abrupta de pedidos
- muitos cancelamentos em curto período
- instância preparada, mas QR não lido
- onboarding parado

Resultado esperado
- o superadmin entra e já sabe:
  - o que está saudável
  - o que está bloqueado
  - o que precisa de ação agora

5. Evoluir a tela de Restaurantes para gestão operacional real
- Hoje ela é uma tabela simples com modal de detalhes.
- Ela deve virar uma tela com visão de status, contexto e ação.

Melhorias sugeridas
- cards de resumo no topo:
  - total
  - ativos
  - inativos
  - pendentes de configuração
- busca por nome, telefone, slug
- filtros por:
  - status
  - onboarding
  - canal WhatsApp
  - atividade recente
- colunas mais úteis:
  - nome
  - status
  - data de criação
  - último pedido
  - total de pedidos
  - faturamento acumulado
  - WhatsApp
- ações rápidas:
  - ativar/desativar
  - abrir detalhes
  - abrir painel do restaurante
  - abrir WhatsApp do restaurante
- detalhe lateral/sheet em vez de modal simples, com:
  - dados cadastrais
  - status operacional
  - integrações
  - métricas resumidas
  - ações administrativas

6. Evoluir a tela de Usuários para governança de acesso
- A tela já tem ações úteis, mas ainda é muito densa e pouco estratégica.
- Ela deve comunicar claramente o estado do usuário.

Melhorias sugeridas
- cards de topo:
  - usuários totais
  - admins
  - superadmins
  - bloqueados
  - inconsistentes
- filtros:
  - role
  - status
  - primeiro acesso
  - inconsistência
- melhorias na tabela:
  - agrupar badges de papel
  - destacar inconsistência como risco
  - mostrar último acesso
  - mostrar origem do provisionamento
- ações agrupadas por menu contextual
  - tornar admin
  - bloquear/desbloquear
  - reparar acesso
  - excluir
- nova área recomendada:
  - histórico de ações administrativas sensíveis
- boa prática:
  - separar ações destrutivas das ações de rotina

7. Evoluir a tela de Pedidos Globais para monitoramento analítico
- Hoje a tela é funcional, mas básica.
- Ela deve permitir leitura operacional e comparativa.

Melhorias sugeridas
- cards no topo:
  - pedidos hoje
  - cancelados hoje
  - ticket médio
  - faturamento
- filtros mais completos:
  - período
  - restaurante
  - status
  - tipo
  - método de pagamento
- tabela com mais contexto:
  - restaurante
  - cliente
  - origem
  - SLA/tempo
  - valor
  - status
- modos de visualização:
  - tabela
  - timeline
  - ranking por restaurante
- destaque para exceções:
  - cancelados
  - atrasados
  - ticket fora do padrão

8. Transformar o módulo de WhatsApp em uma central de operações
- Essa já é a tela mais robusta, mas pode ficar muito mais clara.
- Em vez de parecer uma tela técnica longa, ela deve ser organizada em blocos de workflow.

Estrutura sugerida
- Resumo do canal
  - configurado / pendente / conectado / erro
- Preparação da instância
  - credenciais
  - validação
  - webhook
- Conexão
  - QR
  - status de sessão
  - número conectado
- Diagnóstico
  - última sincronização
  - mensagens recentes
  - erros recentes
- Auditoria
  - eventos por restaurante
  - filtros por direção/status

Melhoria forte de UX
- wizard visual por etapas:
  1. selecionar restaurante
  2. salvar credenciais
  3. validar instância
  4. gerar QR
  5. confirmar conexão
- isso reduz muito a sensação de painel “difícil”

9. Reposicionar a área de documentação e estratégia
- A tela de docs é boa como base, mas deve parecer parte de um hub estratégico.
- Melhorias:
  - separar “documentos vivos” de “roadmaps”
  - destacar prioridades
  - status visual por iniciativa
  - filtros por tema
  - cards com impacto/esforço/prioridade
- idealmente virar:
  - Estratégia & Roadmap
  - não apenas “Documentação”

10. Adicionar novas funcionalidades de alto valor
- Sugestões de expansão que fazem sentido para superadmin:

Funcionalidades novas recomendadas
- Saúde da plataforma
  - visão consolidada de integrações, falhas e indisponibilidades
- Adoção por funcionalidade
  - quantos restaurantes usam CRM, CMV, PDV, KDS, WhatsApp, cupons
- Onboarding global
  - restaurantes recém-criados e etapa atual
- Receita da plataforma
  - faturamento total da rede e evolução temporal
- Segmentação de restaurantes
  - ativos, inativos, alto volume, baixo engajamento, sem setup
- Auditoria administrativa
  - quem bloqueou, criou, reparou ou removeu acesso
- Centro de ações rápidas
  - ativar restaurante
  - reenviar setup
  - abrir contexto do restaurante
  - revisar pendências

11. Melhorar o design visual e a hierarquia
- Direção de design recomendada:
  - aparência premium e executiva
  - menos cara de “CRUD puro”
  - mais contraste entre blocos e níveis de informação
  - destaque claro para alertas, estados críticos e CTAs
- ajustes visuais:
  - hero/header por tela com contexto + ação
  - cards com títulos mais curtos e números grandes
  - menos tabela crua sem resumo
  - espaçamento mais consistente
  - usar PageHeader como padrão entre telas
  - usar grid responsivo com blocos bem agrupados
- linguagem visual:
  - “monitoramento”, “saúde”, “governança”, “pendência”, “ação necessária”
  - isso comunica melhor o papel do superadmin

12. Melhorar a arquitetura de dados do superadmin
- Hoje `useSuperAdmin.ts` já concentra muita coisa, mas o painel pode crescer além disso.
- Recomendações técnicas:
  - separar hooks por domínio:
    - `useSuperDashboard`
    - `useSuperRestaurants`
    - `useSuperUsers`
    - `useSuperOrders`
    - `useSuperWhatsAppOperations`
    - `useSuperPlatformHealth`
  - criar agregações específicas para cards e alertas
  - preparar queries para:
    - comparativos temporais
    - rankings
    - adoção por funcionalidade
    - pendências globais
- conforme necessário, complementar com queries/funções backend focadas em leitura agregada

13. Padronizar as páginas do superadmin
- Todas as telas devem seguir o mesmo padrão:
  - cabeçalho com título + descrição + ações
  - blocos de resumo no topo
  - filtros organizados em barra própria
  - conteúdo principal
  - estados vazios melhores
  - loading states mais elegantes
- Isso aumenta muito a previsibilidade e a sensação de produto maduro.

14. Fases de implementação recomendadas
- Fase 1: Fundamentos de UX e navegação
  - refatorar sidebar
  - padronizar headers
  - reorganizar IA visual das páginas
- Fase 2: Dashboard executivo + central de alertas
  - KPIs
  - pendências
  - atividade recente
  - ações rápidas
- Fase 3: Evolução das telas operacionais
  - restaurantes
  - usuários
  - pedidos
  - WhatsApp
- Fase 4: Inteligência e governança
  - adoção
  - saúde da plataforma
  - auditoria
  - roadmap/estratégia

15. Arquivos principais a evoluir
- `src/components/SuperAdminSidebar.tsx`
- `src/components/SuperAdminLayout.tsx`
- `src/pages/superadmin/SuperDashboard.tsx`
- `src/pages/superadmin/SuperRestaurants.tsx`
- `src/pages/superadmin/SuperUsers.tsx`
- `src/pages/superadmin/SuperOrders.tsx`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- `src/pages/superadmin/SuperDocs.tsx`
- `src/hooks/useSuperAdmin.ts`
- opcionalmente criar novos componentes compartilhados para:
  - KPI cards
  - alert cards
  - action center
  - empty states
  - filters bar

Resultado esperado
- O painel superadministrativo deixa de parecer apenas um conjunto de tabelas.
- A navegação fica mais clara, mais estratégica e mais orientada por contexto.
- O superadmin passa a enxergar a operação inteira com prioridade e clareza.
- O painel fica mais robusto, mais completo e mais próximo de um produto SaaS executivo.

Entregável recomendado
```text
Primeira entrega
- Nova arquitetura de navegação
- Novo dashboard executivo
- Central de alertas
- Upgrade de Restaurantes, Usuários e Pedidos
- Reorganização visual do módulo WhatsApp
- Reposicionamento de Docs para Estratégia

Segunda entrega
- Saúde da plataforma
- Adoção por funcionalidade
- Auditoria administrativa
- Inteligência executiva e comparativos
```
