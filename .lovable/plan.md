

## Diagnóstico — varredura de bugs e inconsistências

Mapeei o código inteiro buscando race conditions, queries frágeis, vazamentos, UX inconsistente e dead code. Achados reais e impactantes (não cosmético):

### 🔴 Críticos (quebram silenciosamente / risco real)

**1. `useRestaurant` ainda usa `manually_closed` / `manually_opened` mas o campo foi removido da UI**
A mutation `toggleManualClose` continua escrevendo nesses dois campos no banco. Se `manually_opened=true` ficou setado de uma sessão antiga, o cardápio público mostra "Aberto" mesmo fora do horário (e vice-versa). O AdminSidebar e o PublicMenu leem isso. → Hoje, o botão de "abrir/fechar" no sidebar pode prender o restaurante num estado inconsistente.

**2. `.single()` em vez de `.maybeSingle()` espalhado em queries que podem não retornar linha** — explode com erro PGRST116 visível pro usuário em casos legítimos:
- `Profile.tsx` (perfil novo sem linha em `profiles`)
- `OrderTracking.tsx` (pedido recém criado, driver_id já setado mas driver excluído)
- `ReviewPage.tsx`
- `CartSidebar.tsx` (produto deletado depois de adicionado ao carrinho — quebra edição)
- `OrderNotificationContext.tsx` (pedido apagado entre INSERT e fetch)
- `Checkout.tsx` (restaurante desativado durante a sessão)

**3. `OrderNotificationContext` rebroadcaster — re-subscribe constante**
As deps incluem `printOrder` (função recriada a cada render do `ThermalPrinterProvider`). Resultado: o canal realtime é desmontado/remontado várias vezes por minuto enquanto o painel admin fica aberto → consumo de quota Realtime, possíveis pedidos perdidos no instante da troca. Precisa estabilizar `printOrder` com `useCallback` ref-stable ou tirar do deps.

**4. Cardápio público busca pedidos anteriores via cliente sem RLS específica**
`Checkout.tsx` linha 206: `select` direto na tabela `orders` filtrando por telefone — qualquer cliente autenticado/anon vê pedidos de outros clientes (RLS de `orders` tem `Public can view orders` USING `true`). Já existe edge function `search-orders-by-phone` para isso. **Mesma porta também no `MyOrders.tsx`** (busca direta `.in("id", ids)`). Não é catastrófico porque precisa adivinhar UUID, mas o auto-fill do checkout vaza nome/endereço de quem digitar telefone alheio.

**5. `AdminLayout.routeTitles` desatualizado**
Faltam: `/admin/kds`, `/admin/cmv`, `/admin/crm`, `/admin/fiado`, `/admin/drivers`, `/admin/pos`, `/admin/cash-register`. Em todas essas, o header mostra genérico "Painel Administrativo" — feio e amadador.

### 🟡 Importantes (UX degradada / inconsistência visível)

**6. `routeTitles` vs `mobileNavItems` mobile** — barra inferior tem só 4 itens fixos (Dashboard, Pedidos, Produtos, Config). Itens críticos diários (KDS, PDV) só acessíveis via menu hamburger. Escopo desse loop: ajustar pra 5 fixos com KDS.

**7. `ResetPassword` — race condition no checking**
Usa `setTimeout(3000)` + `onAuthStateChange`. Se Supabase responder rápido, mostra "Verificando..." por 3s sem necessidade. Trocar pra resolver no primeiro evento ou check do hash imediato.

**8. `key={index/idx}` em listas mutáveis** — 28 arquivos. Maioria é skeleton (ok), mas em `Orders.tsx` linhas 181 e 943 (items do pedido) e `OrderTracking.tsx` 491, `TableAccount.tsx` 118 são items reais que se reordenarem perdem estado. Trocar pra chave estável onde possível.

**9. `PublicMenu` — `setOrderType` como dep do useEffect**
Linha 60-65: `setOrderType` vem do CartContext sem `useCallback` estável (já está com useCallback ✅), mas o efeito ainda depende de `restaurant` inteiro. Trocar pra `restaurant?.delivery_mode`.

**10. Cartão da página inicial `/` (rota Index)** — link "Painel Admin" leva pra `/admin` mesmo sem login. Quem não está logado vai ver flash do AdminLayout antes de redirecionar pra `/auth`. Trocar pro link condicional ou pra `/auth`.

**11. `lookupByPhone` no Checkout dispara em todo digit ≥10** — sem debounce real (debounce existe mas `lastLookedUpPhone` impede re-lookup do mesmo número, ok). Porém faz `select` na tabela `orders` direta — caí no item 4 acima. Trocar pra usar a edge function existente.

**12. `abandoned_carts` insert duplica** — `abandonedCartSaved.current` é por mount; se o usuário recarrega o checkout ou volta-avança, insere de novo. Sem unique key. Não quebra mas polui CRM.

**13. `Auth.tsx` — redireciona pra `/admin` mas usa `replace` enquanto loading é true em alguns casos** — o `if (loading) return` lá em cima cobre, mas o `useEffect` ainda dispara `navigate` quando volta de `/admin` se `loading` flickerar.

### 🟢 Pequenos (polimento)

**14. `WhatsApp number 5575992794737` hardcoded** no Auth.tsx — ok mas merece config.
**15. `MenuLayout` tem helper `resolveInitialOrderType` que só retorna o input — dead code.**
**16. `Checkout` usa `(restaurant as any).scheduling_config` — type cast desnecessário, types do Supabase já têm.**
**17. `playNotificationSound` em `OrderNotificationContext` cria `AudioContext` novo a cada beep** — Chrome reclama de "AudioContext is not allowed to start" se usuário não interagiu ainda. Reusar instância única.
**18. `index.html` `<title>` "Menutize"** sem descrição localizada do tipo "Cardápio Digital" — SEO/share preview meh.
**19. `Orders.tsx` linha 19** — import único com 30+ ícones de lucide → bundle desnecessário. Tree-shake já cuida, mas dá pra reduzir.

