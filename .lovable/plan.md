

## Gerar descrições de produtos com IA

### Resumo

Adicionar um botão "Gerar com IA" ao lado do campo de descrição no dialog de produto. Ao clicar, abre um pequeno modal/popover de briefing onde o admin pode informar detalhes extras (ingredientes, tipo de preparo, diferenciais). A IA gera uma descrição curta, sensorial e atrativa que é inserida no campo de descrição.

### Arquitetura

```text
[ProductDialog] → botão "✨ Gerar com IA"
       ↓ (popover com briefing)
[Edge Function: generate-description]
       ↓
[Lovable AI Gateway] → resposta com descrição
       ↓
[Campo descrição preenchido automaticamente]
```

### Alterações

**1. Nova Edge Function `supabase/functions/generate-description/index.ts`**
- Recebe: `name` (nome do produto), `price`, `category` (opcional), `briefing` (texto livre do admin com detalhes extras)
- System prompt focado em criar descrições curtas (máx 2 frases), sensoriais, que gerem desejo, em português brasileiro, para cardápio digital
- Usa Lovable AI Gateway com modelo `google/gemini-3-flash-preview`
- Retorna JSON `{ description: string }`
- CORS headers, validação de input com checagem básica

**2. `src/components/admin/ProductDialog.tsx`**
- Adicionar botão "✨ Gerar com IA" abaixo do campo de descrição na aba "Básico"
- Ao clicar, abre um Popover/Dialog pequeno com:
  - Campo de texto "Briefing" (placeholder: "Ex: feito na brasa, queijo cheddar derretido, pão artesanal...")
  - Botão "Gerar descrição"
- Ao gerar, chama a edge function passando o nome, preço, categoria e briefing
- Exibe loading no botão enquanto processa
- Ao receber, preenche o campo `description` do form com `form.setValue("description", result)`
- Se já houver descrição, o admin pode optar por substituir ou manter

### Prompt da IA (system)

> "Você é um copywriter especializado em cardápios digitais de restaurantes. Crie descrições CURTAS (máximo 2 frases, até 150 caracteres) que despertem desejo sensorial no cliente. Use linguagem criativa, evocando sabores, texturas e aromas. Não use emojis. Responda APENAS com a descrição, sem aspas."

### Fluxo do usuário

1. Admin abre o dialog de produto (novo ou edição)
2. Preenche o nome e outros dados
3. Clica em "✨ Gerar com IA"
4. Popover abre com campo de briefing
5. Admin escreve detalhes extras (opcional)
6. Clica em "Gerar"
7. Descrição aparece no campo, pronta para editar ou salvar

