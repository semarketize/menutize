import { format } from "date-fns";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const COLS = 48; // 80mm thermal printer

const encoder = new TextEncoder();

function encode(text: string): Uint8Array {
  return encoder.encode(text);
}

function cmd(...bytes: number[]): Uint8Array {
  return new Uint8Array(bytes);
}

// ESC/POS commands
const INIT = cmd(ESC, 0x40);
const BOLD_ON = cmd(ESC, 0x45, 1);
const BOLD_OFF = cmd(ESC, 0x45, 0);
const ALIGN_CENTER = cmd(ESC, 0x61, 1);
const ALIGN_LEFT = cmd(ESC, 0x61, 0);
const DOUBLE_SIZE = cmd(GS, 0x21, 0x11);
const NORMAL_SIZE = cmd(GS, 0x21, 0x00);
const CUT = cmd(GS, 0x56, 66, 3);
const OPEN_DRAWER = cmd(ESC, 0x70, 0, 25, 250);

function line(left: string, right: string): string {
  const space = COLS - left.length - right.length;
  return left + " ".repeat(Math.max(1, space)) + right;
}

function divider(): string {
  return "-".repeat(COLS);
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const orderTypeLabels: Record<string, string> = {
  delivery: "DELIVERY",
  pickup: "RETIRADA",
  dine_in: "MESA",
  counter: "BALCÃO",
};

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  cash: "Dinheiro",
  other: "Outro",
};

export interface ThermalOrderData {
  order_number: number;
  created_at: string;
  order_type: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  table_number?: string | null;
  delivery_address?: string | null;
  items: any[];
  subtotal: number;
  delivery_fee?: number | null;
  total_amount: number;
  notes?: string | null;
  payment_method?: string | null;
}

export interface CashClosingData {
  restaurantName: string;
  operatorName?: string;
  openedAt: string;
  closedAt: string;
  openingAmount: number;
  expectedAmount: number;
  closingAmount: number;
  deposits: number;
  withdrawals: number;
  movements: { type: string; amount: number; reason?: string | null; time: string }[];
}

