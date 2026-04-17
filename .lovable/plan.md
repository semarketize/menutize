

## Corrigir RLS de upload de imagens (todos os tipos)

### Causa raiz
A política RLS do bucket `restaurant-assets` exige que **o primeiro segmento do path seja o UUID do restaurante do usuário logado**:

```sql
-- INSERT/UPDATE/DELETE policies:
WITH CHECK (storage.foldername(name)[1] IN (
  SELECT id::text FROM restaurants WHERE owner_id = auth.uid()
))
```

Mas o componente `ImageUpload` está enviando arquivos como `products/abc.webp`, `logos/abc.webp`, `categories/abc.webp`, etc. — **sem o UUID do restaurante na frente**. Resultado: todos os uploads novos batem em `403 — new row violates row-level security policy`.

Os 3 arquivos antigos que existem com path `<restaurantId>/...` foram salvos por outro caminho (provavelmente código já corrigido em outros pontos ou inserts manuais). Os novos uploads via UI quebram.

### Solução

**Mudança única e centralizada no `ImageUpload.tsx`:**

1. Receber o `restaurantId` do contexto (`useRestaurant()`) automaticamente — sem mudar nenhum dos 7+ pontos de uso.
2. Construir o path como `<restaurantId>/<folder>/<timestamp>-<rand>.<ext>`.
3. Se não houver `restaurantId` (caso raro: tela de Profile/avatar do usuário, que não pertence a restaurante nenhum), **continuar suportando** — usar uma policy especial ou um bucket separado.

### Casos especiais identificados

- **Profile (avatar do usuário)** — `src/pages/admin/Profile.tsx`: o avatar é do **usuário**, não do restaurante. Vai dar 403 porque não há `restaurantId` adequado.
  - **Decisão:** salvar avatar dentro do path do restaurante atual do usuário também (`<restaurantId>/avatars/...`). Faz sentido pois 1 user = 1 restaurante neste sistema, e a policy permite. Sem mudar bucket nem policy.

- **Onboarding** — usuário ainda não tem `restaurantId` quando está criando o primeiro restaurante.
  - **Verificar:** se o restaurante já foi criado antes do upload (fluxo atual) — caso sim, usar o id existente. Se o upload precisa rolar antes do restaurante existir, criar o restaurante primeiro com placeholder e depois fazer upload (precisa olhar o fluxo).

### Arquivos a modificar

**Modificado:**
- `src/components/ImageUpload.tsx` — usar `useRestaurant()` para prefixar o path com `<restaurantId>/`. Sem novas props necessárias para os callers.

**Sem mudanças:**
- Nenhum dos 7 componentes que usam `ImageUpload` precisa mudar (API se mantém compatível).
- RLS do storage permanece como está (já é a correta e segura).
- Não migra arquivos antigos — eles continuam acessíveis via SELECT público (`Anyone can view restaurant assets`).

### Limpeza opcional (não bloqueante)
- Os arquivos antigos órfãos em `logos/`, `banners/`, `products/`, `option-images/` (5 arquivos) continuam servindo via URL pública. Não removo nada para evitar quebrar imagens já cadastradas no banco.

### Validação após fix
- Upload de logo e banner em **Restaurante**.
- Upload de imagem em **Categoria**.
- Upload de imagem em **Produto** (principal + adicionais/opções).
- Upload de banner em **Marketing → Banners**.
- Upload de avatar em **Perfil**.
- Verificar que imagens antigas continuam aparecendo.

