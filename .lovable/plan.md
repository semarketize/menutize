
Objetivo: eliminar a tela de carregamento em tela cheia durante navegação interna entre páginas do admin, superadmin e cardápio, tornando a transição fluida, previsível e sem “flash” da logo a cada clique.

1. Remover a causa principal do “flash” global
- O problema hoje vem do `Suspense` global em `src/App.tsx`, que envolve toda a árvore de rotas com fallback em `LoadingScreen`.
- Sempre que uma rota lazy ainda não está carregada, o app inteiro cai nesse fallback de tela cheia.
- Vou reorganizar isso para que:
  - o fallback global fique apenas para bootstrap inicial do app;
  - cada área tenha seu próprio fallback local e discreto;
  - navegação entre páginas internas não esconda layout, sidebar e header.

2. Separar “loading inicial” de “troca de página”
- Hoje o mesmo `LoadingScreen` está sendo usado para situações muito diferentes:
  - inicialização da sessão/autorização;
  - resolução de acesso;
  - carregamento de chunks de páginas;
  - loading de dados.
- Vou separar esses estados em camadas:
  - `LoadingScreen`: só para entrada inicial real, autenticação inicial e transições críticas;
  - `RouteContentFallback`: fallback leve para conteúdo interno;
  - skeletons/placeholder por página para dados, sem bloquear toda a tela.

3. Tornar o admin persistente durante a navegação
- Em `src/App.tsx`, as rotas filhas do `/admin` deixarão de depender do fallback global.
- A navegação interna do admin passará a manter:
  - sidebar fixa;
  - header fixo;
  - conteúdo anterior ou fallback leve apenas na área do `Outlet`.
- Em `src/components/AdminLayout.tsx`, o `Outlet` será encapsulado com um fallback local de conteúdo, evitando o splash screen da Menutize ao trocar de aba.

4. Aplicar a mesma estratégia ao superadmin
- Em `src/components/SuperAdminLayout.tsx`, a troca entre páginas também será local ao conteúdo.
- O shell do superadmin continuará renderizado enquanto a próxima tela carrega.
- Isso mantém sensação de continuidade e reduz percepção de travamento.

5. Melhorar a navegação do cardápio público
- O cardápio já possui um fallback mais leve em parte das rotas, mas ainda há espaço para eliminar flashes desnecessários.
- Vou revisar:
  - `src/App.tsx`
  - `src/pages/MenuLayout.tsx`
  - `src/pages/PublicMenu.tsx`
- A meta é:
  - manter o layout do cardápio visível;
  - evitar retorno ao loading de tela cheia em trocas internas;
  - reutilizar cache e placeholders já existentes.

6. Pré-carregar páginas mais acessadas
- Para reduzir ainda mais o risco de fallback na primeira navegação, vou adicionar pré-carregamento estratégico de páginas frequentes.
- Prioridade:
  - admin: dashboard, pedidos, produtos, configurações, relatórios;
  - superadmin: dashboard, alertas, restaurantes, usuários, saúde;
  - cardápio: checkout e modal de produto.
- O prefetch será feito sem prejudicar o carregamento inicial, usando abordagem ociosa/progressiva.

7. Padronizar fallbacks visuais por contexto
- Vou criar um padrão de UX para carregamento:
  - full-screen apenas para bootstrap/autenticação;
  - painel interno: skeleton leve ou shimmer no conteúdo;
  - lista/tabela: placeholder da própria página;
  - cardápio: skeleton contextual, sem apagar o shell.
- Isso evita a sensação de “reinício” a cada clique.

8. Reduzir remounts e navegações desnecessárias
- Vou revisar os pontos que podem forçar re-render ou redirecionamento desnecessário:
  - `src/pages/Index.tsx`
  - `src/components/AdminLayout.tsx`
  - `src/components/SuperAdminLayout.tsx`
  - `src/contexts/AuthContext.tsx`
- A meta é garantir que:
  - checagens de acesso não reativem loading visual sem necessidade;
  - a navegação entre rotas internas não pareça logout/login;
  - o shell da aplicação permaneça montado.

9. Introduzir um fallback de conteúdo reutilizável
- Vou criar um componente reutilizável para transições internas, algo como:
  - barra/skeleton de conteúdo;
  - loading discreto sem logo grande;
  - opcionalmente preservando altura da página.
- Ele será usado nas áreas admin e superadmin para manter consistência visual.

10. Ajustar a arquitetura de rotas para UX de SaaS
- O objetivo final é que o sistema funcione como um painel profissional:
  - clique no menu lateral = troca suave de conteúdo;
  - sem tela branca;
  - sem logo reaparecendo;
  - sem sensação de recarregamento completo.
- Isso deixará a navegação mais próxima de um produto desktop/web app maduro.

Arquivos principais a revisar
- `src/App.tsx`
- `src/components/AdminLayout.tsx`
- `src/components/SuperAdminLayout.tsx`
- `src/components/LoadingScreen.tsx`
- `src/pages/MenuLayout.tsx`
- `src/pages/PublicMenu.tsx`
- `src/pages/Index.tsx`
- `src/contexts/AuthContext.tsx`

Entregáveis
1. Navegação interna do admin sem splash screen global.
2. Navegação interna do superadmin sem splash screen global.
3. Cardápio com transições mais suaves e menos interrupção visual.
4. Fallbacks contextuais e discretos por área.
5. Estratégia de prefetch para páginas críticas.

Resultado esperado
- Trocar de “Pedidos” para “Produtos”, “Configurações”, “Relatórios” ou qualquer outra aba deixa de mostrar a tela cheia com a logo.
- O layout permanece estável e apenas o conteúdo interno muda.
- A percepção de velocidade melhora bastante mesmo quando algum chunk ainda precisa carregar.
- A experiência deixa de ser irritante e passa a ser fluida, contínua e agradável.

Detalhes técnicos
```text
Problema atual
App inteiro
└── Suspense global
    └── Routes
        └── rota lazy ainda não carregada
            => fallback = LoadingScreen full-screen

Arquitetura proposta
App
├── bootstrap/auth fallback global (somente quando realmente necessário)
└── Routes
    ├── /admin
    │   └── AdminLayout persistente
    │       └── Suspense local no Outlet
    │           └── fallback leve de conteúdo
    ├── /superadmin
    │   └── SuperAdminLayout persistente
    │       └── Suspense local no Outlet
    │           └── fallback leve de conteúdo
    └── /menu
        └── shell persistente + fallback contextual

Princípios
- manter shell montado;
- mover suspense para perto do conteúdo;
- evitar full-screen loading em navegação interna;
- usar prefetch nas rotas mais prováveis.
```
