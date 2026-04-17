

O usuário quer reintroduzir o controle manual de abrir/fechar o restaurante, mas de forma que **conviva bem** com os horários automáticos (`working_hours`). Antes a gente removeu porque tinha bug + UI confusa. Agora a ideia é trazer de volta com semântica clara.

## Diagnóstico

Os campos `manually_closed` e `manually_opened` ainda existem no banco (tabela `restaurants`), só estão sendo ignorados no front. Não precisa migration. Só recolocar a UI + voltar a passar os campos pra função `isRestaurantOpen` (que já trata os 3 cenários: manual fechado > manual aberto > horário automático).

## Proposta — 3 estados num único controle

Em vez de 2 switches confusos ("manualmente fechado" + "manualmente aberto"), um seletor único com **3 opções claras** na aba **Configurações → Horários** (topo do card):

| Estado | Comportamento |
|---|---|
| **Automático** (padrão) | Segue 100% os `working_hours` configurados |
| **Forçar aberto** | Aceita pedidos mesmo fora do horário |
| **Forçar fechado** | Bloqueia pedidos mesmo dentro do horário |

Visual: card destacado no topo dos horários, com badge de status atual ("Aberto agora" / "Fechado agora") e 3 botões pill. Mudança é instantânea (mutation otimista) — sem precisar clicar em "Salvar".

## Implementação (mudanças mínimas)

### 1. `src/pages/admin/Restaurant.tsx` — aba "Horários"
- Adicionar card **"Status do restaurante"** acima do `WorkingHoursEditor`.
- 3 botões: Automático / Forçar aberto / Forçar fechado.
- Mutation direta no `restaurants`: seta `manually_closed` e `manually_opened` (mutuamente exclusivos — só um pode ser `true` por vez; "Automático" zera os dois).
- Mostrar status atual em tempo real usando `isRestaurantOpen`.
- Aviso textual quando override está ativo: *"Você está forçando o status. Volte para Automático para usar os horários configurados."*

### 2. Reativar leitura dos campos manuais no front (3 arquivos)
Reverter a mudança que ignorava `manually_closed`/`manually_opened`:
- `src/pages/PublicMenu.tsx` — passar os campos reais pra `isRestaurantOpen`.
- `src/components/menu/RestaurantInfoSheet.tsx` — idem.
- `src/components/AdminSidebar.tsx` — idem (mostra status no menu lateral).

A função `src/lib/restaurant-hours.ts` **já trata** essa lógica corretamente (manual fechado tem prioridade > manual aberto > horários). Não precisa mexer.

### 3. Cache invalidation
Após a mutation, invalidar `["restaurant"]` e `["resolved-restaurant"]` para o cardápio público refletir na hora.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/pages/admin/Restaurant.tsx` | Novo card de "Status do restaurante" no topo da aba Horários |
| `src/pages/PublicMenu.tsx` | Voltar a passar `manually_closed`/`manually_opened` |
| `src/components/menu/RestaurantInfoSheet.tsx` | Idem |
| `src/components/AdminSidebar.tsx` | Idem |

## O que NÃO muda
- Schema do banco (campos já existem).
- `restaurant-hours.ts` (lógica já correta).
- Working hours editor (continua igual).
- RLS, edge functions, layout do cardápio.

## UX detalhada do card

```
┌─────────────────────────────────────────────┐
│ Status do restaurante      [● Aberto agora] │
│                                             │
│ [Automático] [Forçar aberto] [Forçar fechado]│
│                                             │
│ Por padrão segue os horários abaixo.        │
└─────────────────────────────────────────────┘
```

Quando override ativo, fundo do card muda pra âmbar com aviso explícito.

## Testes pós-implementação
1. Configurações → Horários → clicar "Forçar fechado" → cardápio público vira "Fechado" instantaneamente, mesmo dentro do horário.
2. Clicar "Forçar aberto" → cardápio aceita pedidos fora do horário.
3. Voltar pra "Automático" → status volta a seguir `working_hours`.
4. Sidebar admin mostra status correto nos 3 modos.

