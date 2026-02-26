## Plano: Onboarding + Melhorias de UX no Painel Admin

### 1. Renomear itens do menu lateral (`AdminSidebar.tsx`)

- "Restaurante" → "Configurações" (ícone: Settings)
- "Operação" (tab em Restaurant.tsx) → "Informações" (ícone: Info)
- "Integrações" (tab em Restaurant.tsx) → "Marketing" (ícone: Gráfico)

### 2. Renomear tabs em `Restaurant.tsx`

- Tab "operations" label: "Operação" → "Informações"
- Tab "integrations" label: "Integrações" → "Marketing"
- Ícone de "Integrações" (Eye) → Megaphone ou BarChart3

### 3. Criar componente de Onboarding (`src/components/admin/Onboarding.tsx`)

Wizard em etapas com progress bar, exibido no Dashboard quando `!restaurant` (primeiro acesso):

**Etapa 1 - Dados Básicos:** Nome, telefone, descrição, CNPJ (campos obrigatórios: nome e telefone)
**Etapa 2 - Imagens:** Upload de logo e banner (opcional, pode pular)
**Etapa 3 - Endereço:** Endereço completo
**Etapa 4 - Atendimento:** Modo de delivery (delivery/retirada/mesa/todos), tempos estimados, quantidade de mesas
**Etapa 5 - Pagamento:** Métodos aceitos, pedido mínimo

Ao finalizar: chama `saveRestaurant()` com todos os dados e redireciona para o Dashboard com dados reais. O onboarding desaparece permanentemente pois `restaurant` passa a existir.

### 4. Atualizar Dashboard (`Dashboard.tsx`)

- Substituir o card vazio "Configure seu restaurante em Configurações..." pelo componente `<Onboarding />`.
- Quando `restaurant` existe, mostra o dashboard normal (sem mudanças).

### 5. Detalhes técnicos

- Sem migrations necessárias - usa a mesma tabela `restaurants`.
- O hook `useRestaurant` já tem `saveRestaurant` que faz upsert.
- O onboarding reutiliza os mesmos campos do formulário de Restaurant.tsx.
- Componente Progress (já existe) será usado para barra de progresso.
- Estado das etapas gerenciado localmente com `useState`.