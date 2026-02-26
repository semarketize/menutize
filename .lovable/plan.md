

# Funcionalidades Pendentes do Menutize

## Status Atual
- **Implementado**: Design system, tabelas do banco, autenticação, layout admin com sidebar, rotas
- **Tudo placeholder**: Dashboard, Restaurante, Categorias, Produtos, Pedidos, Modo Garçom, Preview
- **Não existe**: Cardápio público, carrinho, checkout, acompanhamento de pedido, upload de imagens

## RLS — Correção Necessária
As policies ainda estão como `RESTRICTIVE` (conforme schema). Precisa dropar e recriar como `PERMISSIVE` para que admins consigam acessar dados.

---

## Plano de Implementação (6 etapas)

### Etapa 1: Corrigir RLS + Configurações do Restaurante
- Migration para recriar todas as RLS policies como PERMISSIVE
- Formulário completo de configurações: nome, CNPJ, telefone, endereço, logo/banner (upload com compressão), formas de pagamento, modos de atendimento, tempos de entrega/retirada, zonas de entrega, mesas, horários de funcionamento, modo garçom, Pixel/GTM
- Hook `useRestaurant` para carregar/salvar dados
- Componente de upload de imagem reutilizável

### Etapa 2: CRUD de Categorias + Produtos
- **Categorias**: listagem em tabela/cards, criar/editar via dialog, excluir com confirmação, reordenar, ativar/desativar, upload de imagem
- **Produtos**: listagem com filtro por categoria, criar/editar com formulário completo (preço, promoção com dias da semana, combo com grupos, option_groups com single/multiple/add_ons, destaque, estoque), upload de imagem, ativar/desativar

### Etapa 3: Dashboard com Dados Reais
- Cards de resumo com queries reais (vendas do dia, pedidos pendentes, produtos ativos, total do mês)
- Lista de pedidos recentes
- Gráfico de vendas dos últimos 7 dias com Recharts

### Etapa 4: Cardápio Público + Carrinho
- Rotas: `/menu/:restaurantId/delivery` e `/menu/:restaurantId/mesa`
- Header com logo/banner do restaurante
- Navegação por categorias (scroll horizontal)
- Grid de produtos com imagem, preço, badge de promoção
- Modal de produto com opções/variações/adicionais
- CartContext para gerenciar estado do carrinho
- CartSidebar com itens, quantidades, subtotal/total

### Etapa 5: Checkout + Acompanhamento de Pedido
- Checkout delivery: nome, telefone, endereço, CEP, forma de pagamento
- Checkout mesa: nome, número da mesa (auto via URL param)
- Inserção do pedido no banco
- Tela de acompanhamento com número do pedido e status em tempo real (Supabase Realtime)

### Etapa 6: Gerenciamento de Pedidos (Admin) + Modo Garçom
- **Pedidos admin**: listagem com filtros (status, tipo), detalhes em dialog, atualização de status, impressão de recibo
- **Modo Garçom**: tela de acesso com código, dashboard com mesas e status, criar pedidos de mesa
- **Preview do cardápio**: iframe ou componente reutilizável mostrando o cardápio público

