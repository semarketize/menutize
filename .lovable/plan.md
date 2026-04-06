## Analise Completa: O que Falta e o que Pode Melhorar no Menutize

Apos analisar todo o codebase, aqui esta um diagnostico completo do que ja funciona, o que falta para estar "pronto para uso" e o que elevaria o sistema a um nivel de excelencia. SEM ALTERAÇÕES VISUAIS NO DESIGN/LAYOUT PADRÃO DOS CARDÁPIOS

---

### O QUE JA FUNCIONA BEM

- Cadastro de restaurante, categorias e produtos (com combos, opcoes, promocoes)
- Cardapio publico (delivery e mesa) com carrinho e checkout
- Acompanhamento de pedido em tempo real (Realtime)
- Gestao de pedidos com Kanban + tabela
- Modo garcom com link publico e acumulo de itens por mesa
- QR Codes para mesas
- Relatorios com graficos e filtros por periodo
- Notificacoes sonoras de novos pedidos
- Horarios de funcionamento com multiplos turnos
- Super admin para gestao da plataforma

---

### PARTE 1: O QUE FALTA PARA ESTAR PRONTO PARA USO (Prioridade Alta)

#### 1.1 Impressao de Pedidos / Comanda

- O dono de restaurante precisa imprimir pedidos para a cozinha
- Criar funcao de imprimir comanda (formato compacto 80mm) ao receber pedido
- Botao "Imprimir" na pagina de pedidos e no dialog de detalhes

#### 1.2 Historico de Pedidos com Filtros Avancados

- Atualmente a pagina Orders so mostra pedidos ativos
- Falta um filtro por data, por tipo de pedido (delivery/mesa/retirada), e busca por nome/telefone do cliente
- Opcao de exportar para CSV/Excel

#### 1.3 Notificacao Sonora Configuravel

- O admin deveria poder escolher o som de notificacao ou desativar
- Configuracao de volume

#### 1.4 Whatsapp como Canal de Comunicacao

- Botao no pedido para abrir conversa no WhatsApp com o cliente (usando o telefone do pedido)
- Envio automatico de link de acompanhamento do pedido via WhatsApp (numero do restaurante) - isso fica para o futuro

#### 1.5 Pausa de Produto / Indisponivel

- Alem de ativar/desativar, ter um botao rapido "Pausar produto" que marca como indisponivel temporariamente sem desativar
- Util para quando acaba um ingrediente durante o expediente

---

### PARTE 2: MELHORIAS DE EXPERIENCIA (Prioridade Media)

#### 2.1 Onboarding Guiado (Wizard)

- Quando o admin entra pela primeira vez, mostrar um wizard passo-a-passo:
  1. Dados do restaurante
  2. Criar primeira categoria
  3. Adicionar primeiro produto
  4. Ativar cardapio
- Com progress bar e dicas visuais

#### 2.2 Dashboard com Metricas em Tempo Real

- Cards animados atualizando em tempo real (faturamento do dia, pedidos ativos)
- Grafico de pedidos por hora do dia atual
- Indicador visual de "restaurante aberto/fechado" no topo

#### 2.3 Avaliacao do Cliente

- Apos pedido entregue, enviar link para avaliacao (1-5 estrelas + comentario)
- Mostrar media de avaliacoes no dashboard
- Modulo de avaliacoes no admin para ver feedback

#### 2.4 Cupons de Desconto

- Criar cupons (percentual ou valor fixo) com data de validade
- Cliente aplica cupom no checkout
- Tabela de cupons no admin com relatorio de uso

#### 2.5 Programa de Fidelidade Simples

- A cada X pedidos, o cliente ganha desconto no proximo
- Baseado no telefone do cliente
- Mostrar progresso para o cliente no acompanhamento

#### 2.6 Taxas de Entrega por Zona/Bairro

- Atualmente delivery_fee e unico
- Permitir configurar zonas de entrega com taxas diferentes por faixa de CEP ou bairro
- Calculo automatico no checkout
- Integração com API de CEP para preenchimento automático e cálculo de frete,
- Possibilidade de colocar frete padrão com preço fixo ou frete a combinar

#### 2.7 Tempo Estimado Dinamico

- Calcular tempo estimado baseado na quantidade de pedidos na fila
- Exibir para o cliente: "Tempo estimado: ~45min (3 pedidos na frente)"

---

### PARTE 3: DIFERENCIAIS QUE ENCANTAM (Prioridade Baixa, Alto Impacto)

#### 3.1 Tema/Cores Personalizaveis do Cardapio (essa alteração pode ser feita sem mudar a estrutura padrão atual do layout)

- Admin escolhe cor primaria, secundaria e estilo do cardapio
- O cardapio publico reflete as cores do restaurante
- Fortalece a marca do cliente

#### 3.2 Relatorio de Produtos sem Venda

- Mostrar produtos que nao vendem ha X dias
- Sugestao de remover ou criar promocao

#### 3.4 Integracao com Impressora Termica

- Suporte a impressoras termicas via Web USB/Bluetooth
- Impressao automatica ao receber pedido

#### 3.5 Multi-idioma

- Suporte a ingles e espanhol no cardapio publico
- Util para restaurantes em areas turisticas

---

### RECOMENDACAO DE IMPLEMENTACAO POR ORDEM


| Prioridade | Feature                                 | Impacto                 |
| ---------- | --------------------------------------- | ----------------------- |
| 1          | Impressao de comanda                    | Essencial para operacao |
| 2          | Filtros avancados de pedidos + exportar | Gestao diaria           |
| 3          | Botao WhatsApp no pedido                | Comunicacao com cliente |
| 4          | Pausa rapida de produto                 | Operacao do dia-a-dia   |
| 5          | Onboarding wizard                       | Primeira impressao      |
| 6          | Cupons de desconto                      | Marketing/retencao      |
| 7          | Taxas de entrega por zona               | Precisao operacional    |
| 8          | Avaliacoes de clientes                  | Feedback e melhoria     |
| 9          | Tema personalizavel                     | Marca do cliente        |
| 10         | Programa de fidelidade                  | Retencao de clientes    |


---

Este nao e um plano de implementacao — e uma analise completa do estado do sistema. Escolha quais features voce quer implementar e eu crio o plano detalhado para cada uma.