function buildReceipt(order: ThermalOrderData, restaurantName?: string): Uint8Array {
  const parts: Uint8Array[] = [];
  const push = (...items: Uint8Array[]) => items.forEach((i) => parts.push(i));
  const text = (s: string) => push(encode(s + "\n"));

  push(INIT);
  push(ALIGN_CENTER);
  push(BOLD_ON);

  if (restaurantName) {
    push(DOUBLE_SIZE);
    text(restaurantName);
    push(NORMAL_SIZE);
  }

  push(DOUBLE_SIZE);
  text(`#${order.order_number}`);
  push(NORMAL_SIZE);
  push(BOLD_OFF);

  text(format(new Date(order.created_at), "dd/MM/yyyy HH:mm"));

  push(BOLD_ON);
  const typeLabel = orderTypeLabels[order.order_type] || order.order_type;
  text(order.table_number ? `${typeLabel} - Mesa ${order.table_number}` : typeLabel);
  push(BOLD_OFF);

  push(ALIGN_LEFT);
  text(divider());

  if (order.customer_name) text(`Cliente: ${order.customer_name}`);
  if (order.customer_phone) text(`Tel: ${order.customer_phone}`);
  if (order.delivery_address) text(`End: ${order.delivery_address}`);
  if (order.payment_method) text(`Pgto: ${paymentLabels[order.payment_method] || order.payment_method}`);

  if (order.customer_name || order.customer_phone || order.delivery_address) {
    text(divider());
  }

  const items = order.items || [];
  for (const item of items) {
    const itemTotal =
      ((item.price || 0) + ((item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0))) *
      (item.quantity || 1);
    text(line(`${item.quantity}x ${item.name}`, fmt(itemTotal)));
    if (item.options?.length) {
      for (const opt of item.options) {
        text(`  + ${opt.name}`);
      }
    }
  }

  text(divider());
  text(line("Subtotal", fmt(Number(order.subtotal))));
  if (order.delivery_fee && order.delivery_fee > 0) {
    text(line("Taxa entrega", fmt(Number(order.delivery_fee))));
  }
  push(BOLD_ON);
  push(DOUBLE_SIZE);
  text(line("TOTAL", fmt(Number(order.total_amount))));
  push(NORMAL_SIZE);
  push(BOLD_OFF);

  if (order.notes) {
    text(divider());
    text(`Obs: ${order.notes}`);
  }

  text(divider());
  push(ALIGN_CENTER);
  text("Obrigado pela preferencia!");
  text("");
  text("");

  push(CUT);
  push(OPEN_DRAWER);

  // Merge all parts into a single Uint8Array
  const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

type ConnectionType = "usb" | "bluetooth" | null;

// Common Bluetooth SPP service UUIDs for thermal printers
const BT_SERVICE_UUID = "000018f0-0000-1000-8000-00805f9b34fb";
const BT_CHAR_UUID = "00002af1-0000-1000-8000-00805f9b34fb";
// Fallback to classic SPP
const BT_SPP_UUID = "00001101-0000-1000-8000-00805f9b34fb";

export class ThermalPrinter {
  private usbDevice: any = null;
  private usbEndpoint: number = 0;
  private btCharacteristic: any = null;
  private btDevice: any = null;
  private _connectionType: ConnectionType = null;
  private _deviceName: string = "";

  get connectionType(): ConnectionType {
    return this._connectionType;
  }

  get deviceName(): string {
    return this._deviceName;
  }

  get isConnected(): boolean {
    if (this._connectionType === "usb") return !!this.usbDevice?.opened;
    if (this._connectionType === "bluetooth") return !!this.btCharacteristic;
    return false;
  }

  static get isUSBSupported(): boolean {
    return "usb" in (navigator as any);
  }

  static get isBluetoothSupported(): boolean {
    return "bluetooth" in (navigator as any);
  }

  async connectUSB(): Promise<void> {
    if (!ThermalPrinter.isUSBSupported) throw new Error("Web USB não suportado neste navegador");

    const device = await (navigator as any).usb.requestDevice({
      filters: [],
    });

    await device.open();

    // Find first configuration and claim interface
    if (device.configuration === null && device.configurations.length > 0) {
      await device.selectConfiguration(device.configurations[0].configurationValue);
    }

    const iface = device.configuration?.interfaces?.[0];
    if (!iface) throw new Error("Interface USB não encontrada");

    await device.claimInterface(iface.interfaceNumber);

    // Find the OUT endpoint (bulk)
    const alt = iface.alternate;
    const endpoint = alt.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
    if (!endpoint) throw new Error("Endpoint de saída não encontrado");

    this.usbDevice = device;
    this.usbEndpoint = endpoint.endpointNumber;
    this._connectionType = "usb";
    this._deviceName = device.productName || "Impressora USB";
  }

  async connectBluetooth(): Promise<void> {
    if (!ThermalPrinter.isBluetoothSupported) throw new Error("Web Bluetooth não suportado neste navegador");

    const device = await (navigator as any).bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [BT_SERVICE_UUID, BT_SPP_UUID],
    });

    const server = await device.gatt!.connect();

    let characteristic: any = null;

    // Try primary service first
    try {
      const service = await server.getPrimaryService(BT_SERVICE_UUID);
      characteristic = await service.getCharacteristic(BT_CHAR_UUID);
    } catch {
      // Try SPP fallback
      try {
        const service = await server.getPrimaryService(BT_SPP_UUID);
        const chars = await service.getCharacteristics();
        characteristic = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse) || null;
      } catch {
        throw new Error("Serviço de impressão Bluetooth não encontrado");
      }
    }

    if (!characteristic) throw new Error("Característica de escrita não encontrada");

    this.btDevice = device;
    this.btCharacteristic = characteristic;
    this._connectionType = "bluetooth";
    this._deviceName = device.name || "Impressora Bluetooth";
  }

  async disconnect(): Promise<void> {
    try {
      if (this._connectionType === "usb" && this.usbDevice?.opened) {
        await this.usbDevice.close();
      }
      if (this._connectionType === "bluetooth" && this.btDevice?.gatt?.connected) {
        this.btDevice.gatt.disconnect();
      }
    } catch {
      // Ignore disconnect errors
    }
    this.usbDevice = null;
    this.btCharacteristic = null;
    this.btDevice = null;
    this._connectionType = null;
    this._deviceName = "";
  }

  async printOrder(order: ThermalOrderData, restaurantName?: string): Promise<void> {
    if (!this.isConnected) throw new Error("Impressora não conectada");

    const data = buildReceipt(order, restaurantName);

    if (this._connectionType === "usb" && this.usbDevice) {
      // Send in chunks of 64 bytes
      const chunkSize = 64;
      for (let i = 0; i < data.length; i += chunkSize) {
        const chunk = data.slice(i, i + chunkSize);
        await this.usbDevice.transferOut(this.usbEndpoint, chunk);
      }
    } else if (this._connectionType === "bluetooth" && this.btCharacteristic) {
      // BLE has ~20 byte MTU, send in chunks
      const chunkSize = 20;
      for (let i = 0; i < data.length; i += chunkSize) {
        const chunk = data.slice(i, i + chunkSize);
        if (this.btCharacteristic.properties.writeWithoutResponse) {
          await this.btCharacteristic.writeValueWithoutResponse(chunk);
        } else {
          await this.btCharacteristic.writeValue(chunk);
        }
      }
    }
  }

  async printRaw(data: Uint8Array): Promise<void> {
    if (!this.isConnected) throw new Error("Impressora não conectada");

    if (this._connectionType === "usb" && this.usbDevice) {
      const chunkSize = 64;
      for (let i = 0; i < data.length; i += chunkSize) {
        const chunk = data.slice(i, i + chunkSize);
        await this.usbDevice.transferOut(this.usbEndpoint, chunk);
      }
    } else if (this._connectionType === "bluetooth" && this.btCharacteristic) {
      const chunkSize = 20;
      for (let i = 0; i < data.length; i += chunkSize) {
        const chunk = data.slice(i, i + chunkSize);
        if (this.btCharacteristic.properties.writeWithoutResponse) {
          await this.btCharacteristic.writeValueWithoutResponse(chunk);
        } else {
          await this.btCharacteristic.writeValue(chunk);
        }
      }
    }
  }

  async printTest(): Promise<void> {
    const testOrder: ThermalOrderData = {
      order_number: 0,
      created_at: new Date().toISOString(),
      order_type: "delivery",
      customer_name: "Teste de Impressão",
      items: [
        { name: "Produto Teste", quantity: 1, price: 10, options: [] },
        { name: "Outro Produto", quantity: 2, price: 15.5, options: [{ name: "Extra", price: 2 }] },
      ],
      subtotal: 45,
      total_amount: 45,
    };
    await this.printOrder(testOrder, "=== TESTE ===");
  }
}

