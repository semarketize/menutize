

## Sincronizar horários e tempos de entrega entre admin e cardápio público

### Problema raiz

Há um **descompasso de formato de dados** entre o que é salvo pelo admin e o que o cardápio público espera:

- O **WorkingHoursEditor** (admin) salva os horários no formato `WorkingHourSlot[]`:
  ```json
  [{ "day": 1, "open": "08:00", "close": "22:00" }, ...]
  ```
- O **RestaurantInfoSheet** (cardápio público) tenta ler como `WorkingHourDay[]`:
  ```json
  [{ "day_of_week": "monday", "is_open": true, "slots": [...] }]
  ```

Como os dados nunca têm `day_of_week`, o sheet mostra tudo como "Fechado". A função `isRestaurantOpen()` funciona corretamente porque usa o formato `WorkingHourSlot[]`, por isso o badge "ABERTO" aparece certo mas o modal mostra errado.

Os tempos de entrega (`delivery_time_min/max`, `pickup_time_min/max`) já são lidos corretamente do banco de dados no `PublicMenu.tsx` (linhas 182-190) — se aparecem "30-60 min" é porque esses são os valores default no DB. Precisamos garantir que o RestaurantInfoSheet também mostre esses tempos.

### Alterações

**1. `src/components/menu/RestaurantInfoSheet.tsx` — Corrigir leitura dos horários**
- Remover as interfaces `WorkingHourDay`/`WorkingHourSlot` antigas
- Importar `WorkingHourSlot` e `getDayName` de `@/lib/restaurant-hours`
- Converter o array `WorkingHourSlot[]` (formato real do DB) para exibição por dia da semana:
  - Agrupar slots por `day` (0-6)
  - Iterar na ordem [1,2,3,4,5,6,0] (Segunda a Domingo)
  - Se o dia tem slots → mostrar horários; senão → "Fechado"
- Adicionar seção de **Tempo estimado de entrega/retirada** usando `delivery_time_min/max` e `pickup_time_min/max` do restaurante

**2. Nenhuma migração necessária** — os campos `delivery_time_min`, `delivery_time_max`, `pickup_time_min`, `pickup_time_max` já existem na tabela `restaurants` com defaults (30/60 e 15/30).

### Detalhes técnicos

No `RestaurantInfoSheet`, a lógica de exibição dos horários será:

```typescript
import { WorkingHourSlot, getDayName } from "@/lib/restaurant-hours";

const slots = (restaurant.working_hours as unknown as WorkingHourSlot[]) || [];
const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // Seg-Dom

// Para cada dia, filtrar slots daquele dia
dayOrder.map(day => {
  const daySlots = slots.filter(s => s.day === day);
  // Se daySlots.length > 0: mostrar horários
  // Senão: "Fechado"
});
```

Para os tempos de entrega, adicionar uma nova seção com ícone Truck/Store:
- "Entrega: X-Y min" (se delivery_time_min/max configurados)
- "Retirada: X-Y min" (se pickup_time_min/max configurados)

### Arquivo alterado
1. `src/components/menu/RestaurantInfoSheet.tsx`

