

# Menutize - Sistema de Cardápio Digital 🍽️

Sistema completo de cardápio digital para restaurantes com delivery, retirada e consumo na mesa.

## Fase 1: Fundação e Design System
- Configurar tema de cores (laranja, creme, marrom quente) no Tailwind e CSS variables
- Copiar a logo do Menutize para o projeto
- Instalar Framer Motion (reserva para uso futuro) e browser-image-compression

## Fase 2: Backend com Lovable Cloud (Supabase)
- Criar tabelas: `restaurants`, `categories`, `products`, `orders`
- Criar tabela `profiles` com trigger de auto-criação no signup
- Criar tabela `user_roles` com enum (`admin`, `user`) e função `has_role()` (security definer)
- Configurar RLS em todas as tabelas:
  - Admins: leitura/escrita total
  - Público: leitura de categorias/produtos ativos, criação de pedidos
- Configurar Storage buckets para logos, banners e imagens de produtos

## Fase 3: Autenticação e Layout Admin
- Tela de login/cadastro com email/senha
- Layout administrativo com sidebar responsiva (collapsible)
  - Itens: Dashboard, Restaurante, Categorias, Produtos, Pedidos, Modo Garçom, Preview
- Proteção de rotas admin (verificação de role)

## Fase 4: Painel Administrativo
- **Dashboard**: Cards de resumo (vendas do dia, pedidos pendentes, itens mais vendidos), gráficos com Recharts
- **Configurações do Restaurante**: Formulário completo (nome, CNPJ, telefone, logo/banner upload, formas de pagamento, modos de atendimento, horários de funcionamento, zonas de entrega, mesas, modo garçom, integração Pixel/GTM)
- **Categorias**: CRUD com nome, descrição, imagem, ordem, ativo/inativo
- **Produtos**: CRUD completo com preço, promoções (fixas ou por dia da semana), combos, grupos de opções (escolha única, múltipla, adicionais), destaque, controle de estoque
- **Pedidos**: Listagem com filtros por status/tipo, detalhes do pedido, atualização de status (pendente → confirmado → preparando → pronto → entregue/cancelado), impressão de recibo

## Fase 5: Cardápio Público (Cliente)
- **Página do cardápio** (`/menu/:restaurantId`): Header com logo/banner, categorias navegáveis, grid de produtos com imagem, nome, preço e badge de promoção
- **Rotas separadas** para delivery (`/menu/:id/delivery`) e mesa (`/menu/:id/mesa?table=X`)
- **Modal de produto**: Imagem, descrição, opções/variações/adicionais com lógica de seleção, campo de observações, botão adicionar
- **Carrinho lateral (CartSidebar)**: Itens com quantidade editável, variações exibidas, subtotal/total, botão finalizar

## Fase 6: Checkout e Acompanhamento
- **Checkout Delivery/Retirada**: Nome, telefone, endereço + CEP (delivery), forma de pagamento, confirmação
- **Checkout Mesa**: Nome, número da mesa (auto-preenchido via URL)
- **Tela de acompanhamento**: Número do pedido, status em tempo real via Supabase Realtime, tempo estimado

## Fase 7: Modo Garçom
- Tela de acesso com código do restaurante
- Dashboard do garçom: visualização de mesas, status, pedidos em andamento
- Capacidade de criar pedidos e adicionar itens a mesas existentes

## Fase 8: Funcionalidades Extras
- Preview do cardápio para o admin
- Compressão automática de imagens no upload
- Design responsivo (mobile-first para cardápio público)
- QR Code por mesa para acesso direto

