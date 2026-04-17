## Objetivo

Eliminar todo o laranja "padrão" residual no cardápio público para ficar personalizado na cor que o dono de restaurante configurou, tornar feedbacks de ação claros (botão Finalizar com loading) e reorganizar a página de Meus Pedidos + labels de pagamento.

## Diagnóstico (o que está laranja sem motivo)


| Onde                                                                | Causa                                                                      | Solução                                                                                      |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Bolinha do RadioGroup ("Mal Passada")                               | `radio-group.tsx` usa `border-primary text-primary` (token global laranja) | Usar `currentColor` + ancestral aplicando `color: var(--menu-primary)`                       |
| Quadrado do Checkbox (combos / multi-opção)                         | `checkbox.tsx` usa `border-primary` + `data-[state=checked]:bg-primary`    | Mesmo padrão currentColor                                                                    |
| Botões `+` / `−` no modal e carrinho ficam com fundo laranja sólido | `Button variant="outline"` herda hover do tema                             | Usar fundo branco fixo + borda neutra; ícone fica em `var(--menu-primary)` quando contextual |
| Contorno laranja do Textarea de "Observações" no ProductModal       | Falta classe `menu-focus-ring` (não aplicada)                              | Adicionar `menu-focus-ring` no Textarea                                                      |
| Ícone de "Promoções" (bottom nav) muito genérico                    | É só um `<Percent />` simples                                              | Trocar pelo `<Tag />` (mais semântico de "oferta") com badge contador colorido               |


## Mudanças

### 1. Tokens dinâmicos para Radio/Checkbox (cardápio público)

**Arquivos:** `src/components/ui/radio-group.tsx`, `src/components/ui/checkbox.tsx`

Trocar `border-primary text-primary` → `border-current text-current` (e o checkbox: `data-[state=checked]:bg-current`). Assim, quem decide a cor é o **wrapper** que envolver o input (`color: var(--menu-primary)`).

**Não quebra** os usos no admin: o admin não envolve inputs com `style color`, então continua herdando `currentColor` que cai em `text-foreground` natural — apenas garantimos que onde **passamos** uma cor (modal de produto), ela é respeitada.

### 2. Aplicar cor da marca no ProductModal e CartSidebar

**Arquivos:** `src/components/menu/ProductModal.tsx`, `src/components/menu/CartSidebar.tsx`

- Envolver cada `<RadioGroupItem />` e `<Checkbox />` num `<span style={{ color: primaryColor }}>` (ou aplicar `style={{color: primaryColor}}` direto no item).
- Botões `+` / `−`: trocar `variant="outline"` por estilo inline → fundo branco, borda `#e5e7eb`, ícone neutro. Sem hover laranja.
- Adicionar `className="menu-focus-ring"` no `<Textarea>` de Observações.

### 3. Loading no botão "Finalizar Pedido" (Carrinho)

**Arquivo:** `src/components/menu/CartSidebar.tsx`

Já tem `navigating + Loader2` — porém o `setOpen(false)` é chamado **antes** da navegação resolver, então o sheet fecha imediatamente e o usuário não vê o loader. Corrigir:

- Manter `setOpen(true)` enquanto `navigating === true`
- Mudar para: `setNavigating(true)` → aguardar 1 frame (`requestAnimationFrame`) → `navigate(...)` → o desmonte cuida do resto. Botão exibirá `Loader2` por uns ~200-400ms percebidos.
- Bonus: desabilitar botão e mostrar texto **"Carregando..."** com spinner durante navegação.

### 4. Reorganizar página "Meus Pedidos"

**Arquivo:** `src/pages/MyOrders.tsx`

- Atualmente: status como `Badge` solta no canto direito → fica desalinhada e bagunçada.
- Novo layout do card: 
  - Linha 1: `#Pedido` à esquerda + `Badge de status colorido` à direita.
  - Linha 2: data + tipo (delivery/retirada) com ícones.
  - Linha 3: total em destaque (verde, bold).
- Trocar `statusLabels` para incluir cores semânticas (pending=amarelo, confirmed=azul, preparing=laranja-tema, ready=roxo, delivered=verde, cancelled=vermelho) usando `style` com cores fixas (não `variant`).
- Adicionar separador visual sutil entre seções "Resultados da busca" e "Pedidos recentes".

### 5. Label "Forma de pagamento" — encurtar nomes

**Arquivo:** `src/pages/Checkout.tsx`

Mudar `paymentLabels` para:

```
pix → "PIX"
credit_card → "Cartão"
debit_card → "Cartão"
cash → "Dinheiro"
other → "Outro"
```

E adicionar abaixo do label do FormField uma linha pequena: *"Pago na entrega/retirada"* (cinza, text-xs), de forma que o cliente entende sem poluir cada opção.

### 6. Ícone de "Promoções" mais adequado

**Arquivo:** `src/components/menu/MobileBottomNav.tsx`

Trocar `<Percent />` por `<BadgePercent />` (lucide) — visualmente é um badge/etiqueta com %, casa melhor com "promoção/oferta".

## O que NÃO muda

- Schema do banco, edge functions, autenticação.
- Cor `text-green-700` dos preços, `bg-red-600` dos badges de oferta (ficam como definidos em memória).
- Lógica de cálculo de troco (já funcionando).

## Após implementar (testes)

1. Abrir produto com opção obrigatória no `/menu/{slug}` → bolinha do radio deve ficar **na cor primária do restaurante** (testar 2 restaurantes com cores diferentes se possível).
2. Marcar checkbox de combo → idem.
3. Alterar quantidade (+/−) no modal e no carrinho → botões ficam **brancos com borda neutra**, sem laranja.
4. Clicar em "Finalizar Pedido" no carrinho mobile → spinner aparece no botão antes da navegação.
5. Verificar contorno do Textarea de Observações → fica na cor primária quando focado.
6. Página `/menu/{slug}/meus-pedidos` → status alinhado, cards organizados.
7. Checkout → labels curtos ("PIX", "Cartão", "Dinheiro") + nota "Pago na entrega/retirada" abaixo do título.
8. Bottom nav mobile → ícone de Promoções mais identificável.