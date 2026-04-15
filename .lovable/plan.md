

# Funcionalidades Adicionais para o CRM de Restaurantes

Baseado na analise de CRMs especializados em delivery/restaurantes (Repediu, Anota AI, Goomer), identifiquei as funcionalidades que faltam para tornar o CRM completo e competitivo.

## O que ja existe
- Base de clientes agregada por telefone
- Segmentos basicos (Ativo, Inativo, Novo, VIP, Frequente)
- Campanhas manuais via WhatsApp
- Perfil do cliente com historico e produtos favoritos
- Insights com graficos e KPIs

## Funcionalidades que faltam (priorizadas)

### 1. Segmentacao RFV (Recencia, Frequencia, Valor)
O modelo RFV e o padrao da industria para CRM de restaurantes. Classifica cada cliente em uma matriz 3D:
- **Recencia**: ha quanto tempo fez o ultimo pedido
- **Frequencia**: quantas vezes comprou no periodo
- **Valor**: quanto gastou no total

Gera automaticamente segmentos como: "Campeoes" (alta R+F+V), "Em risco" (era bom mas sumiu), "Promessas" (novo mas ja gastou bastante), "Hibernando" (baixa em tudo). Muito mais poderoso que os segmentos fixos atuais.

### 2. Automacao de Campanhas por Gatilho
Hoje as campanhas sao 100% manuais. Falta criar regras automaticas:
- **Pos-primeiro pedido** (1h depois): mensagem de boas-vindas
- **Cliente sumiu** (X dias sem comprar): cupom de reativacao
- **Aniversario de cliente** (1 ano desde o primeiro pedido)
- **Queda de frequencia**: detectar quando um cliente frequente comeca a comprar menos

Cada regra ficaria salva e executaria automaticamente (checada ao receber novos pedidos).

### 3. Analise de Cohort / Retencao
Grafico que mostra: "Dos clientes que compraram em Janeiro, quantos voltaram em Fevereiro, Marco..." Permite identificar QUANDO os clientes param de voltar e medir o impacto de campanhas de retencao.

### 4. Diagnostico de Recorrencia
KPI central: "Qual a frequencia media de recompra dos seus clientes?" Mostra:
- Tempo medio entre pedidos (em dias)
- % de clientes que fizeram 2o pedido, 3o pedido, etc (funil de retencao)
- Receita perdida estimada por clientes inativos

### 5. Tags e Notas nos Clientes
Permitir ao dono marcar clientes com tags manuais ("alergia a gluten", "cliente corporativo", "reclamou da entrega") e adicionar notas livres. Isso enriquece o perfil alem dos dados automaticos.

### 6. Historico de Campanhas no Perfil
No perfil do cliente, mostrar quais campanhas/cupons ele ja recebeu e se usou ou nao. Evita enviar a mesma oferta repetida.

### 7. Cupom Automatico no CRM
Hoje o botao "Enviar Cupom" abre WhatsApp com uma mensagem generica. Deveria: criar automaticamente um cupom unico no sistema, vincular ao cliente, e incluir o codigo na mensagem. Assim o dono consegue rastrear se o cupom foi usado.

### 8. Exportar Base de Clientes
CSV/Excel com todos os dados agregados para uso externo (Meta Ads, planilhas, etc).

---

## Recomendacao de Implementacao

Sugiro implementar em 2 fases:

**Fase 1 (maior impacto imediato):**
- Segmentacao RFV com matriz visual
- Tags e notas nos clientes
- Cupom automatico integrado
- Exportar base em CSV
- Historico de campanhas no perfil

**Fase 2 (automacao e analise avancada):**
- Automacao de campanhas por gatilho
- Analise de Cohort
- Diagnostico de recorrencia (funil de retencao)

### Detalhes tecnicos

**Fase 1:**
- Novo campo `tags` (text[]) e `notes` (jsonb) na tabela de campanhas logs ou criar tabela `customer_tags`
- Logica RFV calculada client-side sobre os dados existentes (sem nova tabela)
- Funcao de criacao automatica de cupom ao enviar via CRM (reutiliza tabela `coupons`)
- Export CSV usando logica existente em `export-reports.ts`

**Fase 2:**
- Nova tabela `campaign_automations` com regras de gatilho
- Logica de cohort calculada via query SQL agrupando por mes do primeiro pedido
- KPIs de recorrencia calculados no hook `useCRM`

### Arquivos a criar/modificar
1. `src/hooks/useCRM.ts` — Adicionar calculo RFV, cohort, metricas de recorrencia
2. `src/pages/admin/CRM.tsx` — Nova aba RFV, export CSV, melhorias na UI
3. `src/components/admin/CustomerProfile.tsx` — Tags, notas, historico de campanhas, cupom automatico
4. `src/components/admin/CRMInsights.tsx` — Cohort chart, diagnostico de recorrencia
5. `src/components/admin/RFVMatrix.tsx` — Componente visual da matriz RFV (novo)
6. `src/lib/export-reports.ts` — Funcao de export da base de clientes
7. Migration SQL — Tabela `customer_tags` (se necessario)

Qual fase voce quer implementar primeiro, ou quer ambas de uma vez?

