
## Objetivo
Redesenhar a timeline de status do pedido em `OrderTracking.tsx` (atualmente apertada, com texto quebrado tipo "Salu p/ Entrega" e ícones pequenos) para algo mais limpo, organizado e visualmente bonito.

## Diagnóstico do problema atual
- 6 steps espremidos em `max-w-lg` → cada step tem só ~56px de largura.
- Texto longo ("Saiu p/ Entrega") quebra em duas linhas e desalinha o resto.
- Ícones pequenos (h-4 w-4) num círculo pequeno (h-8 w-8) → pouca presença visual.
- Linha de progresso reta sem destaque do step ativo.
- Ícone do step ativo igual aos completos — não dá pra saber **onde está agora**.

## Nova proposta — Timeline vertical compacta com destaque do step atual

### Layout
- **Mobile (padrão):** trocar pra **vertical timeline** (mais legível, sem aperto).
  - Cada step é uma linha: `[ícone circular] [label + descrição curta]`.
  - Linha vertical conectando os círculos à esquerda.
  - Steps **completos**: círculo preenchido com cor da marca + check verde pequeno sobreposto.
  - Step **atual**: círculo grande (h-12 w-12) com cor da marca + **anel pulsante** ao redor + ícone branco + label em **bold + cor da marca**.
  - Steps **futuros**: círculo cinza claro com ícone cinza, texto cinza.
- **Desktop (sm:+):** manter horizontal, mas mais bonito:
  - Aumentar gap, círculos h-10 w-10, ícones h-5 w-5.
  - Labels em duas linhas controladas (max 2 palavras por linha, tipo "Saiu p/" / "Entrega").
  - Step atual com anel pulsante + scale 110%.
  - Linha de progresso com gradiente da cor primária.

### Detalhes visuais
1. **Animação de pulso** no step atual (`animate-pulse` no anel externo).
2. **Check ✓ pequeno** sobreposto no canto inferior direito dos círculos completos (cor verde fixa `#16a34a`).
3. **Label do step atual:** texto em bold + cor primária do restaurante.
4. **Descrição contextual** abaixo do label do step atual (apenas no atual): ex: "Seu pedido foi recebido e aguarda confirmação."
5. **Espaçamento generoso** entre steps (gap-4 vertical).
6. Card envolvente com `rounded-lg`, `shadow-sm`, padding maior (`py-6 px-5`).

### Mensagens contextuais por step (apenas no atual)
- `pending`: "Aguardando confirmação do restaurante."
- `confirmed`: "Pedido confirmado! Em breve será preparado."
- `preparing`: "Cozinha está preparando seu pedido."
- `ready`: order_type === pickup ? "Pronto pra retirada!" : "Pronto, aguardando entregador."
- `out_for_delivery`: "Saiu pra entrega! Em breve chega aí."
- `delivered`: "Pedido entregue. Bom apetite! 🎉"

### Filtro de steps por tipo de pedido
- `pickup` ou `dine_in`: ocultar `out_for_delivery` (não faz sentido). Mostra: Pendente → Confirmado → Preparando → Pronto → Entregue.
- `delivery`: todos os 6 steps.

## Arquivos modificados
- `src/pages/OrderTracking.tsx` — substituir o bloco `{/* Progress Steps */}` (linhas ~304-335) pelo novo layout vertical mobile / horizontal desktop.

## O que NÃO muda
- Schema, lógica realtime, `statusConfig`, `EstimatedTimeCard`, banner de pagamento, detalhes do pedido.
- Cor primária dinâmica (continua via `primaryColor`).
- Step `cancelled` continua com tratamento separado (não entra na timeline).

## Após implementar (testes)
1. Abrir `/menu/{slug}/pedido/{orderId}` num pedido **delivery** → ver timeline vertical no mobile com 6 steps, atual destacado com pulso.
2. Mesmo URL no desktop → timeline horizontal sem texto quebrado.
3. Pedido **pickup** → só 5 steps (sem "Saiu p/ Entrega").
4. Mudar status do pedido no admin → timeline atualiza em tempo real e o anel pulsa no novo step.
5. Pedido **delivered** → todos verdes, sem pulso.
