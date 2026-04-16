

## Diagnóstico

**Erro do Asaas:** *"Não há nenhum domínio configurado em sua conta. Cadastre um site em Minha Conta na aba Informações."*

**Causa:** O Asaas, por segurança anti-phishing, exige que qualquer URL passada em `callback.successUrl` pertença a um domínio previamente cadastrado e validado na conta. Como o `successUrl` que estamos enviando aponta pra `id-preview--*.lovable.app` (e mais tarde apontará pro domínio publicado/custom), o sandbox bloqueia.

**Onde acontece no código:** `supabase/functions/asaas-create-card-payment/index.ts`, linhas ~183-189, no bloco:
```ts
if (body.success_url) {
  paymentPayload.callback = { successUrl: body.success_url, autoRedirect: true };
}
```

## Solução em 2 partes

### Parte 1 — Correção imediata no código (resolve agora)

Tornar o `callback` **opcional e tolerante a falha**:
1. Tentar criar a cobrança **com** `callback.successUrl` primeiro.
2. Se o Asaas responder com erro de "domínio não configurado", **fazer retry automático sem o callback**. Assim a cobrança é criada normalmente; o usuário paga na página do Asaas e volta manualmente (ou via botão "Voltar à loja" do próprio Asaas).
3. O fluxo de detecção de pagamento continua funcionando 100% via webhook + Realtime + polling — não depende do redirect automático.

Pequeno ajuste no `friendlyAsaasError` pra detectar "domínio" e mostrar mensagem clara caso o retry também falhe por outro motivo.

### Parte 2 — Cadastrar o domínio no Asaas (recupera o redirect automático)

Passo a passo (você faz uma vez só, leva ~2 minutos):

1. Acesse o painel do **Asaas Sandbox**: https://sandbox.asaas.com
2. Vá em **Minha Conta** (canto superior direito) → aba **Informações da empresa**
3. Procure o campo **"Site"** ou **"Domínio do site"**
4. Cadastre os domínios que vai usar, um por linha se permitir múltiplos:
   - `https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app` (preview)
   - `https://tasty-tables-now.lovable.app` (publicado)
   - Seu domínio custom quando tiver (ex: `https://meurestaurante.com.br`)
5. Salve. Pode precisar aguardar alguns minutos.
6. Repita o cadastro na conta de **produção** quando for ativar live.

Depois disso, o `successUrl` voltará a funcionar e o cliente será redirecionado automaticamente após pagar.

### Por que essa abordagem

- **Não trava o usuário:** mesmo sem cadastrar o domínio agora, o pagamento funciona — só perde o redirect automático.
- **Não precisa mexer em nada quando você cadastrar:** o código tenta com callback primeiro, então assim que o domínio for aceito pelo Asaas, o redirect volta sozinho.
- **Robusto pra produção:** mesma lógica funciona em sandbox e produção, só muda quais domínios estão cadastrados.

## Arquivos afetados

- `supabase/functions/asaas-create-card-payment/index.ts` — adicionar try/catch com retry sem `callback` quando o erro for de domínio

## Resultado esperado

- Pedido com cartão funciona **agora** mesmo sem cadastrar domínio (sem redirect automático — usuário fecha a aba e volta).
- Após cadastrar o domínio no painel Asaas, o redirect automático volta a funcionar sem nenhuma mudança de código.
- Mensagem amigável caso outro erro aconteça.

