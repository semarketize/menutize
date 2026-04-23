
Objetivo: transformar o módulo de WhatsApp em um fluxo coerente e autoexplicativo, deixando claro o que é possível automatizar com Z-API, o que exige preparação prévia, e qual arquitetura adotar para que o dono do restaurante não fique bloqueado por um botão inativo sem entender o motivo.

1. Corrigir a confusão entre os dois modelos hoje misturados
- Hoje o projeto tem dois caminhos diferentes no código:
  - `/admin/whatsapp-api` está operando com Z-API via QR Code.
  - existe também um componente de Embedded Signup da Meta (`WhatsAppEmbeddedSignup.tsx`) e funções da Cloud API.
- Esses dois fluxos têm pré-requisitos completamente diferentes, mas a interface atual mistura conceitos e gera expectativa errada.
- A refatoração deve separar explicitamente:
  - Conexão por QR Code (Z-API)
  - Integração oficial da Meta (Embedded Signup / Cloud API)
- O restaurante precisa ver qual modo está ativo e o que é necessário em cada um.

2. Explicar o comportamento atual e removê-lo da UX final
- Hoje o botão “Gerar QR” só habilita quando já existem:
  - `provider_instance_id`
  - `provider_client_token`
  - `provider_token`
- Ou seja: o QR não nasce sozinho.
- No modelo atual com Z-API, alguém ainda precisa preparar a instância antes.
- Isso explica a mensagem “precisa preparar as instâncias”.
- A interface deve deixar de esconder isso atrás de um botão desabilitado e passar a mostrar um estado explícito:
  - “Instância ainda não provisionada”
  - “Instância provisionada, pronta para gerar QR”
  - “Sessão conectada”
  - “Falha de provisionamento”

3. Definir os 3 modelos possíveis e escolher o padrão do produto
- Modelo A — Z-API manual por restaurante
  - Super Admin cria a instância fora da plataforma.
  - Depois cadastra `instance_id`, `client_token` e `token`.
  - Só então o restaurante gera o QR.
  - Vantagem: simples de manter tecnicamente.
  - Desvantagem: exige operação manual sua a cada novo restaurante.
- Modelo B — Z-API com provisionamento automatizado
  - O sistema cria/prepara a instância ao criar restaurante ou ao abrir a tela pela primeira vez.
  - Depois o dono do restaurante só vê “Gerar QR”.
  - Vantagem: UX muito melhor.
  - Desvantagem: depende de a Z-API oferecer endpoint estável para criar instância automaticamente com segurança.
- Modelo C — Cloud API oficial da Meta
  - Não usa QR de sessão da Z-API.
  - O restaurante conecta a própria conta oficial pelo onboarding da Meta.
  - Vantagem: solução oficial, mais escalável, melhor para automações reais.
  - Desvantagem: onboarding mais exigente e depende de conta Business válida.
- Recomendação estrutural:
  - curto prazo: melhorar Z-API com provisionamento automático ou semi-automático
  - médio prazo: promover Cloud API oficial como caminho principal
  - manter Z-API como fallback/manual

4. Implementar um fluxo Z-API coerente para o restaurante
- Se o produto continuar usando Z-API para onboarding rápido, o fluxo ideal deve ser:
  - restaurante abre a página
  - sistema verifica se já existe instância provisionada
  - se não existir, oferece “Preparar conexão”
  - ao concluir, habilita “Gerar QR”
  - ao gerar, mostra QR imediatamente
- Isso elimina a sensação de erro absurdo ou bloqueio misterioso.
- Mesmo que a preparação continue sendo necessária, ela deve virar uma ação clara do sistema, não um pré-requisito oculto.

5. Investigar se a Z-API permite provisionamento automático real
- Revisar a capacidade do provedor para:
  - criar instância por API
  - renovar sessão
  - configurar webhook
  - nomear instância por restaurante
  - retornar credenciais de forma segura
- Se a API suportar isso, implementar um backend de provisionamento:
  - criar registro em `whatsapp_integrations`
  - pedir à Z-API a nova instância
  - salvar credenciais no backend
  - já deixar o restaurante pronto para gerar QR
- Se a API não suportar criação automática confiável, implementar um fluxo semi-automático:
  - super admin prepara em um clique
  - restaurante só faz leitura do QR

6. Transformar o painel admin em um onboarding orientado por estado
- Refatorar `src/pages/admin/WhatsAppApi.tsx` para usar estados reais do processo, por exemplo:
  - `not_provisioned`
  - `provisioning`
  - `ready_for_qr`
  - `pending_qr`
  - `awaiting_sync`
  - `connected`
  - `error`
- Cada estado precisa ter:
  - título claro
  - explicação simples
  - CTA correto
- Exemplo:
  - “Seu canal ainda não foi preparado” → botão “Preparar conexão”
  - “Canal preparado” → botão “Gerar QR”
  - “QR pronto” → mostrar QR
