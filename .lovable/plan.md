
Objetivo: fazer o cardápio público abrir com percepção de instantaneidade, reduzir flashes de carregamento, manter navegação estável em rede móvel e aumentar a resiliência para que praticamente todo clique resulte em cardápio visível em até ~2s em condições normais.

1. Definir meta operacional e instrumentar o fluxo do cardápio
- Medir e acompanhar no frontend os pontos críticos:
  - tempo até primeiro conteúdo visível do cardápio
  - tempo até banner/logo aparecerem
  - tempo até lista de produtos ficar interativa
  - taxa de erro de carregamento por rota `/menu/:slugOrId/*`
- Adicionar métricas e logs leves para separar:
  - falha de rede
  - restaurante inexistente/inativo
  - timeout
  - erro de query isolada (ex.: banners)
- Meta prática:
  - cardápio útil visível em <= 2s em conexão boa
  - sem tela “piscar” entre skeleton, fallback e conteúdo
  - falhas secundárias não derrubam a tela principal

2. Consolidar o carregamento crítico em um único pacote de dados
- Evoluir `usePublicMenuData` para incluir também os dados que hoje chegam depois e causam interrupções visuais, principalmente:
  - banners do cardápio
  - flags mínimas usadas logo na primeira dobra
- Assim o `PublicMenu` renderiza com um snapshot único, evitando:
  - primeiro carregar restaurante/produtos
  - depois carregar banners separadamente e mudar layout
- Onde não for viável unificar tudo, transformar dados secundários em “non-blocking”, sem mexer no topo já renderizado.

3. Eliminar flashes de loading e trocas bruscas de estado
- Manter o skeleton apenas no cold start real.
- Evitar fallback redundante entre:
  - splash inicial do `index.html`
  - `MenuSkeleton`
  - `RouteContentFallback`
- Criar transição estável:
  - splash HTML cobre bootstrap
  - skeleton do cardápio só aparece se os dados críticos ainda não chegaram
  - revisitas e mudanças leves usam cache anterior sem voltar para tela vazia
- Ajustar o `MenuLayout` e o `PublicMenu` para nunca desmontarem o conteúdo principal por causa de partes secundárias.

4. Reduzir consultas duplicadas e waterfalls nas rotas públicas
- Remover/encapsular fetches paralelos que hoje repetem dados já disponíveis:
  - checkout volta a consultar restaurante por `restaurantId`
  - carrinho busca produto novamente ao editar item
  - sugestões/upsell dependem do mesmo catálogo já carregado
- Reaproveitar o catálogo já presente em cache/contexto da rota pública para:
  - checkout
  - edição de item no carrinho
  - sugestões complementares
- Resultado: menos roundtrips, menos chance de falha em rede instável e transição mais rápida entre menu/carrinho/checkout.

5. Tornar partes secundárias verdadeiramente opcionais
- O cardápio principal não deve falhar nem parecer travado se houver problema em:
  - banners promocionais
  - tracking de clique
  - módulos auxiliares
- `PromoBannerCarousel` deve entrar como aprimoramento progressivo:
  - se carregar, ótimo
  - se falhar, o cardápio continua íntegro sem lacuna confusa
- O mesmo princípio vale para componentes acessórios como FAB, promo sheet e sugestões.

6. Otimizar o peso visual da primeira dobra
- Priorizar apenas os assets realmente críticos:
  - banner principal
  - logo
  - 1-2 imagens dos primeiros produtos em destaque
- Revisar política de imagem:
  - tamanhos responsivos mais agressivos
  - reduzir resolução inicial em mobile
  - manter lazy load abaixo da dobra
  - garantir `sizes` coerentes em todas as imagens principais
- Revisar o topo do cardápio para que a primeira dobra fique utilizável mesmo antes das imagens secundárias terminarem.

7. Melhorar a experiência em rede móvel/instável
- Aproveitar a política de rede já existente e expandi-la:
  - prefetch apenas quando a conexão permitir
  - nunca depender de prefetch para a experiência funcionar bem
- Implementar estratégia de tolerância:
  - retry controlado para queries públicas críticas
  - timeout amigável com mensagem clara e ação de recarregar
  - uso de cache anterior quando disponível
