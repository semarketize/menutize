

## Fase 3 - Horarios de Funcionamento

### 3.1 UI de configuracao no Admin (`Restaurant.tsx`)

- Adicionar nova aba "Horarios" (icone Clock) no TabsList (de 5 para 6 colunas)
- Criar componente `WorkingHoursEditor` com grade dos 7 dias da semana (Domingo=0 a Sabado=6)
- Cada dia tera: toggle aberto/fechado, inputs de horario abertura/fechamento
- Botao "+ Turno" para adicionar multiplos turnos por dia (ex: almoco 11-14, jantar 18-23)
- Formato JSON salvo: `[{day: 0, open: "11:00", close: "14:00"}, {day: 0, open: "18:00", close: "23:00"}, ...]`
- Gerenciado como estado local no componente, salvo junto com o form via `saveRestaurant({ working_hours: ... })`

### 3.2 Logica no cardapio publico (`PublicMenu.tsx`)

- Criar funcao utilitaria `isRestaurantOpen(workingHours: any[], manuallyClosed: boolean): { open: boolean, nextOpen?: string }`
- Usa `new Date()` para obter dia da semana e horario atual
- Verifica se existe turno ativo para o dia/hora atual
- Se fechado por horario ou manualmente: mostrar badge "Fechado - Abre as XX:XX" (reusa o aviso existente de `manually_closed`)
- Desabilitar botao "Adicionar ao carrinho" no `ProductCard` e `ProductModal` quando fechado

### Arquivos alterados

1. **Novo**: `src/components/admin/WorkingHoursEditor.tsx` - Componente da grade de horarios
2. **Novo**: `src/lib/restaurant-hours.ts` - Funcao utilitaria `isRestaurantOpen`
3. **Editado**: `src/pages/admin/Restaurant.tsx` - Adicionar aba "Horarios" com o editor
4. **Editado**: `src/pages/PublicMenu.tsx` - Usar `isRestaurantOpen` para exibir status e bloquear pedidos
5. **Editado**: `src/components/menu/ProductCard.tsx` - Prop `disabled` para bloquear quando fechado
6. **Editado**: `src/components/menu/ProductModal.tsx` - Bloquear "Adicionar" quando fechado

Nao sao necessarias migracoes SQL pois a coluna `working_hours` (JSONB) ja existe na tabela `restaurants`.

