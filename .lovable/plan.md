
## Contexto

Hoje o sistema **já segue as boas práticas da Z-API** para envio de imagens em campanhas em massa: o arquivo é comprimido no browser, enviado pro bucket público `restaurant-assets` e o **endpoint `send-image` da Z-API é chamado com `image: <URL pública>` + `caption`** (ver `supabase/functions/whatsapp-send/index.ts` e `whatsapp-process-queue/index.ts`). A tabela `whatsapp_send_queue` já tem `image_url` e `caption`, e `customer_messages` já registra `media_url` + `media_type`.

**O que falta:** habilitar o mesmo fluxo em **dois lugares**:

1. **Conversas do CRM** (`ConversationsTab.tsx`) — composer só aceita texto.
2. **Automações** (`AutomationDialog.tsx` + tabela `campaign_automations` + crons que disparam automações) — não há campo de imagem.

Vou reusar o utilitário existente `uploadWhatsAppImage` (`src/lib/whatsapp-media-upload.ts`) que já valida tipo (JPG/PNG/WEBP), tamanho (≤5 MB) e comprime via `browser-image-compression` — exatamente como o `CampaignDialog` faz hoje.

---

## Mudanças

### 1) Conversas do CRM — anexar imagem no chat 1‑a‑1

**Arquivo:** `src/components/admin/ConversationsTab.tsx`

- Adicionar no composer (acima do `Textarea`):
  - Botão **📎 Anexar imagem** (ícone `Paperclip`) ao lado do botão Send.
  - Input file escondido aceitando `image/jpeg,image/png,image/webp`.
  - Estados locais: `imageUrl: string | null`, `uploadingImage: boolean`.
  - Preview da imagem anexada (thumb 64×64 + botão X pra remover) acima do textarea.
  - Quando há imagem anexada, o textarea passa a ser **legenda opcional** (placeholder muda pra "Adicione uma legenda…").
- `handleSendMessage` passa a montar o payload corretamente:
  - **Sem imagem:** continua como hoje (`message: resolvedMsg`).
  - **Com imagem:** envia `image_url: imageUrl`, `caption: resolvedMsg || null`, `message: null` para o `invokeWhatsAppSend` — o backend já faz o resto (chama `/send-image` e loga `media_url`/`media_type` em `customer_messages`).
- Limpa `imageUrl` após envio bem-sucedido.

**Renderização do histórico:** mensagens com `media_url` precisam mostrar a imagem.

- Estender o tipo local `Message` com `media_url?: string | null` e `media_type?: string | null` (a tabela já retorna esses campos via `select("*")`).
- No bloco `groupedMessages.map`, quando `m.media_url && m.media_type === "image"`, renderizar `<img src={m.media_url}>` (max 240px, rounded) acima do texto da legenda.

### 2) Automações — anexar imagem no template

**a) Migration**

Adicionar colunas opcionais em `campaign_automations`:

```sql
ALTER TABLE public.campaign_automations
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS image_caption text;
```

(Sem trigger, sem CHECK — apenas storage pra URL.)

**b) UI — `src/components/admin/AutomationDialog.tsx`**

- Importar `uploadWhatsAppImage`, `useRef`, ícones `Paperclip`/`ImageIcon`/`X`.
- Estados: `imageUrl`, `uploadingImage`, `fileInputRef`.
- Inicializar a partir do `editing` (se `editing.image_url` existir).
- Adicionar **antes do bloco "Anexar Cupom"** uma seção **"Anexar Imagem (opcional)"** idêntica visualmente à do `CampaignDialog` (botão de anexar + preview + remover).
- Quando há imagem, exibir um aviso curto: *"A mensagem será enviada como legenda da imagem."*
- Em `handleSave`, incluir `image_url: imageUrl` e `image_caption: imageUrl ? template : null` no `payload` enviado pro `campaign_automations`.

**c) Propagação nos disparadores de automação**

Os crons que disparam automações montam a mensagem e chamam `whatsapp-send`. Ajustar para passar `image_url`/`caption` quando a automação tiver imagem:

- `supabase/functions/cart-recovery-cron/index.ts` — após carregar a automação, se `image_url` existir, enviar `image_url` e usar a `message_template` final como `caption` (e `message: null`).
- `supabase/functions/pix-pending-reminder-cron/index.ts` — mesma alteração no `select` (incluir `image_url`) e no payload.
- Hook de `status_update` em `Orders.tsx` (e qualquer outro trigger que use `campaign_automations.message_template` para chamar `invokeWhatsAppSend`): propagar `image_url`/`caption`. Vou rastrear todos os usos via `rg "campaign_automations"` e ajustar cada chamador.

**d) Hook de defaults**

Quando o owner cria uma automação nova, `image_url` fica `null` (default). Nada quebra para automações já existentes.

### 3) Storage / RLS

Sem mudanças. O bucket `restaurant-assets` já é **público** e a função SQL `can_manage_restaurant_asset_for_user` já permite que o dono do restaurante faça upload em `<restaurant_id>/whatsapp/...` (path usado por `uploadWhatsAppImage`).

### 4) Garantias de boas práticas Z-API

- ✅ URL pública e estável (Supabase Storage público, não expira).
- ✅ Formatos aceitos: JPG/PNG/WEBP (rejeitados antes do upload).
- ✅ Tamanho ≤ 5 MB + compressão pra ≤ 1 MB / 1280px (já feito por `uploadWhatsAppImage`).
- ✅ Endpoint correto: `POST /send-image` com `{ phone, image, caption }` — já implementado em `whatsapp-send` e `whatsapp-process-queue`.
- ✅ Worker da fila respeita janela horária / limite diário / intervalo + jitter — também vale pra mensagens com imagem.

---

## Arquivos afetados

- **Novo migration:** `ALTER TABLE campaign_automations ADD COLUMN image_url, image_caption`.
- **Editar:** `src/components/admin/ConversationsTab.tsx` (composer + render do histórico).
- **Editar:** `src/components/admin/AutomationDialog.tsx` (seção de imagem + payload de save).
- **Editar:** `supabase/functions/cart-recovery-cron/index.ts` (propaga image_url).
- **Editar:** `supabase/functions/pix-pending-reminder-cron/index.ts` (propaga image_url).
- **Editar:** demais chamadores de `invokeWhatsAppSend` que leem `campaign_automations` (a confirmar via `rg` na implementação).

## Fora do escopo

- Áudio/vídeo/documento — apenas imagem nesta entrega (consistente com Campanhas hoje).
- Galeria de mídias reutilizáveis — pode vir depois se houver demanda; por ora cada upload é independente.
