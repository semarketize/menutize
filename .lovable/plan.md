# Análise do Split de Pagamentos — Exemplo Pagar.me vs Implementação Atual

## 1. O que o exemplo da Pagar.me mostra

No JSON enviado pelo suporte, há **dois recebedores** no array `split`:

| Recebedor | Tipo | Valor | charge_processing_fee | charge_remainder_fee | liable |
|---|---|---|---|---|---|
| Lojista (`re_cm4t...`) | percentage | 70% | **true** | **true** | **true** |
| Plataforma (`re_cm92...`) | percentage | 30% | **false** | **false** | **true** |

Pontos-chave do exemplo oficial:

1. Usa **`type: "percentage"`** (e não `flat`).
2. O **lojista** paga as taxas do gateway (`charge_processing_fee: true`) e fica com qualquer "sobra" de centavos (`charge_remainder_fee: true`).
3. A **plataforma** **NÃO** paga taxa e **NÃO** recebe sobras.
4. **Ambos** recebedores estão com **`liable: true`** — ou seja, ambos respondem por chargeback proporcionalmente. No nosso código a Menutize está como `liable: false`.
5. Comentário oficial: *"Para simulação de SPLIT use o **simulador PSP** — atualmente só cartão de crédito."* Isso explica por que testes de PIX no sandbox não acionam o fluxo completo.

## 2. O que nossa implementação faz hoje

Em `pagarme-create-card-token-payment` e `pagarme-create-pix-payment` (`buildSplit`):

```text
splits = [
  { amount: merchantAmount,    type: "flat", recipient: lojista,   options: { processing:true,  remainder:true,  liable:true  } },
  { amount: platformFeeAmount, type: "flat", recipient: master,    options: { processing:false, remainder:false, liable:false } },
]
```

Diferenças vs exemplo oficial:

| Aspecto | Exemplo Pagar.me | Nosso código | Impacto |
|---|---|---|---|
| `type` | `percentage` | `flat` (em centavos) | **Equivalente** matematicamente; `flat` é mais previsível e é aceito pela API. **Sem problema funcional.** |
| `liable` da plataforma | `true` | `false` | Em chargeback, a Menutize NÃO é debitada — fica 100% no lojista. Isso pode ser intencional, mas **diverge da recomendação oficial**. |
| Cálculo da taxa | `pct + fixo` | `pct + fixo` | OK |
| Recebedores | 2 | 2 | OK |
| `charge_processing_fee` lojista | true | true | OK (lojista absorve taxa do gateway) |
| `charge_remainder_fee` lojista | true | true | OK |

## 3. Diagnóstico

A estrutura está **funcionalmente correta** e compatível com a API. O motivo do split não ter sido aplicado nas transações passadas **não é a estrutura do JSON** — é o conjunto de guardas (`fee_zero`, `onboarding_status`) que bloquearam o envio do array `split`. Isso já foi corrigido na rodada anterior (taxa fixada em 1,5% e elegibilidade aceitando `affiliation`/`registration`).

O único ponto que merece decisão de produto é o **`liable` do master recipient**.

## 4. Ajustes propostos

### A. Alinhar `liable` do master com a recomendação Pagar.me (decisão de produto)

Mudar `liable: false` → `liable: true` na linha do master em ambas as funções. Efeito: em caso de chargeback de R$ 100, em vez do lojista perder R$ 100 sozinho, a perda é **proporcional ao split** (lojista perde ~R$ 98,50 e Menutize devolve R$ 1,50).

Esta é a postura **mais justa e padrão de mercado**, mas representa um risco financeiro pequeno para a Menutize. **Vou perguntar antes de aplicar.**

### B. Adicionar suporte opcional a `type: "percentage"` (não obrigatório)

Manter `flat` como padrão (mais preciso para arredondamento), mas documentar no `split_snapshot` que o cálculo segue o modelo oficial. Não muda comportamento.

### C. Sincronizar a documentação interna

Atualizar `mem://funcionalidades/split-pagamentos-pagarme.md` com:
- Confirmação de que `flat` é equivalente a `percentage` para a API.
- Decisão tomada sobre `liable` da plataforma.
- Nota sobre o **simulador PSP** ([docs.pagar.me/docs/simulador-psp](https://docs.pagar.me/docs/simulador-psp)) para testes E2E reais de split via cartão sandbox.

### D. Ajustar `pagarme-e2e-test` para usar o simulador PSP

A função de teste E2E (`SuperPaymentsE2ETest`) hoje não valida split de PIX porque o sandbox não simula liquidação PIX com split. Adicionar nota visível na UI dizendo: *"Split em PIX só é validado em produção. Use cartão de crédito sandbox para testar split."*

## 5. Detalhes técnicos

**Arquivos a editar:**
- `supabase/functions/pagarme-create-card-token-payment/index.ts` — linha 372 (`liable: false` → conforme decisão).
- `supabase/functions/pagarme-create-pix-payment/index.ts` — equivalente em `buildSplit`.
- `.lovable/memory/funcionalidades/split-pagamentos-pagarme.md` — documentar.
- `src/pages/superadmin/SuperPaymentsE2ETest.tsx` — adicionar alerta sobre simulador PSP.

**Sem migração de DB.** Sem mudança de schema.

## 6. Pergunta para você antes de implementar

**Sobre `liable` do master (Menutize):**

- **Opção 1 — Manter `false` (atual):** Em chargeback, lojista perde 100%, Menutize não devolve nada. Mais seguro para nós, mas o lojista pode reclamar.
- **Opção 2 — Mudar para `true` (recomendação Pagar.me):** Em chargeback, perda proporcional. Menutize devolve sua taxa de 1,5%. Mais justo e padrão de mercado.

Qual prefere? Posso aplicar A+C+D já com a opção escolhida.
