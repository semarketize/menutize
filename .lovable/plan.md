## Problema

Ao errar email/senha no login, a UI fica travada na tela "Verificando acesso..." e só sai recarregando a página. O toast de erro aparece, mas o formulário não volta — só o botão "Voltar" funciona.

## Causa

Em `src/contexts/AuthContext.tsx`, a função `signIn` faz:

```ts
syncModeRef.current = "blocking";
setAccessState("resolving");
setLoading(true);
const { error } = await supabase.auth.signInWithPassword({ email, password });
if (error) throw error;
```

Quando as credenciais estão erradas, o Supabase retorna erro **sem** disparar `onAuthStateChange` (o usuário continua `null`). Como `user?.id` não muda, o `useEffect` que reconcilia papéis não roda novamente — então `accessState` permanece `"resolving"` e `loading` continua `true` para sempre.

A página `src/pages/Auth.tsx` renderiza `<LoadingScreen message="Verificando acesso..." />` enquanto `loading || !isResolvedAccessState(accessState)`, prendendo o usuário nessa tela.

A mesma armadilha existe em `signOut` (menos visível porque normalmente sucede).

## Correção

Em `src/contexts/AuthContext.tsx`, fazer o `signIn` (e `signOut`) restaurar o estado quando der erro, voltando para `"anonymous"` e `loading=false` se o usuário ainda está nulo:

```ts
const signIn = async (email: string, password: string) => {
  syncModeRef.current = "blocking";
  setAccessState("resolving");
  setLoading(true);
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  } catch (err) {
    // Falhou: nenhum onAuthStateChange dispara, então liberamos manualmente.
    setAccessState("anonymous");
    setLoading(false);
    syncModeRef.current = "background";
    throw err;
  }
};
```

Aplicar o mesmo padrão defensivo ao `signOut` (try/finally que garante `loading=false`).

## Resultado esperado

- Credenciais erradas → toast "Erro ao entrar" aparece, formulário volta imediatamente, usuário pode tentar de novo sem recarregar.
- Login correto → comportamento atual preservado (o `onAuthStateChange` assume e leva ao destino certo).

## Arquivo afetado

- `src/contexts/AuthContext.tsx` (apenas as funções `signIn` e `signOut`).