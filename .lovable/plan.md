

## Configurar CORS restrito nas Edge Functions

### O que muda

Hoje todas as 4 Edge Functions aceitam requisições de **qualquer origem** (`*`). Vamos restringir para aceitar apenas os domínios da sua aplicação.

### Domínios permitidos

| Domínio | Motivo |
|---|---|
| `https://tasty-tables-now.lovable.app` | Domínio publicado |
| `https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app` | Preview do Lovable |
| `http://localhost:8080` | Desenvolvimento local |

### Alterações

**Criar arquivo compartilhado de CORS** — como Edge Functions não suportam imports entre pastas, vamos criar uma função helper inline em cada arquivo.

**4 Edge Functions a alterar:**
1. `supabase/functions/admin-users/index.ts`
2. `supabase/functions/search-orders-by-phone/index.ts`
3. `supabase/functions/verify-waiter-code/index.ts`
4. `supabase/functions/generate-description/index.ts`

Em cada uma, substituir o `corsHeaders` estático por uma função que:
1. Lê o header `Origin` da requisição
2. Verifica se está na lista de domínios permitidos
3. Se sim, retorna `Access-Control-Allow-Origin` com aquele domínio
4. Se não, retorna sem o header (o navegador bloqueia a resposta)

```typescript
const ALLOWED_ORIGINS = [
  "https://tasty-tables-now.lovable.app",
  "https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app",
  "http://localhost:8080",
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, ...",
  };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
```

### Impacto

- **Usuários do cardápio público**: continuam funcionando normalmente (acessam pelo domínio permitido)
- **Admin**: continua funcionando
- **Sites de terceiros**: não conseguem mais chamar suas Edge Functions via navegador
- **Chamadas servidor-a-servidor** (curl, bots): continuam possíveis — CORS é apenas proteção de navegador

