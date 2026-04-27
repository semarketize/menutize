## Problema

Ao navegar entre abas no CRM (`/admin/crm`), a página fica "piscando" e a aba não troca. A causa é um **loop bidirecional** entre dois `useEffect` em `src/pages/admin/CRM.tsx`:

- **Effect A** (linha 65-75): quando `tab` muda → escreve na URL via `setSearchParams`
- **Effect B** (linha 79-82): quando `searchParams` muda → escreve em `tab` via `setTab`

Como ambos rodam após cada render, e o Effect A ainda faz `next.delete("phone")`, qualquer alteração em `searchParams` (inclusive disparada por outro effect na linha 87-96 que chama `setSearchParams({}, { replace: true })`) provoca uma cascata de re-renders, deixando a UI presa.

## Solução

Eliminar o estado local `tab` e usar a **URL como única fonte de verdade**, exatamente como o componente `HubTabs` (já existente em `src/components/admin/HubTabs.tsx`) faz para outros hubs do admin.

### Mudanças em `src/pages/admin/CRM.tsx`

1. **Remover** o `useState` para `tab` (linha 56) e os dois `useEffect` de sincronização (linhas 65-82).
2. **Derivar** o valor da aba diretamente de `searchParams.get("tab") || "customers"` em cada render.
3. **Criar** um handler `handleTabChange(value: string)` que atualiza apenas a URL (com `replace: true`), removendo `tab` quando volta para o default `customers` e limpando `phone` quando sai de `conversations`.
4. **Passar** esse handler como `onValueChange` do `<Tabs>` (linha 144).
5. **Ajustar** o handler do card de segmento (linha 316) para chamar `handleTabChange("customers")` em vez de `setTab("customers")`.
6. **Manter** o effect de auto-seleção de cliente por `phone` (linhas 87-96) intacto, pois ele já depende corretamente da URL.
7. **Manter** o cálculo de `conversationPhone` (linhas 59-62), mas convertê-lo em um valor derivado (`useMemo`) ou simplesmente computado em cada render, já que não é mais necessário estado local.

### Por que isso resolve

- Sem estado local duplicado, não há loop possível.
- O `Tabs` do Radix lê o `value` controlado direto do `searchParams`, então mudar de aba é uma única operação síncrona (clique → `setSearchParams` → re-render → nova aba ativa).
- O padrão fica consistente com `HubTabs.tsx` usado nos hubs `/admin/pedidos` e `/admin/caixa`, onde a navegação por abas funciona sem flicker.

## Validação

Após a correção, vou verificar visualmente que:
- Trocar entre as 8 abas (Clientes, Conversas, RFV, Segmentos, Campanhas, Automações, Templates, Insights) é instantâneo, sem piscar.
- Deep-links funcionam: `/admin/crm?tab=conversations&phone=+5511...` abre a aba certa com o telefone selecionado.
- Clicar num card de segmento ainda navega corretamente para a aba "Clientes" com o filtro aplicado.
- Botão "voltar" do navegador alterna entre as abas visitadas.

## Arquivos afetados

- `src/pages/admin/CRM.tsx` — única edição.

Nenhuma migração de banco, edge function ou outro arquivo é necessária.