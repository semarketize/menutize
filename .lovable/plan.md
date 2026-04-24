# Padronização de formatação (moeda, números, documentos)

## Decisões
- **Escopo:** completo (helpers + inputs novos + refatorar todos os usos existentes)
- **CurrencyInput:** comportamento estilo banco/Nubank — usuário digita apenas dígitos, valor formata da direita para esquerda em centavos (`1` → `R$ 0,01`, `1500` → `R$ 15,00`, `150000` → `R$ 1.500,00`)
- **Valor zero/vazio:** placeholder cinza `R$ 0,00`, campo nasce vazio
- **Locale:** sempre `pt-BR` com `Intl.NumberFormat` (`R$ 1.234,56`, `1.234,56%`)
- **Mobile:** `inputMode="decimal"` em moeda, `inputMode="numeric"` em telefone/CEP/quantidade
- **Sem scroll-altera-valor:** todos os inputs numéricos bloqueiam `onWheel`

## Arquivos novos

### `src/lib/format.ts`
Helpers únicos:
- `formatBRL(n: number)` → `R$ 1.234,56`
- `formatNumber(n: number, decimals?: number)` → `1.234,56`
- `formatPercent(n: number, decimals?: number)` → `12,50%`
- `formatPhoneBR(digitsOrFormatted: string)` → `(11) 99999-8888`
- `formatCompactBRL(n: number)` → `R$ 1,2 mil` / `R$ 1,5 mi`
- `parseBRLToNumber(str: string)` → number (converter input em valor)

### `src/components/ui/currency-input.tsx`
- Prefixo `R$` visual dentro do input
- Aceita só dígitos, formata em tempo real (estilo banco)
- Armazena `number` internamente, compatível com `react-hook-form` via `value`/`onChange`
- Bloqueia `onWheel`
- Placeholder `R$ 0,00` cinza quando vazio

### `src/components/ui/numeric-input.tsx`
- Para inteiros (mesas, parcelas, dias, tempos)
- `inputMode="numeric"`, sem scroll
- Min/max opcionais

### `src/components/ui/percent-input.tsx`
- Sufixo `%`, range 0-100, `inputMode="decimal"`

## Ampliações em `src/lib/masks.ts`
- `unmask(value: string)` → remove tudo exceto dígitos
- `isValidPhoneBR(digits: string)` → valida 10 ou 11 dígitos
- Manter `maskCPF`, `maskCNPJ`, `maskCEP`, `maskPhone`, `isValidCPF` existentes

## Refatorações por área

### Pagamentos / Onboarding
- `Step1CompanyData.tsx` → `monthly_revenue` vira `<CurrencyInput>`
- `Step3BankAccount.tsx` → garantir máscaras já existentes
- `Step4ReviewFees.tsx` → exibir com `formatBRL`
- `FeesTable.tsx` → input "Valor do pedido" vira `<CurrencyInput>`; toda exibição `R$ X.toFixed(2)` vira `formatBRL`; percentuais viram `formatPercent`
- `SettlementTimeline.tsx`, `SplitExplainer.tsx`, `PaymentSettingsPanel.tsx` → trocar `toFixed` por helpers
- `AntecipationTransferStep.tsx` → `volume_threshold` vira `<CurrencyInput>`; `volume_percentage`/`days` viram `<NumericInput>`
- `PartnerListEditor.tsx` → `participation_percentage` vira `<PercentInput>`
- `SuperPaymentActivations.tsx` → remover `fmtMoney` local, importar `formatBRL`

### Produtos / Cardápio
- `ProductDialog.tsx` → preço, preço promocional, custo unitário → `<CurrencyInput>`; estoque/quantidades → `<NumericInput>`
- `IngredientDialog.tsx` → custo → `<CurrencyInput>`; estoque/min → `<NumericInput>`
- `PurchaseDialog.tsx` → custo unitário → `<CurrencyInput>`; quantidade → `<NumericInput>`
- `RecipeEditor.tsx` → quantidade → `<NumericInput>` (3 casas decimais)
- `ExpenseDialog.tsx` → valor → `<CurrencyInput>`

### Restaurante / Configuração
- `Restaurant.tsx` → pedido mínimo (`<CurrencyInput>`); tempos de entrega/agendamento (`<NumericInput>`); cupom valor fixo (`<CurrencyInput>`); telefone (`maskPhone`); endereço CEP (`maskCEP`)
- `Onboarding.tsx` → mesmos campos + telefone/CEP com máscara
- `DeliveryZonesEditor.tsx` → taxa → `<CurrencyInput>`
- `Profile.tsx` → telefone com `maskPhone`

### Exibição (read-only) — substituir formatadores locais por `@/lib/format`
- `useCRM.ts` (formatCurrency local)
- `RFVMatrix.tsx`
- `CRMInsights.tsx`
- `CustomerProfile.tsx`
- `WaiterMode.tsx`
- `TableDetailPanel.tsx`
- `PaymentSplitPanel.tsx`
- `SuperDashboard.tsx`, `SuperMetrics.tsx`
- `DriverDetailSheet.tsx` (`R$ ${...toFixed(2)}` → `formatBRL`)
- `Reviews.tsx` (média de notas → `formatNumber(v, 1)`)

## Critérios de pronto
- Nenhum `R$ ${n.toFixed(2)}` solto no código (tudo via `formatBRL`)
- Nenhum input de valor monetário com `type="number"` (todos via `<CurrencyInput>`)
- Telefones, CPF, CNPJ e CEP de **toda** a app com máscara automática
- Build TypeScript verde, sem regressões em formulários existentes
- Inputs numéricos não alteram valor por scroll do mouse
- Mobile: teclado correto em cada tipo de campo

## Observação
Não envolve mudanças no banco (apenas UX/formatação). Nenhuma migration necessária.
