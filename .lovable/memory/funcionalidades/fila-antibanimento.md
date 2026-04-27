---
name: Fila antibanimento WhatsApp
description: Limites globais (limite diário, janela horária, intervalo) governados por super admin com score de risco, bloqueado para donos de restaurante via trigger SQL
type: feature
---
- **Defesa em camadas**: trigger `protect_whatsapp_queue_settings` no banco bloqueia qualquer UPDATE em `whatsapp_daily_limit`, `whatsapp_send_window_start/end`, `whatsapp_min_interval_seconds` por usuários que não sejam super_admin.
- **UI do dono** (`WhatsAppQueueMonitor.tsx`): mostra os 4 valores em modo somente leitura, com cadeado e texto "Limites definidos pela plataforma — alteráveis apenas pelo suporte".
- **UI do super admin** (`/superadmin/whatsapp-antiban`, `SuperWhatsAppAntibanQueue.tsx`): página dedicada com:
  - Score de risco de banimento (0-100, 4 níveis: Seguro/Moderado/Alto/Crítico) calculado em tempo real
  - Lista dos motivos por trás do score (ex: "intervalo abaixo de 15s parece envio em massa")
  - Cada campo tem card com "O que é", "Por que importa" e "Faixa recomendada"
  - Slider + input numérico para ajuste fino
  - Botão "Aplicar globalmente" faz UPDATE em todos os restaurantes de uma vez
- **Heurística do score**: penaliza limite > 100/dia, intervalo < 15s, janela fora de 7-23h e janelas curtas (<4h).
