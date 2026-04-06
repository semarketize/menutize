

## Refatoracao Completa do Modo Garcom

### Resumo
Reescrever o Modo Garcom com tres mudancas estruturais: (1) pagina publica acessivel por link sem login, (2) fluxo guiado onde mesa e selecionada antes do cardapio, (3) gestao de mesas com status ocupada/livre e fechamento de conta.

### Problemas Identificados
- Garcom precisa fazer login no admin para acessar
- Pode adicionar produtos sem selecionar mesa antes
- Pedidos da mesa nao mostram nome do cliente nem numero da mesa
- Nao ha como fechar/liberar mesa
- Mesas nao indicam se estao ocupadas
- Fluxo confuso entre abas cardapio/pedidos

### Arquivos

#### 1. Novo: `src/pages/WaiterPublic.tsx` - Pagina publica do modo garcom
- Rota: `/waiter/:restaurantId` (sem necessidade de login no admin)
- Tela de codigo de acesso (mesmo codigo atual)
- Apos autenticacao, exibe a interface completa do garcom
- Toda logica movida para ca, independente do painel admin

#### 2. Editado: `src/App.tsx` - Adicionar rota publica
- Nova rota `/waiter/:restaurantId` apontando para `WaiterPublic`

#### 3. Editado: `src/pages/admin/WaiterMode.tsx` - Simplificar para painel de gestao
- Remover toda a logica de cardapio/pedidos
- Exibir apenas: link do modo garcom para copiar, configuracoes (codigo, numero de mesas), e visao geral de mesas ocupadas
- Botao "Copiar link do Garcom" para compartilhar

#### 4. Novo: `src/components/waiter/TableSelector.tsx` - Seletor visual de mesas
- Grid de mesas com indicador de status (livre = verde, ocupada = laranja/vermelho)
- Consulta pedidos ativos por mesa para determinar status
- Ao selecionar mesa ocupada, mostra resumo da conta
- Ao selecionar mesa livre, abre cardapio para novo pedido

#### 5. Novo: `src/components/waiter/WaiterCart.tsx` - Carrinho do garcom
- Barra fixa no bottom com total e botao enviar
- Lista de itens com edicao de quantidade
- Ao enviar, dialog pede nome do cliente e confirma

#### 6. Novo: `src/components/waiter/TableAccount.tsx` - Conta/fechamento da mesa
- Lista todos pedidos ativos da mesa agrupados
- Mostra nome do cliente, itens, total geral da mesa
- Botao "Fechar mesa" que marca todos pedidos como "delivered" e libera a mesa
- Opcao de adicionar mais itens (volta ao cardapio)

### Fluxo do Garcom (novo)

```text
Link compartilhado → Codigo de acesso → Grid de Mesas
                                            │
                    ┌───────────────────────┼──────────────────┐
                    ▼                       ▼                  ▼
              Mesa Livre            Mesa Ocupada         Mesa Ocupada
              (verde)               (laranja)            (clique)
                │                       │                    │
                ▼                       ▼                    ▼
           Cardapio               Conta da Mesa         Adicionar itens
           + Carrinho             (todos pedidos)       (volta ao cardapio)
                │                       │
                ▼                       ▼
         Enviar Pedido            Fechar Mesa
         (mesa fica ocupada)      (liberar)
```

### Detalhes tecnicos
- Rota publica `/waiter/:restaurantId` busca restaurante por ID sem autenticacao (RLS ja permite SELECT publico em restaurantes ativos)
- Cardapio so aparece apos selecionar mesa - sem mesa, mostra overlay com instrucao
- Mesas ocupadas determinadas por query: pedidos com `table_number = X` e status in (pending, confirmed, preparing, ready)
- Fechar mesa = UPDATE todos pedidos da mesa para status "delivered"
- INSERT de pedidos via garcom usa status "confirmed" (ja funciona com RLS existente que permite insert com status pending - precisaremos ajustar)
- Link do garcom exibido na pagina admin WaiterMode com botao copiar

### Sem migracao SQL necessaria
- RLS de orders ja permite INSERT publico com status pending
- RLS de orders ja permite SELECT publico
- Ajustaremos o INSERT do garcom para usar status "pending" em vez de "confirmed" para compatibilidade com RLS, e o admin confirma depois (ou criamos uma RLS policy nova)

### Consideracao sobre RLS
O INSERT publico de orders exige `status = 'pending'`. O modo garcom atual insere como "confirmed". Duas opcoes:
- Opcao A: Inserir como "pending" e admin confirma (mais seguro)
- Opcao B: Criar nova migration com policy permitindo insert com status "confirmed" quando vem de garcom

Recomendo Opcao A por simplicidade.

