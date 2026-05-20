# Liberar o domínio `menutize.minhavitrinedigital.com.br`

O domínio já está na allowlist principal de CORS (`supabase/functions/_shared/cors.ts`), então a maioria das edge functions já responde corretamente quando chamada a partir dele. A varredura mostra três pontos restantes que precisam de ajuste para que o uso pelo domínio próprio fique 100% equivalente ao `tasty-tables-now.lovable.app`, mantendo o nível de segurança atual.

## O que será feito

1. **Auth (login, signup, recuperação de senha, Google OAuth)**
   - Adicionar `https://menutize.minhavitrinedigital.com.br` e `https://menutize.minhavitrinedigital.com.br/**` à lista de Redirect URLs do backend, para que e-mails de confirmação, reset de senha e callback do Google funcionem quando o usuário acessa pelo domínio próprio.
   - Site URL principal continua o domínio publicado da Lovable; o domínio próprio entra como Additional Redirect URL.

2. **Edge function `admin-users` (super admin)**
   - Existe uma allowlist local antiga (`ALLOWED_EXACT_ORIGINS` / `ALLOWED_ORIGIN_PATTERNS`) que não inclui o domínio próprio. Hoje ela está definida mas não é mais usada para bloquear chamadas — o CORS real vem do helper compartilhado. Remover esse código morto para evitar que alguém reintroduza um filtro inconsistente no futuro.

3. **Links públicos em e-mails e notificações de pagamento**
   - `cart-recovery-cron`, `pagarme-create-pix-payment`, `pagarme-create-card-token-payment` e `pagarme-webhook` geram URLs fixas para `https://tasty-tables-now.lovable.app/...`. Quando o restaurante usa o domínio próprio, esses links levam o cliente de volta ao domínio errado.
   - Solução: usar o domínio público preferido do restaurante quando configurado e, na falta dele, cair para o domínio Lovable atual. Sem mudança de comportamento para quem não tem domínio próprio.

## Fora de escopo

- RLS, validações zod, audit log e CORS principal — já estão corretos.
- Webhooks de gateway (não dependem de CORS de browser).
- Trocar o Site URL principal do projeto.

## Como validar depois

- Login e Google OAuth a partir de `menutize.minhavitrinedigital.com.br` redirecionam de volta ao próprio domínio.
- Super admin consegue chamar `admin-users` (criar, banir, excluir) pelo domínio próprio sem erro de CORS.
- Geração de descrição com IA, upload de imagens, cardápio público, modo garçom, checkout, painel admin e superadmin operam normalmente pelo domínio próprio.
- E-mail de carrinho abandonado e link de acompanhamento de pedido Pagar.me chegam apontando para o domínio do restaurante.
