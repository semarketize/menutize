Plano de correção segura para recuperação de senha

1. Bloquear auto-login durante recuperação
- Criar um guard global de callback de autenticação antes das rotas protegidas.
- Se a URL tiver `type=recovery`, `access_token`, `refresh_token`, `code` ou erro de OTP expirado, o app vai interceptar antes de qualquer redirecionamento para `/admin`.
- Links válidos serão enviados somente para `/reset-password`, mantendo os parâmetros necessários para trocar a senha.
- Links expirados/inválidos serão enviados para `/reset-password?expired=1`, limpando tokens/erros da URL para evitar vazamento em histórico/referrer.

2. Endurecer a página `/reset-password`
- A página só permitirá troca de senha quando estiver em fluxo real de recuperação ou configuração inicial autorizada.
- Não vai redirecionar para o painel após clicar no link do email.
- Depois de salvar a nova senha, fará logout global para revogar a sessão temporária criada pelo link de recuperação e obrigará login normal com a nova senha.
- Mensagens serão separadas para link expirado, link inválido e senha atualizada.
- A senha exigirá no mínimo 8 caracteres com letra e número.

3. Impedir redirecionamento indevido na tela `/auth`
- Ajustar a regra que hoje manda qualquer usuário autenticado para o painel.
- Durante callback de recuperação, `/auth` não poderá tratar a sessão temporária como login administrativo válido.
- Isso evita exatamente o caso reportado: alguém pedir recuperação, clicar no email e entrar direto no sistema sem trocar senha.

4. Fixar domínio correto dos emails
- Manter o domínio canônico de recuperação como:
  `https://menutize.minhavitrinedigital.com.br`
- Todos os `redirectTo` de recuperação de senha apontarão para:
  `https://menutize.minhavitrinedigital.com.br/reset-password`
- Atualizar metadados/canonical antigos que ainda apontam para `https://tasty-tables-now.lovable.app`.

5. Configurar o backend de autenticação
- Ajustar a configuração de autenticação para usar `https://menutize.minhavitrinedigital.com.br` como URL principal.
- Adicionar URLs permitidas de redirecionamento para:
  - `https://menutize.minhavitrinedigital.com.br/reset-password`
  - `https://menutize.minhavitrinedigital.com.br/auth`
  - `https://menutize.minhavitrinedigital.com.br/*`
- Habilitar verificação de senhas vazadas, para bloquear senhas comprometidas em recuperação/troca de senha.

6. Validação de segurança
- Verificar que o scanner atual não tem achados abertos antes da alteração final.
- Testar os cenários principais no código:
  - link válido não entra no painel; abre formulário de nova senha;
  - link expirado não autentica; mostra aviso de link expirado;
  - após trocar senha, sessão temporária é encerrada;
  - próximo acesso exige login normal com a senha nova;
  - emails deixam de apontar para `tasty-tables-now.lovable.app`.

Observação importante
- O projeto ainda não tem domínio customizado configurado no Lovable; o domínio informado parece ser externo/Vercel. Mesmo assim, a autenticação pode e deve aceitar esse domínio como destino dos emails. Se a grafia correta for diferente de `menutize.minhavitrinedigital.com.br`, preciso ajustar exatamente para o domínio correto antes de aplicar.