## Plano de correção (escopo deste loop)

Foco no que de fato afeta usuário final. Cosméticos ficam pra depois.

### 1. Limpar `manually_closed`/`manually_opened` (memória de bug morto)
- Remover `toggleManualClose` do `useRestaurant`.
- Substituir o switch do `AdminSidebar` por um indicador read-only de status (calculado por `working_hours`). Quem quer fechar manual edita horário em Configurações.
- Trigger SQL **opcional** depois — por ora deixar campos no DB intactos; o `restaurant-hours.ts` já lê `manually_closed/manually_opened`, então mantenho a leitura como override apenas se vier `true` por dado legado.

### 2. Trocar `.single()` por `.maybeSingle()` nos 6 lugares listados + tratar `null`
Cada caller passa a mostrar fallback ("Pedido não encontrado", "Restaurante indisponível", etc.) em vez de jogar exceção pro toast.

### 3. Estabilizar `OrderNotificationContext`
- Remover `printOrder`, `isConnected`, `autoPrint` das deps do useEffect de subscribe.
- Acessá-los via ref atualizada por outro effect leve.
- Resultado: 1 canal realtime estável durante toda a sessão admin.

### 4. Plugar `Checkout` e `MyOrders` na edge function `search-orders-by-phone`
- `Checkout.lookupByPhone` → invoke da function (já existe e tem CORS/RLS controlados).
- `MyOrders` `localOrders` → manter direto por `id` (são UUIDs do próprio device, ok).

### 5. Atualizar `AdminLayout.routeTitles` com TODAS as rotas existentes + ajustar mobile bottom nav
- Adicionar: KDS, CMV, CRM, Fiado, Entregadores, PDV, Operadores.
- Mobile nav: substituir "Config" por "KDS" + manter Config no menu lateral (via SidebarTrigger). Ou: 5 itens — Dashboard, Pedidos, KDS, Produtos, Mais (que abre sidebar).

### 6. Quick-wins
- `Index.tsx`: o botão "Painel Admin" leva pra `/auth` se não logado, `/admin` se sim.
- `MenuLayout`: remover helper morto `resolveInitialOrderType`.
- `PublicMenu`: ajustar dep do useEffect pra `restaurant?.delivery_mode`.
- `playNotificationSound`: reusar AudioContext único módulo-level.
- `key={index}` nos itens de pedido (Orders.tsx, OrderTracking.tsx, TableAccount.tsx) → trocar pra `key={item.productId + idx}` quando `productId` existir.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/hooks/useRestaurant.ts` | Remover `toggleManualClose` mutation e exports relacionados |
| `src/components/AdminSidebar.tsx` | Trocar Switch por indicador de status read-only |
| `src/pages/admin/Profile.tsx` | `.maybeSingle()` + tratar null |
| `src/pages/OrderTracking.tsx` | `.maybeSingle()` em restaurant + driver + order |
| `src/pages/ReviewPage.tsx` | `.maybeSingle()` |
| `src/components/menu/CartSidebar.tsx` | `.maybeSingle()` + toast se produto sumiu |
| `src/contexts/OrderNotificationContext.tsx` | Refs pra `printOrder/autoPrint/isConnected`, deps mínimas, audio reutilizado, `.maybeSingle()` |
| `src/pages/Checkout.tsx` | `lookupByPhone` via edge function + `.maybeSingle()` no restaurant |
| `src/components/AdminLayout.tsx` | `routeTitles` completo + mobile nav com KDS |
| `src/pages/Index.tsx` | Link condicional auth/admin |
| `src/pages/MenuLayout.tsx` | Remover helper morto |
| `src/pages/PublicMenu.tsx` | Dep precisa do useEffect |
| `src/pages/admin/Orders.tsx` | Keys estáveis em items |
| `src/pages/ResetPassword.tsx` | Resolver checking imediato sem timeout fixo |

## O que NÃO muda
- Schema do banco (zero migration).
- RLS, edge functions, auth, super admin, pagamentos.
- Cardápio público (visual), checkout layout, fluxo de pedido.
- Drivers detail sheet, CMV, KDS (já funcionando).

## Fora deste loop (sugestões pós-implementação)
- Migration removendo `manually_closed/manually_opened` da tabela `restaurants` depois de validar 7 dias.
- RLS mais estrita em `orders` (hoje `Public can view orders` USING `true`).
- Refator dos `: any` espalhados (696 hits) → tipagem real.
- Internacionalização das strings hardcoded.

## Testes pós-implementação
1. Admin: trocar entre Dashboard / KDS / CMV / CRM / PDV — header mostra título certo em cada uma.
2. Admin mobile: bottom nav mostra KDS clicável.
3. Login → logout → tentar `/admin` → redireciona pra `/auth` sem flash.
4. Cardápio público: digitar telefone com pedido anterior — auto-fill funciona via edge function.
5. Página `/` deslogado → botão leva pra `/auth`; logado como admin → leva pra `/admin`.
6. Abrir admin e deixar 5 min aberto — confirmar (DevTools → WS) que canal realtime de orders fica único e estável.
7. Order Tracking de pedido inexistente → mostra "Pedido não encontrado", sem erro vermelho no console.
8. Reset password com link válido — não fica 3s em "Verificando".

