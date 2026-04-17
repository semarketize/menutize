

## Resposta: o que fazer no painel do Mercado Pago pra reduzir recusas

Não é mudança de código — é configuração na sua conta MP. Aqui vai o checklist em ordem de impacto:

### 1. Conta verificada e dados completos (crítico)
No painel MP → **Seu perfil** → **Dados da conta**:
- CNPJ/CPF do titular validado
- Razão social, MCC (categoria do negócio = "Restaurantes / Food delivery" — código 5812)
- Endereço comercial completo
- Telefone validado
- Conta bancária verificada pra recebimento

Conta "incompleta" tem score de risco mais alto por padrão.

### 2. Configurar regras anti-fraude (Prevenção de Fraudes)
Painel MP → **Sua empresa** → **Prevenção de fraudes** (ou "Gerenciar riscos"):
- Ative **"Recomendações automáticas"** (deixa o MP ajustar regras pelo seu histórico)
- Em **"Regras personalizadas"**, evite criar regras restritivas demais (ex: bloquear todo cartão acima de X). Comece sem regras e deixe o MP aprender.
- Se você tem muitos pedidos do mesmo CEP/região, crie uma regra de **"Aceitar"** pra essa região — sinaliza pro MP que é zona segura.

### 3. Webhooks ativos (você já tem, mas confirma)
Painel MP → **Suas integrações** → seu app → **Webhooks**:
- URL: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/mercadopago-webhook`
- Eventos marcados: **`payment`** (obrigatório). Pode marcar `merchant_order` também.
- Modo: **Produção** (não Test)

Webhook funcionando = MP entende que você acompanha as transações = score melhor.

### 4. Domínio cadastrado / Branding
Painel MP → **Suas integrações** → seu app → **Configurações**:
- **URL do site**: cadastra `https://tasty-tables-now.lovable.app` (ou seu domínio próprio)
- **URL de redirecionamento (back_urls)**: mesmo domínio
- **Logo da loja**: faz upload — aparece no extrato do cliente e reduz chargeback

Domínio "fantasma" / sem branding = MP trata como app suspeito.

### 5. Modo de produção, não Sandbox
Confere que `MERCADOPAGO_ENVIRONMENT=production` e que as chaves são `APP_USR-...` (não `TEST-...`). Sandbox tem regras de risco totalmente diferentes e simula recusas.

### 6. Histórico de volume (tempo)
O score do MP **melhora com volume aprovado**. Conta nova ou com poucas transações → MP é mais conservador. Não tem atalho aqui — quanto mais você processar com sucesso, mais o score sobe. Por isso PIX é seu aliado: cada PIX aprovado conta pro histórico da loja.

### 7. Ativar 3DS 2.0 (autenticação reforçada)
Painel MP → **Suas integrações** → **Configurações de pagamento** → **Autenticação 3DS**:
- Ative **"3DS quando recomendado"** (não "obrigatório")
- Quando o MP detectar risco, em vez de **recusar**, ele pede pro cliente confirmar no app do banco (biometria/senha). Isso **converte recusas em aprovações**.

Requer um pequeno ajuste no código (Card Brick suporta nativamente — é só passar `payment.processing_mode = "aggregator"` e habilitar 3DS na inicialização). Posso implementar se você quiser.

### 8. Solicitar revisão manual de score
Se você já tem volume e ainda está com taxa alta de `high_risk`, abre chamado em:
**Painel MP → Ajuda → Falar com vendas/suporte técnico** → pede "revisão do perfil de risco da minha conta de cobrança". Eles ajustam manualmente o threshold da sua loja.

---

## O que eu posso fazer no código (se quiser)

| Ação | Impacto extra |
|---|---|
| Habilitar **3DS 2.0** no Card Brick | Alto — converte recusa em desafio biométrico |
| Pedir **email opcional** no checkout antes do cartão | Médio — email real > fallback |
| Salvar **CPF do pedido anterior** do mesmo telefone (recorrência) | Médio — MP valoriza cliente recorrente |

Me diz se quer que eu implemente o 3DS 2.0 ou o campo de email — esses dois são os de maior retorno do lado do código. O resto é só configurar na sua conta MP.

