// Documento estratégico — referência completa para implementação futura.
// Mantido como string para renderização no painel Super Admin.

export const ASAAS_VS_PAGARME_DOC = `# Estratégia de Pagamento Online + Split (Marketize SaaS)

> **Status:** PLANEJAMENTO. Não implementado. Hoje o checkout é 100% offline (PIX/Dinheiro/Cartão na entrega). Mercado Pago foi descontinuado por baixa aprovação de cartão.

## Decisão final: **Asaas** (com PIX online primeiro, cartão na fase 2)

Motivo principal: **onboarding self-service via API** (\`POST /api/v3/accounts\` cria subconta na hora). Pagar.me tem aprovação melhor mas exige contrato comercial PSP/Marketplace com Stone (processo manual lento) — bloqueador para SaaS multi-tenant escalável.

---

## Comparativo Asaas vs Pagar.me (2025)

| Critério | Asaas | Pagar.me (Stone) |
|---|---|---|
| **Custo fixo** | R$ 19/mês conta master | Grátis |
| **Taxa cartão à vista** | 2,99% + R$0,49 | 3,79% + R$0,39 |
| **Taxa PIX** | 0,99% (mín R$0,19) | 0,99% |
| **Onboarding subconta** | API self-service | Contrato PSP manual (semanas) |
| **Split nativo** | via walletId + split[] na criação | via recipients (mas precisa PSP) |
| **Aprovação cartão BR** | ~82-86% | ~88-92% |
| **3DS 2.0** | Sim (sobe pra ~95% em recorrência) | Sim, nativo |
| **Tokenização client-side** | Asaas Checkout SDK | pagarme.js |
| **Liquidação** | D+1 cartão / D+0 PIX | D+30 padrão (D+1 antecipado) |
| **Suporte ao subconta-holder** | Asaas atende dono direto | Marketize vira 1ª linha |
| **KYC/PLD** | Asaas faz (recebe docs via API) | Stone faz (manual) |
| **White-label onboarding** | Wizard no nosso admin | Limitado |
| **Maturidade BR** | Alta (foco PMEs) | Alta (foco enterprise) |

### Por que Asaas vence pro nosso caso

1. **Onboarding programático:** restaurante preenche wizard no \`/admin/configuracoes/pagamentos\` → criamos subconta + uploadamos docs via API → Asaas faz KYC → status volta via webhook. Sem intervenção humana da Marketize.
2. **Suporte distribuído:** dono do restaurante fala direto com Asaas sobre saques/disputas. Não vira nosso suporte de pagamento.
3. **Split simples:** na hora de criar cobrança, basta passar \`split: [{ walletId: 'master', percentualValue: 4 }]\` — resto cai na subconta automaticamente.
4. **Compliance:** Asaas é Instituição de Pagamento autorizada Bacen, assume responsabilidade KYC/PLD. Marketize fica como facilitadora, sem licença BC.

### Mitigação do gap de aprovação (~6pp)

- **Obrigatório 3DS 2.0** em todas transações cartão (Asaas suporta).
- **Tokenização + retentativa** com bandeira diferente em recusa.
- **Antifraude pré-gateway** opcional (Konduto/ClearSale) só pra ticket alto.
- Resultado esperado: ~93-95% aprovação, comparável ao Pagar.me.

---

## Arquitetura Multi-Tenant

\`\`\`
Cliente paga R$ 100 PIX
        │
        ▼
   Asaas (master account)
        │
        ├─→ Subconta restaurante: R$ 96 (split automático)
        └─→ Marketize master:    R$ 4  (fee plataforma 4%)
\`\`\`

### Schema necessário (futuro — não criado ainda)

Coluna em \`restaurants\`:
- \`asaas_subaccount_id\` (text)
- \`asaas_subaccount_status\` ('pending' | 'awaiting_docs' | 'approved' | 'rejected')
- \`asaas_api_key_encrypted\` (text — chave da subconta, criptografada via pgcrypto)
- \`asaas_wallet_id\` (text — pra split)
- \`payment_online_enabled\` (boolean, default false)

Tabela nova \`asaas_webhooks_log\` (mesmo padrão de \`mp_webhooks_log\`).

---

## Wizard de onboarding (3 passos)

Localização: \`/admin/configuracoes/pagamentos\` (nova aba ou seção).

**Passo 1 — Dados da empresa**
- CNPJ ou CPF (com máscara)
- Razão social / Nome completo
- Endereço completo (CEP autocomplete via ViaCEP, já existente)
- Telefone, email, faturamento mensal estimado

**Passo 2 — Documentos KYC**
- Upload RG/CNH (PF) ou Contrato Social (PJ)
- Comprovante de residência/endereço comercial
- Selfie segurando documento (se exigido pelo Asaas)
- Compressão obrigatória de imagens

**Passo 3 — Dados bancários**
- Banco, agência, conta, tipo (corrente/poupança)
- CPF/CNPJ titular (deve bater com Passo 1)

Após submit: \`POST /api/v3/accounts\` no Asaas → salva \`asaas_subaccount_id\` → status fica \`awaiting_docs\` → webhook atualiza pra \`approved\` quando KYC passar.

### Estados da UI

| Status | UI mostrada |
|---|---|
| \`null\` (não iniciado) | CTA "Ativar pagamento online" + bullets de benefícios |
| \`pending\` / \`awaiting_docs\` | Banner amarelo "Em análise (até 48h úteis)" + checklist do que falta |
| \`approved\` | Card verde com saldo, último saque, botão "Sacar" + toggle "Aceitar pagamento online no checkout" |
| \`rejected\` | Banner vermelho com motivo + botão "Reenviar documentos" |

---

## Roadmap de implementação (~7-10 dias úteis)

### Fase 1 — Onboarding + subconta (2-3 dias)
- Edge function \`asaas-create-subaccount\` (recebe form, cria via API, salva ID).
- Edge function \`asaas-upload-document\` (proxy de upload pra \`/api/v3/myAccount/documents\`).
- Edge function \`asaas-webhook\` (recebe status updates).
- Wizard 3 passos no admin.
- Migration: colunas em \`restaurants\` + tabela \`asaas_webhooks_log\`.

### Fase 2 — PIX online com split (1-2 dias)
- Edge function \`asaas-create-pix\` usando subaccount key + split fixo (% Marketize).
- Reativar opção "PIX online" no checkout (separada de "PIX na entrega").
- Tela \`/pagamento/:orderId\` com QR code + polling (reaproveitar \`PixPayment.tsx\` existente, adaptar pro Asaas).
- Atualizar pedido via webhook (\`payment_status=paid\` → status \`confirmed\`).

### Fase 3 — Cartão online com 3DS (2-3 dias)
- Tokenização client-side via Asaas Checkout SDK.
- 3DS 2.0 obrigatório (challenge flow).
- Suporte parcelamento 1-12x (taxa repassada ou absorvida — decisão do dono).
- Tela \`/pagamento-cartao/:orderId\` (reaproveitar \`CardPayment.tsx\`).

### Fase 4 — Painel financeiro (2 dias)
- Aba "Recebimentos" em \`/admin/relatorios\`: saldo, transações, taxas.
- Botão "Sacar para conta bancária" (chama \`/api/v3/transfers\`).
- Histórico de transferências.

---

## Modelo de receita Marketize (a definir antes de codar)

Três opções:
1. **Plano fixo:** R$ 99/mês por restaurante, 0% no split.
2. **% por transação:** plano grátis + 2-4% no split automático.
3. **Híbrido (recomendado):** R$ 49/mês + 1,5% no split.

Decisão impacta diretamente o \`split[]\` na criação de cobrança. Salvar em \`restaurants.platform_fee_config\`.

---

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Restaurante não passar KYC | Manter checkout offline como fallback sempre disponível |
| Asaas instável/cair | Retry + fallback automático pra "pagar na entrega" |
| Chargeback | Asaas processa; subir docs do pedido (NF, comprovante) |
| LGPD dados bancários | Nunca armazenar dados bancários crus — só \`subaccount_id\` + chave criptografada |
| Aprovação cartão baixa | 3DS obrigatório + retentativa + antifraude opcional |

---

## Configuração por parte do dono do restaurante

Fluxo completo do ponto de vista do cliente Marketize (dono do restaurante):

1. **Acessa** \`/admin/configuracoes/pagamentos\` → vê CTA "Ativar pagamento online".
2. **Clica em ativar** → abre wizard de 3 passos (dados empresa, documentos, dados bancários).
3. **Submete** → recebe email do Asaas pedindo confirmação (se necessário).
4. **Aguarda KYC** (até 48h úteis) → recebe notificação push/email quando aprovado.
5. **Liga toggle** "Aceitar pagamento online no checkout" → opção aparece pros clientes finais.
6. **Recebe pagamentos** → split automático: % Marketize vai pra master, resto cai na subconta dele.
7. **Saca quando quiser** → botão "Sacar para conta bancária" no painel financeiro.

Suporte dele em caso de problemas com pagamento/saque: **direto com Asaas** (email/chat). Marketize só atende questões do app.

---

## Secrets necessários (quando implementar)

- \`ASAAS_API_KEY_MASTER\` (conta master Marketize)
- \`ASAAS_WEBHOOK_TOKEN\` (validação HMAC do webhook)
- \`ASAAS_ENVIRONMENT\` (\`sandbox\` | \`production\`)
- \`ASAAS_MASTER_WALLET_ID\` (pra receber fee no split)
- \`PGCRYPTO_KEY\` (criptografar \`asaas_api_key_encrypted\` por restaurante)

---

## Referências

- API Asaas: https://docs.asaas.com/
- Subcontas: https://docs.asaas.com/reference/criar-subconta
- Split: https://docs.asaas.com/docs/split-de-pagamentos
- Webhooks: https://docs.asaas.com/docs/visao-geral-sobre-webhooks
`;
