

## Integração com Impressora Térmica via Web USB/Bluetooth + Impressão Automática

### Contexto

Atualmente o sistema usa `window.open()` + `window.print()` para imprimir comandas (abre uma janela e chama o diálogo de impressão do navegador). A melhoria é adicionar suporte direto a impressoras térmicas ESC/POS via Web USB e Web Bluetooth, permitindo impressão silenciosa (sem diálogo) e automática ao receber novos pedidos.

### Abordagem Técnica

Impressoras térmicas (58mm/80mm) usam o protocolo ESC/POS. As APIs Web USB e Web Bluetooth permitem comunicação direta do navegador com esses dispositivos sem drivers especiais.

O fluxo será:
1. Admin conecta/pareia a impressora uma vez nas Configurações
2. O sistema lembra o dispositivo conectado
3. Ao receber novo pedido (via Realtime), imprime automaticamente na térmica

### Arquivos a Criar/Editar

#### 1. `src/lib/thermal-printer.ts` (novo)
Classe `ThermalPrinter` que encapsula toda a lógica:
- `connectUSB()` — solicita dispositivo USB, abre interface, guarda referência
- `connectBluetooth()` — solicita dispositivo BLE, conecta ao serviço de impressão
- `disconnect()` — libera dispositivo
- `isConnected()` — verifica status
- `printOrder(order, restaurantName)` — converte dados do pedido em comandos ESC/POS (texto formatado 48 colunas) e envia bytes para o dispositivo
- Comandos ESC/POS implementados: inicializar, alinhar centro, negrito, tamanho duplo, corte de papel, abertura de gaveta

#### 2. `src/contexts/ThermalPrinterContext.tsx` (novo)
Context React que:
- Mantém instância do `ThermalPrinter`
- Expõe: `connect(type)`, `disconnect()`, `isConnected`, `connectionType`, `printOrder()`
- Persiste preferência de auto-impressão no `localStorage`

#### 3. `src/pages/admin/Restaurant.tsx` (editar)
Adicionar nova aba "Impressora" nas configurações com:
- Botão "Conectar via USB" e "Conectar via Bluetooth"
- Status da conexão (conectada/desconectada, nome do dispositivo)
- Toggle "Impressão automática ao receber pedido"
- Botão para imprimir teste
- Botão desconectar

#### 4. `src/contexts/OrderNotificationContext.tsx` (editar)
No handler de INSERT (novo pedido pendente), após o toast e o som:
- Verificar se auto-impressão está ativa via `ThermalPrinterContext`
- Se sim, buscar o pedido completo e chamar `printOrder()`

#### 5. `src/pages/admin/Orders.tsx` (editar)
Adicionar ao botão de imprimir existente uma opção alternativa:
- Se impressora térmica conectada, usar impressão direta (sem abrir janela)
- Se não, manter o comportamento atual via `printReceipt()`

### Detalhes do Protocolo ESC/POS

A formatação para 80mm (48 colunas):
```text
ESC @ (initialize)
ESC a 1 (center align)
ESC E 1 (bold on)
GS ! 0x11 (double height+width)
"NOME DO RESTAURANTE"
GS ! 0x00 (normal size)
"#123"
"06/04/2026 15:30"
"--- DELIVERY ---"
ESC a 0 (left align)
"Cliente: João"
"Tel: (11) 99999"
"--------------------------------"
"2x Hambúrguer          R$ 45,00"
"  Queijo extra"
"--------------------------------"
"Subtotal:              R$ 45,00"
"TOTAL:                 R$ 50,00"
"Obs: Sem cebola"
"--------------------------------"
ESC a 1 (center)
"Obrigado pela preferência!"
GS V 66 3 (partial cut)
```

### Compatibilidade

- **Web USB**: Chrome 61+, Edge 79+ (desktop). Não funciona em iOS/Safari.
- **Web Bluetooth**: Chrome 56+, Edge 79+. Funciona em Android. Limitado em iOS.
- Fallback gracioso: se as APIs não estiverem disponíveis, os botões ficam desabilitados com tooltip explicativo.

### Nenhuma migração SQL necessária

Toda a configuração (dispositivo conectado, auto-print on/off) fica em `localStorage` pois é específica do navegador/computador do admin.