- Diferenciar UX de:
  - primeira visita sem cache
  - revisita com cache local
  - perda temporária de conexão

8. Preparar “instant reopen” para revisitas e navegação interna
- Reforçar o cache do catálogo público para que voltar do checkout, abrir carrinho ou reentrar no menu não regenere loading perceptível.
- Pré-aquecer apenas o que dá ganho real:
  - checkout
  - modal do produto
  - carrinho
- Evitar prefetch excessivo de tudo, para não piorar dados móveis nem atrasar o essencial.

9. Melhorar a robustez visual do carrinho e do checkout
- Hoje o carrinho ainda depende de busca pontual do produto ao editar item; isso adiciona latência e risco.
- A edição do item deve usar o catálogo já carregado do restaurante sempre que possível.
- O checkout deve aproveitar dados já resolvidos do menu para abrir imediatamente com:
  - tema
  - nome do restaurante
  - métodos e informações básicas
- Só consultas estritamente necessárias devem continuar isoladas.

10. Adicionar uma camada de resiliência para taxa de visualização próxima de 100%
- Criar UX de contingência para cenários em que o carregamento crítico falhe:
  - manter estado anterior em cache se existir
  - botão claro de tentar novamente
  - mensagem que não pareça “site quebrado”
- Avaliar uma estratégia offline/light cache para assets e catálogo público recente, para melhorar revisitas e absorver oscilações curtas de rede.
- O objetivo não é prometer 100% matemático, mas maximizar a disponibilidade percebida mesmo sob instabilidade real.

11. Polir a percepção de fluidez
- Reduzir mudanças bruscas de layout no topo:
  - reservar espaço fixo
  - evitar entrada tardia de blocos
  - manter navegação de categorias estável
- Garantir que pesquisa, scroll e abertura de produto não causem travadas perceptíveis com catálogos grandes.
- Se necessário, aplicar otimizações extras em listas e seções renderizadas abaixo da dobra.

12. Validação final focada em experiência real
- Testar os fluxos mais importantes:
  - abrir cardápio frio
  - revisitar cardápio
  - abrir produto
  - abrir carrinho
  - ir ao checkout e voltar
  - rede rápida
  - rede móvel mais limitada
- Confirmar:
  - sem flash entre loaders
  - sem telas vazias intermediárias
  - sem regressão no modo `/mesa`
  - sem aumento indevido de consumo de dados móveis

Arquivos principais a evoluir
- `src/hooks/usePublicMenuData.ts`
- `src/pages/MenuLayout.tsx`
- `src/pages/PublicMenu.tsx`
- `src/hooks/useMenuBanners.ts`
- `src/components/menu/PromoBannerCarousel.tsx`
- `src/components/menu/MenuSkeleton.tsx`
- `src/components/menu/ProductCard.tsx`
- `src/components/menu/CartSidebar.tsx`
- `src/pages/Checkout.tsx`
- `index.html`

Detalhes técnicos
- O projeto já tem boa base:
  - fetch paralelo do cardápio em `usePublicMenuData`
  - prefetch condicionado à rede em `network-prefetch`
  - preload do banner e prioridade alta para banner/logo
  - cache do React Query com `keepPreviousData`
- Os gargalos mais prováveis agora são:
  - carregamentos secundários separados do snapshot principal
  - refetches redundantes em checkout/carrinho
  - excesso de loaders/fallbacks em camadas diferentes
  - imagens e blocos secundários interferindo na primeira percepção de carregamento
- A meta de “2 segundos ou menos” será tratada como soma de:
  - menos requests críticos
  - payload inicial menor
  - cache e reuso melhores
  - UI sem remount/flicker
  - tratamento resiliente de falhas

Resultado esperado
```text
Abertura do cardápio
├─ Splash inicial curto e estável
├─ Primeira dobra útil aparece rápido
├─ Banner/logo sem piscar
├─ Produtos principais renderizam sem interrupção
├─ Banners/promos entram sem travar o resto
├─ Carrinho e checkout abrem sem refetch desnecessário
└─ Revisitas ficam quase instantâneas
```
