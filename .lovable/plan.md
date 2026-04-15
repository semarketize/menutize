

# Melhorias Avancadas no CRM — Personalizacao e Inteligencia

## Problemas Atuais Identificados

1. **Cupom generico no perfil do cliente**: O botao "Enviar Cupom" cria cupom fixo de 10% sem opcao de configurar tipo, valor, validade ou uso maximo
2. **Mensagens sem personalizacao rica**: Templates usam apenas `{nome}`, mas nao incluem ultimo produto pedido, ticket medio, dias sem comprar, etc.
3. **Tags sem sugestoes**: Campo de tags e completamente livre, sem tags pre-definidas para facilitar o uso
4. **Falta de dados comportamentais no perfil**: Nao mostra dia/horario preferido, canal preferido (delivery/retirada/mesa), intervalo medio entre pedidos
5. **Campanhas nao integradas com cupons existentes**: Nao permite selecionar cupom ja criado na pagina de Cupons
6. **Sem variavel de personalizacao alem do nome**: Mensagens nao podem incluir ultimo produto, valor gasto, dias de ausencia

## O Que Sera Implementado

### 1. Dados Comportamentais Enriquecidos no Perfil
Calcular e exibir no perfil do cliente:
- **Dia da semana preferido** (ex: "Sexta-feira")
- **Horario preferido** (ex: "19h-21h")
- **Canal preferido** (Delivery, Retirada, Mesa)
- **Intervalo medio entre pedidos** (em dias)
- **Dias desde o ultimo pedido**
- **Ultimo produto pedido** (nome e data)
- **Forma de pagamento preferida**

### 2. Dialog de Cupom Personalizado no Perfil
Substituir o botao fixo "Enviar Cupom" por um dialog completo que permite:
- Escolher tipo: percentual ou valor fixo
- Definir valor do desconto
- Definir validade (dias)
- Definir uso maximo
- Pedido minimo
- Ou selecionar um cupom ja existente da pagina de Cupons
- Preview da mensagem WhatsApp com o cupom antes de enviar

### 3. Variaveis de Personalizacao nas Mensagens
Adicionar variaveis alem de `{nome}`:
- `{ultimo_produto}` — nome do ultimo item pedido
- `{dias_ausente}` — dias desde o ultimo pedido
- `{ticket_medio}` — ticket medio formatado
- `{total_pedidos}` — numero de pedidos
- `{dia_preferido}` — dia da semana que mais pede

Exibir lista de variaveis disponiveis no CampaignDialog e no dialog de mensagem individual.

### 4. Tags Pre-definidas com Sugestoes
Oferecer tags sugeridas clicaveis:
- "VIP", "Corporativo", "Alergia", "Vegano", "Reclamou", "Influenciador", "Aniversariante"
- Manter campo livre para tags customizadas

### 5. Mensagem Individual Personalizada no Perfil
Alem do botao "Mensagem" que envia texto generico, abrir dialog com:
- Template editavel pre-preenchido com variaveis do cliente
- Preview com valores reais substituidos
- Historico de mensagens/campanhas enviadas

### 6. Integracao Campanhas com Cupons Existentes
No CampaignDialog, adicionar opcao de:
- Selecionar cupom existente ativo
- Ou criar cupom novo inline (com mesmas opcoes do dialog de cupons)
- Codigo do cupom inserido automaticamente na mensagem

## Arquivos a Modificar

1. **`src/hooks/useCRM.ts`** — Adicionar calculo de dados comportamentais (dia preferido, horario, canal, intervalo, ultimo produto, forma de pagamento)
2. **`src/components/admin/CustomerProfile.tsx`** — Novo card de comportamento, dialog de cupom personalizado, dialog de mensagem com variaveis, tags sugeridas
3. **`src/components/admin/CampaignDialog.tsx`** — Variaveis de personalizacao, selecao de cupom existente, preview de mensagem
4. **`src/hooks/useCRM.ts`** — Nova interface `CustomerBehavior` com campos enriquecidos

## Detalhes Tecnicos

- Dados comportamentais calculados client-side a partir dos pedidos ja carregados (sem query adicional)
- Query de cupons existentes via `supabase.from("coupons").select("*").eq("restaurant_id", rid).eq("is_active", true)` adicionada ao `useCRM` ou feita inline no dialog
- Substituicao de variaveis feita com regex simples antes de montar o link `wa.me`
- Nenhuma alteracao de schema necessaria — tudo reutiliza dados existentes

