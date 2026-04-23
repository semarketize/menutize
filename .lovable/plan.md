

## Escolher quais métodos online aceitar (PIX e/ou cartão)

Sim, dá para fazer com a tecnologia que já temos. As colunas `pix_enabled` e `card_enabled` já existem em `restaurant_payment_settings` e o checkout já lê cada uma delas separadamente — falta apenas dar o **controle visual** ao restaurante depois que o onboarding é aprovado.

### O que muda na experiência do restaurante

Hoje, na seção **"Receber online"** (em Configurações → Pagamentos), depois que o cadastro é aprovado, aparecem dois cards informativos: "PIX online" e "Cartão online", mas **somente como texto** ("Liberado" ou "Desativado"). O restaurante não consegue mexer.

Vamos transformar esses dois cards em **controles ativos**:

```text
┌─────────────────────────────────────────────────────────┐
│ Métodos online aceitos                                   │
├─────────────────────────────────────────────────────────┤
│ [QR] PIX online                              [ ●——— ON ]│
│      Confirmação automática • Taxa 0,99%                 │
│                                                          │
│ [CC] Cartão online                           [ ———● OFF]│
│      Crédito e débito • Taxa 3,99% + R$ 0,40             │
│      └─ Parcelamento até [6 ▾] vezes  (oculto se OFF)    │
└─────────────────────────────────────────────────────────┘
```

Cada toggle salva direto no banco (mesmo padrão do `toggleOnline` que já existe). Se o restaurante desativa cartão, o cliente continua vendo PIX online no checkout, mas cartão volta a ser tratado como pagamento offline (na entrega) — **a lógica do checkout já funciona assim hoje**, então não precisa de mudança no fluxo do cliente.

### Regras de proteção

1. **Pelo menos um precisa ficar ativo** quando "Pagamento online" estiver ligado. Se o restaurante tentar desativar os dois, mostramos um aviso e impedimos. Alternativamente, desligar os dois desativa automaticamente o switch geral "Ativar pagamento online".
2. **Toggles ficam desabilitados** se o status do onboarding não for `approved` (mesma regra do switch geral hoje).
3. **Parcelamento** (campo `card_installments_max`, 1 a 12) só aparece quando cartão está ativo. Se o usuário escolher 1x, automaticamente desligamos `card_installments_enabled`.

### Detalhes técnicos

- **Arquivo principal:** `src/components/admin/PaymentSettingsPanel.tsx` — substituir os dois `<div>` informativos (linhas 170–181) por blocos com `<Switch>` que disparam `saveMutation.mutate({ pix_enabled: ... })` e `{ card_enabled: ... }`.
- **Mover o controle de parcelamento** que hoje vive no card "Configuração rápida" (linhas 304–320) para junto do toggle de cartão, com `Select` de 1x a 12x em vez de `Input`.
- **Sem migration necessária** — colunas, view pública e RLS já existem. A view `restaurant_payment_public` já expõe `pix_enabled` e `card_enabled` para o checkout consumir.
- **Sem mudança no checkout** — `src/pages/Checkout.tsx` já filtra `onlinePixEnabled` e `onlineCardEnabled` separadamente (linhas 166–186).
- **Mostrar a taxa de cada método** ao lado do toggle, lendo de `useFeesConfig` (mesma fonte da `FeesTable`), para o restaurante decidir com clareza ("aceito PIX a 0,99% mas não quero cartão a 3,99%").
- **Toast de confirmação** reaproveita o `onSuccess` da `saveMutation` existente.

### Fora de escopo

- Diferenciar crédito de débito (hoje os dois compartilham `card_enabled`). Posso adicionar depois se você quiser.
- Mudar taxas — continuam definidas pela plataforma.

