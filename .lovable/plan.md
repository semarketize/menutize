

## Tornar o "É combo" funcional e auto-explicativo

### O que já existe (e o usuário não está vendo)
Quando o switch **É combo** é ativado no tab "Básico", uma aba extra **"Combo"** aparece silenciosamente no menu de tabs, com toda a infraestrutura de configuração (grupos, produtos do cardápio que compõem o combo, mín/máx de seleções). O `ProductModal` público também já consome `combo_groups` corretamente. **A funcionalidade existe — falha o feedback de UX.**

### Por que parece "não fazer nada"
1. A tab nova aparece sem destaque visual nem animação — passa despercebida no meio das outras 4.
2. O switch fica isolado entre "Destaque" e "Ativo", sem texto explicativo.
3. Nenhum aviso/banner orienta "agora vá configurar o combo".
4. Se o usuário salvar com `is_combo=true` mas sem `combo_groups`, o produto vira um combo "vazio" no cardápio público.

### Solução (UX, sem mudar o backend)

**1. Reorganizar o switch "É combo" no tab Básico:**
- Tirar do meio dos toggles inline e colocar em um **bloco com borda** (igual ao bloco "Promoção ativa" no tab Promoção), com:
  - Label: "Este produto é um combo"
  - Descrição: "Combos permitem que o cliente monte o pedido escolhendo entre vários produtos (ex: 1 lanche + 1 bebida + 1 acompanhamento)."
- Quando ativado, mostrar logo abaixo um **alerta verde** com botão: *"Configure os grupos do combo na aba 'Combo' →"* que ao clicar muda a tab ativa para "combo".

**2. Destacar a tab "Combo" quando aparece:**
- Adicionar ícone `Package` ao label da tab.
- Aplicar uma classe destacada (ex: `data-[state=inactive]:text-primary data-[state=inactive]:font-semibold`) enquanto `is_combo=true && combo_groups.length === 0`, com um pequeno ponto animado pulsando ao lado, sinalizando "ação pendente".

**3. Mensagem inicial dentro da tab "Combo":**
- Se `combo_groups.length === 0`, exibir um **empty state** explicativo no topo:
  > *"Crie pelo menos um grupo (ex: 'Escolha seu lanche'), defina quantos itens o cliente pode escolher e marque os produtos disponíveis para esse grupo. O preço do combo continua sendo o preço base do produto principal."*
- Botão grande "Adicionar primeiro grupo" no centro, em vez do botão tímido no fim.

**4. Validação ao salvar:**
- Se `is_combo=true` e `combo_groups.length === 0`, mostrar toast de aviso: *"Combo sem grupos configurados. Adicione pelo menos um grupo na aba 'Combo' antes de salvar."* — e mudar a aba ativa para "combo" automaticamente. Não bloqueia o save (pode ser intencional rascunho), apenas avisa.

**5. Badge "Combo" visível no card do produto público:**
- Já existe badge "Combo" na listagem admin. Verificar se aparece também nos cards do cardápio público (`ProductCard.tsx`) — se não, adicionar uma badge sutil tipo "Monte seu combo".

### Arquivos a modificar
- `src/components/admin/ProductDialog.tsx` — reorganizar switch, alerta CTA, destaque da tab, empty state da tab Combo, validação no submit.
- `src/components/menu/ProductCard.tsx` — badge "Combo" no card público (verificar se já existe; adicionar se não).

### Sem mudanças
- Esquema do banco, RLS, hooks, modal público (`ProductModal` já lê combos corretamente).