export function buildCashClosingReceipt(data: CashClosingData): Uint8Array {
  const parts: Uint8Array[] = [];
  const push = (...items: Uint8Array[]) => items.forEach((i) => parts.push(i));
  const text = (s: string) => push(encode(s + "\n"));

  push(INIT);
  push(ALIGN_CENTER);
  push(BOLD_ON);
  push(DOUBLE_SIZE);
  text(data.restaurantName);
  push(NORMAL_SIZE);
  text("FECHAMENTO DE CAIXA");
  push(BOLD_OFF);

  push(ALIGN_LEFT);
  text(divider());

  if (data.operatorName) text(`Operador: ${data.operatorName}`);
  text(`Abertura: ${format(new Date(data.openedAt), "dd/MM/yyyy HH:mm")}`);
  text(`Fechamento: ${format(new Date(data.closedAt), "dd/MM/yyyy HH:mm")}`);

  text(divider());
  push(BOLD_ON);
  text("RESUMO FINANCEIRO");
  push(BOLD_OFF);

  text(line("Valor Abertura", fmt(data.openingAmount)));
  text(line("Suprimentos", "+" + fmt(data.deposits)));
  text(line("Sangrias", "-" + fmt(data.withdrawals)));
  text(divider());
  text(line("Valor Esperado", fmt(data.expectedAmount)));

  push(BOLD_ON);
  text(line("Valor Informado", fmt(data.closingAmount)));
  push(BOLD_OFF);

  const diff = data.closingAmount - data.expectedAmount;
  text(line("Diferenca", (diff >= 0 ? "+" : "") + fmt(diff)));

  if (data.movements.length > 0) {
    text(divider());
    push(BOLD_ON);
    text("MOVIMENTACOES");
    push(BOLD_OFF);
    data.movements.forEach((m) => {
      const label = m.type === "deposit" ? "Sup" : "San";
      text(line(`${m.time} ${label}`, (m.type === "withdrawal" ? "-" : "+") + fmt(m.amount)));
      if (m.reason) text(`  ${m.reason}`);
    });
  }

  text(divider());
  push(ALIGN_CENTER);
  text(format(new Date(), "dd/MM/yyyy HH:mm"));
  text("");
  text("");

  push(CUT);

  const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
