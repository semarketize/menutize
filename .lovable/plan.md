
Objetivo: remover o bloqueio artificial do upload no onboarding e fazer logo/banner funcionarem antes do restaurante existir no banco, sem exigir refresh nem criação prévia manual do restaurante.

1. Corrigir a causa raiz do erro
- O erro vem de `src/components/ImageUpload.tsx`.
- Hoje o componente sempre chama `useRestaurant()` e exige `restaurant.id` para montar o caminho do arquivo no storage.
- Isso funciona no painel normal, mas falha no onboarding:
  - na etapa 2 o restaurante ainda não foi salvo
  - portanto `restaurant` é `null`
  - o componente bloqueia o upload com “Não foi possível identificar seu restaurante”
- O problema não é o upload em si; é a dependência errada de um restaurante já existente.

2. Separar o conceito de “destino do arquivo” do hook `useRestaurant`
- Refatorar `ImageUpload` para não depender obrigatoriamente de `useRestaurant()`.
- O componente deve aceitar uma forma explícita de definir o prefixo/path do arquivo, por exemplo:
  - `pathPrefix`
  - ou `entityId`
  - ou `buildPath(file)`
- Regra:
  - se o componente receber um destino explícito, usa esse destino
  - se não receber, aí sim pode cair no comportamento atual para telas já existentes
- Isso evita que o componente quebre em fluxos onde o restaurante ainda não existe.

3. Adaptar o onboarding para fluxo em duas fases
- Revisar `src/components/admin/Onboarding.tsx`.
- O onboarding precisa suportar uploads antes da criação do restaurante.
- Estrutura recomendada:
  - na etapa 2, salvar os arquivos em um prefixo temporário por usuário, por exemplo `temp/{auth.uid()}/logos/...` e `temp/{auth.uid()}/banners/...`
  - armazenar as URLs retornadas no estado local do formulário (`logo_url`, `banner_url`)
  - na finalização do onboarding, criar o restaurante já com essas URLs
- Assim o usuário consegue subir as imagens normalmente sem depender de um `restaurant.id` ainda inexistente.

4. Manter compatibilidade com o restante do admin
- Telas como `src/pages/admin/Restaurant.tsx`, `Profile.tsx`, `ProductDialog.tsx`, `CategoryDialog.tsx`, `MenuBannerDialog.tsx` já usam `ImageUpload`.
- Essas telas não devem quebrar.
- O componente deve continuar funcionando no modo atual quando já existe entidade persistida.
- Para `Restaurant.tsx`, ele pode continuar usando o restaurante atual.
- Para onboarding, ele passa a usar prefixo temporário explícito.

5. Corrigir o caso do avatar/perfil
- `src/pages/admin/Profile.tsx` também usa `ImageUpload`, mas avatar não pertence ao restaurante.
- Hoje isso indica outro acoplamento incorreto: avatar pessoal não deveria depender do `restaurant.id`.
- Aproveitar a refatoração para esse caso também:
  - avatar deve subir para um prefixo de usuário, por exemplo `users/{auth.uid()}/avatars/...`
- Isso elimina outra fonte potencial de erro silencioso.

6. Rever a política de storage para suportar o novo fluxo
- As políticas atuais do bucket `restaurant-assets` foram endurecidas para aceitar caminhos cujo primeiro segmento seja um `restaurant_id` pertencente ao usuário.
- Isso é incompatível com onboarding sem restaurante criado.
- Será necessário ajustar as regras do bucket para permitir também caminhos temporários controlados, por exemplo:
  - `temp/{auth.uid()}/...`
  - e caminhos pessoais como `users/{auth.uid()}/...`
- Mantendo segurança:
  - usuário autenticado só pode inserir/atualizar/deletar arquivos cujo segundo segmento seja o próprio `auth.uid()`
  - e continua podendo operar em `restaurant_id` que pertença a ele
- Isso precisa ser feito por migration, preservando o isolamento multi-tenant.

7. Garantir segurança e não abrir acesso amplo
- A mudança não deve tornar o bucket “livre”.
- Regras seguras:
  - leitura pública continua apenas para exibição de assets
  - escrita só para autenticados
  - escrita restrita a:
    - `restaurants/{restaurant_id pertencente ao auth.uid()}`
    - `temp/{auth.uid()}`
    - `users/{auth.uid()}`
- Se o bucket atual continuar sendo usado, a policy deve validar o caminho com precisão.
- Alternativamente, pode-se padronizar melhor os prefixes sem mudar bucket, mas sem afrouxar RLS.

8. Melhorar a UX do onboarding
- Na etapa 2, o upload deve funcionar imediatamente, sem toast de erro técnico.
- Se houver falha real de upload:
  - exibir mensagem de erro do upload
  - não mandar “recarregue a página” quando o problema não for carregamento do restaurante
- Também vale desabilitar apenas durante upload real, não por ausência de restaurante.

9. Revisar o warning de refs no console
- Há warnings de `Function components cannot be given refs` envolvendo `Onboarding` e `ImageUpload`.
- Isso sugere incompatibilidade com wrappers usados por Radix/Shadcn/form controls.
- Revisar `ImageUpload` para garantir que:
  - ele não esteja recebendo `ref` implicitamente por `asChild`/Slot/Form wrappers sem suporte
  - se necessário, converter `ImageUpload` para `forwardRef`
- Esse warning não parece ser a causa principal do bloqueio do upload, mas deve ser corrigido para evitar comportamento estranho na UI.

10. Validar o fluxo completo após a refatoração
- Cenários a testar:
  - admin novo entra no onboarding
  - vai para etapa 2 sem restaurante criado
  - consegue enviar logo
  - consegue enviar banner
  - finaliza onboarding
  - restaurante é criado com `logo_url` e `banner_url`
  - ao voltar em `/admin/restaurant`, as imagens continuam visíveis
  - avatar em `/admin/profile` continua funcionando
  - uploads de produtos/categorias continuam funcionando
- Também validar refresh durante onboarding para garantir que não apareça a mensagem errada.

11. Arquivos principais para ajustar
- `src/components/ImageUpload.tsx`
- `src/components/admin/Onboarding.tsx`
- `src/pages/admin/Profile.tsx`
- `src/pages/admin/Restaurant.tsx` (apenas para manter compatibilidade, se necessário)
- migration nova em `supabase/migrations/` para ajustar policies do bucket `restaurant-assets`

Resultado esperado
- O upload de logo e banner no onboarding passa a funcionar normalmente já na etapa 2.
- O sistema deixa de exigir um restaurante previamente criado para enviar imagens.
- O erro “Não foi possível identificar seu restaurante” deixa de aparecer nesse fluxo.
- O componente de upload fica corretamente desacoplado e reutilizável para onboarding, perfil e painel admin.
