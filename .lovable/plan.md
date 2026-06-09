Plano para corrigir o fluxo de recuperação de senha e padronizar o domínio principal, com foco em segurança

1. Interceptar callbacks de autenticação antes de qualquer rota
- Criar um componente "AuthCallbackGuard" montado dentro do `BrowserRouter` que roda antes das rotas decidirem para onde ir.
- Verifica `window.location.hash` e `search` logo no carregamento:
  - Se houver `type=recovery`, `access_token` ou `code` de recuperação: força navegação para `/reset-password` mantendo o hash/token e impede redirecionamento automático para `/admin`, `/superadmin` ou `/auth`.
  - Se houver `error=access_denied` com `error_code=otp_expired` ou `error_description=Email+link+is+invalid+or+has+expired`: força navegação para `/reset-password?expired=1`, sem autenticar e sem cair em "acesso negado".
- Isso resolve os dois sintomas: link expirado caindo em `/auth` e link válido auto-logando o usuário sem mostrar tela de redefinição.

2. Endurecer a página `/reset-password`
- Ler parâmetros tanto do `hash` quanto da query string.
- Estados explícitos:
  - link válido de recuperação: mostra formulário de nova senha;
  - link expirado/inválido (`expired=1` ou erro detectado): mostra mensagem clara com botão para solicitar novo link;
  - sessão de recuperação ativa mas usuário tenta sair sem trocar senha: encerrar a sessão de recuperação automaticamente em `signOut` silencioso para não deixar token de recuperação ativo.
- Após sucesso: forçar `supabase.auth.signOut({ scope: 'global' })` opcional e redirecionar para `/auth` pedindo novo login com a senha nova (boa prática anti-sequestro de sessão).
- Validações de senha mais fortes no cliente: mínimo 8 caracteres, exigir letra e número, bloquear senhas óbvias; o servidor já valida via HIBP se habilitado.

3. Ativar proteção de senhas vazadas (HIBP) no backend de autenticação
- Habilitar verificação contra a base "Have I Been Pwned" para signup e troca de senha, evitando que usuários definam senhas comprometidas durante a recuperação.

4. Padronizar a URL canônica
- Manter `https://menutize.minhavitrinedigital.com.br` como URL única para links de recuperação, confirmação de email e qualquer link que saia para fora do navegador atual (QR Code, WhatsApp, garçom, cozinha, compartilhamento de cardápio).
- Atualizar metadados/JSON-LD do `index.html` para apontar para o domínio oficial e não mais para `tasty-tables-now.lovable.app`.

5. Configuração de Auth no backend
- Garantir que a "Site URL" do serviço de autenticação seja `https://menutize.minhavitrinedigital.com.br`.
- Garantir Redirect URLs permitidas:
  - `https://menutize.minhavitrinedigital.com.br/reset-password`
  - `https://menutize.minhavitrinedigital.com.br/auth`
  - `https://menutize.minhavitrinedigital.com.br/*`
- Sem isso, o serviço sobrescreve o `redirectTo` enviado pelo app e o link cai em URL interna do projeto, exatamente o que você está vendo.
- Não adicionar wildcards de preview/sandbox em produção para reduzir superfície de ataque.

6. Boas práticas de segurança aplicadas ao fluxo
- Não fazer login automático em callback de recuperação: usuário precisa obrigatoriamente passar pela tela de nova senha.
- Limitar tempo de validade do link (padrão do provedor, sem aumentar).
- Após trocar a senha: revogar refresh tokens existentes (`signOut global`) para invalidar sessões antigas em outros dispositivos.
- Rate limit no botão "Esqueci minha senha" no cliente (debounce + bloqueio temporário após N envios) para reduzir enumeração de emails, mantendo a mensagem genérica "se existir, enviaremos um link".
- Headers já existentes no `vercel.json` (HSTS, X-Frame-Options DENY, Referrer-Policy) cobrem clickjacking e leak de referer; manter.
- Considerar adicionar `Content-Security-Policy` básico em etapa futura (fora deste plano para não quebrar o app agora).

7. Validação final
- Pedir recuperação a partir do app no domínio oficial.
- Confirmar que o request sai com `redirect_to=https://menutize.minhavitrinedigital.com.br/reset-password`.
- Abrir o link válido: deve cair direto em `/reset-password` com o formulário, sem nunca passar por `/admin` ou `/auth`.
- Abrir um link expirado: deve cair em `/reset-password?expired=1` com a mensagem certa, sem "acesso negado".
- Após salvar a nova senha: sessões antigas invalidadas, usuário precisa logar de novo.

Observação sobre o domínio Vercel
- Hoje o backend de autenticação aparenta estar configurado para uma URL interna do Lovable, por isso o link cai em `eab559af-...lovableproject.com`. A mudança no código já passa o `redirectTo` correto, mas o passo 5 (Site URL e Redirect URLs no backend) é obrigatório, senão o servidor de Auth continua reescrevendo a URL e voltando para a interna.