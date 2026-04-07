

## Corrigir travamento ao mudar status do pedido (confirmado → preparando)

### Diagnóstico

Investiguei os triggers do banco, o enum `order_status`, e o código do componente. O banco está correto — triggers, enum e RLS não bloqueiam a atualização. O problema está no frontend:

1. **Erro de auth detectado**: O console mostra `Lock broken by another request with the 'steal' option` — isso é um conflito no refresh do token de autenticação do Supabase, que pode fazer requisições subsequentes falharem silenciosamente
2. **Estado `isPending` compartilhado**: A mutation `updateStatus` é única para toda a página. Se uma chamada fica "presa" por erro de auth, `isPending` permanece `true` e todos os botões de avançar ficam desabilitados indefinidamente
3. **Estado local do dialog desincronizado**: Ao clicar "Avançar" no dialog, o `selected` é atualizado localmente mas não reflete o resultado real da mutation — se a mutation falhar, o dialog mostra o status errado

### Correções em `src/pages/admin/Orders.tsx`

1. **Adicionar retry na mutation**: Configurar `retry: 2` no `useMutation` para que erros transientes de auth sejam recuperados automaticamente

2. **Resetar estado do dialog no `onSuccess`**: Atualizar o `selected` com os dados reais após a mutation confirmar sucesso, em vez de atualizar otimistamente antes da confirmação

3. **Tratar falha com rollback**: No `onError`, reverter o estado local do `selected` para o status anterior e mostrar o erro claramente

4. **Adicionar `onSettled`**: Garantir que o botão seja desbloqueado independentemente do resultado

### Detalhes técnicos

```typescript
// Mutation com retry e estado controlado
const updateStatus = useMutation({
  mutationFn: async ({ id, status }: { id: string; status: string }) => {
    const { error } = await supabase.from("orders").update({ status: status as any }).eq("id", id);
    if (error) throw error;
    return { id, status };
  },
  retry: 2,
  retryDelay: 1000,
  onSuccess: (data) => {
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
    toast({ title: "Status atualizado!" });
    // Atualizar selected com o status confirmado
    if (selected && selected.id === data.id) {
      setSelected(prev => prev ? { ...prev, status: data.status as any } : null);
    }
  },
  onError: (e) => {
    toast({ title: "Erro ao atualizar status", description: e.message, variant: "destructive" });
    // Forçar refetch para garantir estado correto
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  },
});

// No botão do dialog — remover a atualização otimista
onClick={() => {
  updateStatus.mutate({ id: selected.id, status: nextStatus[selected.status] });
  // NÃO mais: setSelected({ ...selected, status: ... })
}}
```

### Arquivo alterado
1. `src/pages/admin/Orders.tsx` — mutation com retry, remoção de update otimista, melhor tratamento de erros

