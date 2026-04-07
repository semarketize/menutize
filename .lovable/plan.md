

## Adicionar dropdown de mudança de status direto na tabela de pedidos

### O que muda

Na coluna "Status" da tabela de pedidos (`src/pages/admin/Orders.tsx`), o texto estático do status será substituído por um `Select` inline. Ao clicar, o admin vê todos os status possíveis e pode mudar diretamente, sem precisar abrir o modal de detalhes.

### Alteração em `src/pages/admin/Orders.tsx`

**Substituir o conteúdo da célula de Status (linhas 428-432)** de:
```tsx
<TableCell>
  <div className="flex items-center text-xs">
    <span className={`status-dot status-dot-${o.status}`} />
    {statusLabels[o.status]}
  </div>
</TableCell>
```

Para um `Select` compacto:
```tsx
<TableCell>
  <Select
    value={o.status}
    onValueChange={(newStatus) => updateStatus.mutate({ id: o.id, status: newStatus })}
    disabled={isOrderBusy(o.id)}
  >
    <SelectTrigger className="h-7 w-[130px] text-xs border-none bg-transparent px-1 gap-1">
      <span className={`status-dot status-dot-${o.status}`} />
      {statusLabels[o.status]}
    </SelectTrigger>
    <SelectContent>
      {Object.entries(statusLabels).map(([key, label]) => (
        <SelectItem key={key} value={key} className="text-xs">
          <span className={`status-dot status-dot-${key}`} />
          {label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
</TableCell>
```

O componente `Select` já está importado no arquivo. A mutation `updateStatus` já existe e será reutilizada. O `disabled` previne cliques durante atualizações em andamento.

### Arquivo alterado
- `src/pages/admin/Orders.tsx` — trocar texto estático por Select inline na coluna Status