- Isso resolve a confusão sem depender de conhecimento técnico do restaurante.

7. Dar autonomia ao Super Admin sem obrigar operação linha por linha
- Revisar `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`.
- Hoje o super admin precisa preencher manualmente os três campos da instância.
- Melhorias propostas:
  - botão “Provisionar instância”
  - botão “Reprovisionar”
  - status por restaurante
  - indicador de restaurantes sem canal preparado
- Assim, se o provisionamento automático total não for possível, ainda dá para reduzir muito o trabalho manual.

8. Tornar a arquitetura visível dentro do produto
- Adicionar uma seção explicativa no painel:
  - “Como funciona esta conexão”
  - “Esse canal usa QR Code da Z-API”
  - “Para cada número é necessária uma instância própria”
- Se a resposta for “sim, cada número precisa de instância própria” no modelo atual, isso deve estar claro na UI.
- Se houver suporte a reaproveitamento ou provisionamento em lote, isso também deve aparecer.
- O problema hoje não é só técnico; é falta de transparência do fluxo.

9. Integrar ou aposentar o fluxo oficial da Meta de forma consciente
- O componente `WhatsAppEmbeddedSignup.tsx` existe, mas não está conectado à página do restaurante atual.
- É preciso decidir uma dessas direções:
  - Direção 1: manter Z-API como produto ativo e esconder o fluxo da Meta até ficar pronto
  - Direção 2: ativar a Meta como modo principal e deixar Z-API como alternativo
  - Direção 3: suportar ambos com um seletor de provedor
- Recomendação:
  - não deixar código de dois fluxos coexistindo de forma implícita
  - escolher um provider ativo por restaurante em `whatsapp_integrations`
  - renderizar a UI de acordo com esse provider

10. Ajustar o modelo de dados para suportar múltiplos provedores de forma limpa
- Hoje o registro de integração está fortemente orientado ao modelo Z-API.
- A estrutura deve evoluir para algo como:
  - `provider = 'zapi' | 'meta_cloud'`
  - status de provisionamento
  - status de conexão
  - credenciais específicas por provedor
- Isso evita gambiarras como reutilizar `waba_id` ou `phone_number_id` em campos que nasceram para outro fluxo.
- Também deixa mais fácil migrar restaurantes de um modo para outro.

11. Implementar as capacidades de backend necessárias
- Se a escolha for automatizar Z-API:
  - criar função backend para provisionar instância
  - persistir credenciais com segurança
  - registrar webhook automaticamente
  - retornar status pronto para QR
- Se a escolha for Cloud API oficial:
  - conectar de fato `WhatsAppEmbeddedSignup.tsx` ao `/admin/whatsapp-api`
  - concluir exchange code, sync de templates e estados de onboarding
  - remover dependência de QR nesse modo
- Em ambos os casos, a tela do restaurante não deve depender de intervenção manual invisível.

12. Resultado esperado do produto
- Ao criar um restaurante novo, o dono não verá mais um botão travado sem contexto.
- O sistema mostrará exatamente uma destas situações:
  - “Seu canal ainda será preparado”
  - “Seu canal já está pronto para gerar QR”
  - “Seu canal oficial será conectado pela Meta”
- Se continuar com Z-API:
  - cada número continuará exigindo uma instância própria, mas isso poderá ser provisionado automaticamente ou pelo menos em um clique do super admin.
- Se migrar para Cloud API oficial:
  - o dono do restaurante não dependerá desse modelo de instância/QR da Z-API.
- O fluxo inteiro ficará inteligível, operacional e escalável.

Detalhes técnicos
- Arquivos principais a revisar:
  - `src/pages/admin/WhatsAppApi.tsx`
  - `src/hooks/useWhatsAppIntegration.ts`
  - `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
  - `supabase/functions/whatsapp-direct-connect/index.ts`
  - `supabase/functions/whatsapp-connection-status/index.ts`
  - `supabase/functions/whatsapp-config/index.ts`
  - `supabase/functions/whatsapp-exchange-code/index.ts`
  - `src/components/admin/WhatsAppEmbeddedSignup.tsx`
- Estado atual identificado no código:
  - a página do restaurante usa Z-API e só habilita QR se já houver credenciais gravadas
  - o fluxo oficial da Meta existe no projeto, mas não é o fluxo ativo dessa tela
  - o painel do super admin já funciona como ponto manual de cadastro das credenciais Z-API
- Decisão técnica crítica:
  - escolher se o produto quer operar “Z-API provisionada” ou “Cloud API oficial” como caminho principal, porque a UX depende disso

Arquitetura recomendada
```text
Opção recomendada agora
Restaurante novo
  -> sistema provisiona canal automaticamente (ou super admin em 1 clique)
  -> painel do restaurante mostra "Gerar QR"
  -> leitura do QR
  -> conectado

Evolução recomendada
Restaurante novo
  -> escolher provedor
     -> Z-API: provisiona instância + QR
     -> Meta oficial: Embedded Signup
```
