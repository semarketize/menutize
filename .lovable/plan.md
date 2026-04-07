## Mover botão de promoções do banner para ao lado do "Ver mais"

### O que muda

O badge de promoções que hoje fica sobreposto no canto superior esquerdo do banner (linha 222-229) será removido de lá e reposicionado ao lado do botão "Ver mais" depois do elemento de divisória, na linha do cabeçalho do restaurante (linha 247-249). O novo botão terá mais destaque visual e texto com "P" maiúsculo ("Promoções").

### Alteração em `src/pages/PublicMenu.tsx`

1. **Remover** o bloco do promo badge absoluto no banner (linhas 222-229)
2. **Adicionar** o botão de promoções na mesma linha do "Ver mais" (após o separador vertical), com estilo de destaque:

```tsx
<div className="flex items-center gap-2 mt-2 text-xs">
  <button onClick={() => setInfoSheetOpen(true)} className="...">
    Ver mais <ChevronRight className="h-3 w-3" />
  </button>
  {promoCount > 0 && !isDineIn && (
    <>
      <div className="h-4 w-px bg-gray-300" />
      <button
        onClick={() => setSalesOpen(true)}
        className="flex items-center gap-1 px-3 py-1 rounded-full bg-pink-600 text-white text-xs font-semibold shadow-sm hover:bg-pink-700 transition-colors"
      >
        <Tag className="h-3 w-3" />
        {promoCount} Promoções
      </button>
    </>
  )}
</div>
```

O botão fica com fundo rosa/pink, texto branco, tamanho levemente maior que o badge antigo, e "Promoções" com P maiúsculo. O banner ficará mais limpo sem sobreposição.