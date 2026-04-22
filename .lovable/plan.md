
Objetivo: fazer a criação de usuário no painel de Super Admin voltar a funcionar de forma confiável, corrigindo o erro de chamada da Edge Function e endurecendo o contrato de autenticação/CORS do fluxo.

1. Corrigir a causa raiz da falha da Edge Function
- Ajustar `supabase/functions/admin-users/index.ts` porque o erro reportado no front é “Failed to send a request to the Edge Function”, o que indica falha antes mesmo do backend responder normalmente.
- Hoje a função usa uma allowlist rígida de origens:
  - `https://tasty-tables-now.lovable.app`
  - `https://id-preview--...lovable.app`
  - `http://localhost:8080`
- O preview atual está rodando em domínio `*.lovableproject.com`, que não está na lista, então a chamada do navegador pode falhar por CORS.
- Reescrever o CORS para aceitar corretamente os domínios ativos do projeto e incluir os headers em todas as respostas, inclusive erros e preflight.

2. Padronizar CORS do jeito mais seguro e estável
- Substituir a implementação manual frágil por um contrato consistente na função:
  - tratar `OPTIONS` explicitamente
  - devolver `Access-Control-Allow-Origin` para os domínios válidos do ambiente atual
  - garantir `Access-Control-Allow-Headers` compatível com o `supabase.functions.invoke()`
- Se o projeto continuar usando allowlist, incluir também:
  - domínio preview atual `*.lovableproject.com`
  - possíveis variantes de preview/publicação realmente usadas no projeto
- Alternativa preferencial: centralizar um helper de CORS no próprio arquivo da função para evitar divergência entre sucesso/erro.

3. Endurecer autenticação e validação da função
- Manter o padrão de dois clients:
  - client com contexto do usuário para validar sessão/role
  - client service role para operações administrativas
- Melhorar `verifySuperAdmin()` para retornar erro claro quando:
  - header `Authorization` estiver ausente
  - token não puder ser validado
  - usuário não tiver role `super_admin`
- Validar body do `POST` antes de executar a ação:
  - `action`
  - `email`
  - `password`
  - `full_name`
  - `user_id`
- Isso evita 500 genérico quando o problema for payload inválido.

4. Melhorar robustez da ação de criação de usuário
- Revisar o bloco `action === "create"` em `supabase/functions/admin-users/index.ts`.
- Garantir resposta semântica para cenários comuns:
  - email já existe
  - senha inválida
  - erro de configuração do backend
  - erro inesperado do provider de autenticação
- Retornar payload claro como:
  - `success`
  - `error`
  - `message`
- Assim o frontend deixa de exibir erro genérico de transporte quando houver erro funcional real.

5. Melhorar feedback do frontend no Super Admin
- Ajustar `src/pages/superadmin/SuperUsers.tsx` para tratar melhor respostas da função:
  - diferenciar erro de rede/CORS de erro de negócio
  - mostrar mensagem legível para “email já cadastrado”, “sem permissão”, “sessão expirada” etc.
- Após sucesso:
  - fechar modal
  - limpar campos
  - invalidar `["super-users"]`
- Em falha:
  - preservar os dados digitados
  - manter loading consistente
  - exibir mensagem retornada pela função quando disponível

6. Corrigir o warning secundário do modal em `/superadmin/users`
- Há um warning no console: “Function components cannot be given refs” envolvendo `DialogFooter`.
- Revisar `src/pages/superadmin/SuperUsers.tsx` e o uso dos componentes de `Dialog`/`AlertDialog` para identificar se algum componente customizado está sendo passado onde o Radix espera elemento com ref.
- Isso não parece ser a causa direta da falha da Edge Function, mas vale corrigir no mesmo fluxo porque afeta a estabilidade da tela de usuários.

7. Verificação após implementação
- Testar criação de usuário pelo painel `/superadmin/users`.
- Confirmar que:
  - a chamada para `admin-users` sai do navegador sem erro de transporte
  - a função responde 200/4xx com JSON válido
  - o toast mostra sucesso ou mensagem funcional correta
  - a lista de usuários é atualizada após criação
- Revalidar também ações já existentes da mesma função:
  - listar usuários
  - bloquear/desbloquear
  - excluir
- Isso é importante porque todas dependem do mesmo contrato de CORS/autenticação.

8. Arquivos principais a ajustar
- `supabase/functions/admin-users/index.ts`
- `src/pages/superadmin/SuperUsers.tsx`

9. Problema identificado
- O sintoma atual não aponta para falha de lógica de criação em si, e sim para falha de chamada da Edge Function.
- A causa mais provável é CORS/origem não autorizada, porque a função `admin-users` só aceita alguns domínios antigos, enquanto o preview atual usa `lovableproject.com`.
- Como resultado, o navegador bloqueia a requisição e o frontend recebe “Failed to send a request to the Edge Function”.

10. Resultado esperado
- O Super Admin conseguirá criar usuários normalmente pelo painel.
- A função `admin-users` ficará compatível com preview e produção.
- Erros futuros deixarão de aparecer como falha genérica da Edge Function e passarão a ser mostrados de forma clara e acionável.
