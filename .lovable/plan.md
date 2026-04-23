
Objetivo: corrigir de vez o upload de imagens no onboarding e em todo o painel administrativo, removendo o bloqueio de RLS para donos de restaurante sem abrir acesso indevido ao bucket.

1. Corrigir a causa real do erro de upload
- O erro atual não é mais “restaurante não encontrado”.
- Agora o problema real é: o upload para `restaurant-assets` está batendo em RLS no `storage.objects`.
- O log mostra tentativa em `temp/{auth.uid()}/logos/...` e resposta `new row violates row-level security policy`.
- Como o componente usa `.upload(..., { upsert: true })`, o fluxo de upload exige permissões compatíveis com overwrite, não só insert.
- Além disso, as políticas atuais foram recriadas várias vezes e ficaram fragmentadas, o que aumenta a chance de conflito.

2. Reorganizar a estratégia de permissões do bucket
- Consolidar as policies do bucket `restaurant-assets` em um conjunto único e previsível para:
  - `SELECT`
  - `INSERT`
  - `UPDATE`
  - `DELETE`
- Todas devem usar a mesma função central de autorização baseada no caminho do arquivo.
- Regra de acesso:
  - `temp/{auth.uid()}/...` para onboarding
  - `users/{auth.uid()}/...` para avatar/perfil
  - `{restaurant_id}/...` para assets do restaurante já criado
- Isso garante que o dono do restaurante possa subir imagens onde precisa, sem liberar acesso a arquivos de terceiros.

3. Ajustar a função de autorização para storage
- Revisar `public.can_manage_restaurant_asset_for_user` e `public.can_manage_restaurant_asset` para confirmar que:
  - o path é validado corretamente
  - os segmentos aceitos batem com os paths reais enviados pelo frontend
  - o caso `temp/{auth.uid()}` funciona antes de existir restaurante
  - o caso `users/{auth.uid()}` funciona para avatar
  - o caso `{restaurant_id}` funciona para logo/banner/produtos/categorias/banners do painel
- Se necessário, endurecer a função para rejeitar caminhos inválidos e aceitar apenas prefixes padronizados.

4. Corrigir o contrato de upload no frontend
- Revisar `src/components/ImageUpload.tsx` para remover a dependência desnecessária de overwrite sempre ativo.
- Ajustar a lógica de upload para:
  - usar `upsert: false` por padrão em novos uploads, ou
  - expor isso como prop configurável quando overwrite for realmente necessário
- Isso reduz a exigência de permissões desnecessárias e evita falhas artificiais no primeiro upload.
- Também revisar se o componente precisa de tratamento melhor para erro de RLS, com mensagem clara e não genérica.

5. Validar todos os destinos de upload do painel
- Revisar todos os usos de `ImageUpload` para garantir que cada tela envie o prefixo correto:
  - `src/components/admin/Onboarding.tsx` -> `temp/{auth.uid()}`
  - `src/pages/admin/Profile.tsx` -> `users/{auth.uid()}`
  - `src/pages/admin/Restaurant.tsx` -> restaurante atual
  - `src/components/admin/ProductDialog.tsx` -> restaurante atual
  - `src/components/admin/CategoryDialog.tsx` -> restaurante atual
  - `src/components/admin/MenuBannerDialog.tsx` -> restaurante atual
- O objetivo é evitar qualquer campo do admin tentando salvar em caminho incompatível com a policy.

6. Restaurar leitura compatível com uploads com overwrite
- Adicionar policy de `SELECT` em `storage.objects` para usuários autenticados somente sobre os próprios paths autorizados.
- Isso é importante porque uploads com overwrite e certas verificações internas do storage podem exigir leitura do objeto.
- A policy não deve reabrir listagem global do bucket; deve continuar restrita ao mesmo critério path-based da função central.

7. Padronizar as migrations de storage
- Criar uma nova migration limpa que:
  - remova policies antigas e duplicadas do bucket
  - recrie apenas as policies finais corretas
  - preserve o bucket público para exibição por URL pública
  - mantenha toda a lógica de autorização no schema `public`, não no `storage`
- Isso evita depender de migrações anteriores parcialmente conflitantes.

8. Revisar mensagens de erro da UI
- Em `ImageUpload.tsx`, trocar mensagens vagas por mensagens funcionais:
  - erro de sessão
  - erro de permissão de upload
  - erro real do arquivo
- No onboarding, não deve mais aparecer nada relacionado a “recarregue a página para identificar restaurante” nesse cenário.

9. Validar o fluxo completo depois da correção
- Testes obrigatórios:
  - onboarding etapa 2: upload de logo
  - onboarding etapa 2: upload de banner
  - perfil: upload de avatar
  - restaurante: upload de logo e banner
  - categoria: upload de imagem
  - produto: upload de imagem
  - banner promocional: upload de imagem
- Validar tanto primeiro upload quanto substituição de imagem já existente.

10. Arquivos principais para revisar
- `src/components/ImageUpload.tsx`
- `src/components/admin/Onboarding.tsx`
- `src/pages/admin/Profile.tsx`
- `src/pages/admin/Restaurant.tsx`
- `src/components/admin/ProductDialog.tsx`
- `src/components/admin/CategoryDialog.tsx`
- `src/components/admin/MenuBannerDialog.tsx`
- nova migration em `supabase/migrations/`

Detalhes técnicos
- O indício mais forte da falha atual é o uso de `.upload(..., { upsert: true })` junto com ausência de policy de leitura restrita para os próprios objetos.
- A documentação do storage exige permissões adicionais para overwrite/upsert.
- As policies atuais também passaram por várias recriações, então a correção precisa ser consolidada, não incremental/confusa.
- A regra final deve continuar multi-tenant: cada usuário autenticado só manipula arquivos do próprio onboarding, do próprio perfil e do próprio restaurante.

Resultado esperado
- O dono do restaurante conseguirá subir imagens em todo o painel administrativo.
- O onboarding permitirá upload de logo e banner sem erro de RLS.
- Avatar, produtos, categorias, banners e imagens do restaurante funcionarão com a mesma regra consistente.
- O bucket continuará seguro, sem expor gravação entre restaurantes diferentes.
