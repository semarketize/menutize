Objetivo: simplificar o módulo de WhatsApp para operar somente com Z-API, esconder o fluxo oficial da Meta por enquanto, e deixar o superadministrador responsável por preparar a instância para que o restaurante apenas leia o QR Code.

1. Remover o fluxo da Meta da experiência do produto

- Retirar da tela `/admin/whatsapp-api` toda referência a:
  - “Meta oficial”
  - “Embedded Signup”
  - comparação entre provedores
  - estados e CTAs de conexão oficial
- A página do restaurante passará a comunicar um único fluxo:
  - instância preparada pelo superadministrador
  - geração de QR
  - leitura do QR
  - sessão conectada

2. Refatorar `src/pages/admin/WhatsAppApi.tsx` para Z-API only

- Remover import e uso de `WhatsAppEmbeddedSignup`.
- Trocar os blocos atuais de “dois caminhos” por uma UI focada em um único provider.
- Ajustar os textos para refletir a operação real:
  - “Este canal usa Z-API”
  - “Cada número precisa de uma instância própria”
  - “O superadministrador prepara a instância e o restaurante apenas escaneia o QR”
- Manter estados claros:
  - `not_configured`
  - `ready_for_qr`
  - `pending_qr`
  - `awaiting_sync`
  - `connected`
  - `error`

3. Simplificar `src/hooks/useWhatsAppIntegration.ts`

- Remover toda a lógica de provider híbrido:
  - `meta_cloud`
  - `connectOfficial`
  - `isMetaProvider`
  - fallback por `phone_number_id`
  - polling e mensagens específicas da Meta
- Padronizar o hook para sempre tratar a integração como Z-API.
- Manter apenas os dados necessários para:
  - detectar se a instância está configurada
  - gerar QR
  - atualizar status
  - desconectar
  - exibir QR e número conectado

4. Ajustar o backend de configuração para retornar somente dados úteis da Z-API

- Em `supabase/functions/whatsapp-config/index.ts`:
  - remover payload público relacionado à Meta
  - manter somente:
    - `provider: "zapi"`
    - `webhook_url`
    - instruções de preparo da instância
    - `restaurant_id`
- Isso evita que a UI continue inferindo que existe um segundo modo ativo.

5. Padronizar status e respostas das edge functions em Z-API only

- Revisar:
  - `supabase/functions/whatsapp-connection-status/index.ts`
  - `supabase/functions/whatsapp-disconnect/index.ts`
- Remover branches de `meta_cloud`.
- Garantir que as respostas tenham contrato coerente para um único provider:
  - `connected`
  - `connection_status`
  - `qr_code_*`
  - `connected_phone`
  - `display_phone_number`
  - `last_error`
  - `info_message`

6. Aposentar o fluxo `whatsapp-exchange-code` da experiência ativa

- O código da função pode:
  - ser mantido no repositório mas sem uso na UI, ou
  - ser deixado explicitamente como desativado/legado
- O importante é:
  - nenhuma tela do restaurante
  - nenhum hook ativo
  - nenhum CTA visível
  usar esse fluxo por enquanto.

7. Reorganizar o painel do superadministrador para preparo técnico da instância

- Em `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`:
  - remover linguagem de múltiplos provedores
  - remover métricas e badges da Meta
  - focar nos campos que o superadmin precisa preencher:
    - Instance ID
    - Client-Token
    - Token
    - dados auxiliares do número, se aplicável
- Deixar explícito que essa área é onde o canal é preparado para o restaurante.

8. Ajustar os dados agregados do superadmin

- Em `src/hooks/useSuperAdmin.ts`:
  - remover contadores e flags de `meta_cloud`
  - tratar toda integração como Z-API
  - recalcular métricas para algo como:
    - restaurantes configurados
    - restaurantes pendentes de configuração
    - restaurantes conectados
    - restaurantes com erro
- Isso limpa o dashboard e evita lógica herdada do modo híbrido.

9. Atualizar a comunicação da UI para o fluxo operacional real

- Textos do restaurante:
  - o restaurante não configura credenciais
  - o restaurante apenas escaneia o QR quando a instância já estiver pronta
- Textos do superadmin:
  - preparar instância
  - salvar credenciais
  - validar instância
  - gerar QR para conferência
- Remover qualquer menção a:
  - Meta oficial
  - conta Business da Meta
  - Embedded Signup
  - “escolher provedor”

10. Revisar persistência da tabela `whatsapp_integrations`

- Sem exigir mudança estrutural imediata no banco, o código deve passar a considerar que:
  - o provider operacional do produto é Z-API
  - os campos relevantes são os da instância Z-API
- Se existir conteúdo legado da Meta na tabela, o frontend não deve mais exibi-lo nem derivar estado a partir dele.

11. Componentes e arquivos principais a ajustar

- `src/pages/admin/WhatsAppApi.tsx`
- `src/hooks/useWhatsAppIntegration.ts`
- `src/pages/superadmin/SuperWhatsAppAnalysis.tsx`
- `src/hooks/useSuperAdmin.ts`
- `supabase/functions/whatsapp-config/index.ts`
- `supabase/functions/whatsapp-connection-status/index.ts`
- `supabase/functions/whatsapp-disconnect/index.ts`
- opcionalmente marcar como legado:
  - `src/components/admin/WhatsAppEmbeddedSignup.tsx`
  - `src/components/admin/whatsappEmbeddedSignup.types.ts`
  - `supabase/functions/whatsapp-exchange-code/index.ts`

12. Validação após a implementação

- Restaurante comum:
  - entra em `/admin/whatsapp-api`
  - não vê nenhum bloco da Meta
  - vê apenas o fluxo Z-API
  - se a instância não estiver pronta, recebe instrução clara
  - se estiver pronta, consegue ler o QR code que é gerado
- Superadministrador:
  - vê os campos técnicos para preparar a instância
  - salva credenciais
  - atualiza status
  - gera QR / valida sessão
- Fluxos críticos:
  - restaurante novo sem instância
  - restaurante com instância pronta
  - restaurante com QR pendente
  - restaurante conectado
  - desconexão e reconexão

Detalhes técnicos

- Hoje a mistura de `providerMode`, `meta_cloud`, `connectOfficial` e `WhatsAppEmbeddedSignup` está espalhada entre página admin, hook e funções backend.
- A refatoração ideal é de simplificação, não de adaptação parcial: remover o modo híbrido do caminho ativo.
- O banco pode continuar aceitando dados legados por compatibilidade, mas a aplicação deve parar de renderizar e inferir comportamento com base nisso.
- O resultado final precisa ser um fluxo único e legível:

```text
Superadmin prepara instância Z-API
  -> restaurante abre tela
  -> gera QR
  -> escaneia QR
  -> canal conectado
```

Resultado esperado

- O produto passa a operar somente com Z-API.
- O restaurante vê um fluxo simples e coerente.
- O superadministrador vê os campos técnicos necessários para deixar a instância pronta.
- Some toda a confusão visual e lógica da integração oficial da Meta, pelo menos por enquanto.