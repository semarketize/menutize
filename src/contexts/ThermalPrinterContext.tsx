import { createContext, useContext, useState, useCallback, useRef, ReactNode } from "react";
import { ThermalPrinter, type ThermalOrderData } from "@/lib/thermal-printer";
import { useToast } from "@/hooks/use-toast";

interface ThermalPrinterContextType {
  isConnected: boolean;
  connectionType: "usb" | "bluetooth" | null;
  deviceName: string;
  autoPrint: boolean;
  setAutoPrint: (v: boolean) => void;
  connectUSB: () => Promise<void>;
  connectBluetooth: () => Promise<void>;
  disconnect: () => Promise<void>;
  printOrder: (order: ThermalOrderData, restaurantName?: string) => Promise<void>;
  printRaw: (data: Uint8Array) => Promise<void>;
  printTest: () => Promise<void>;
  isUSBSupported: boolean;
  isBluetoothSupported: boolean;
}

const ThermalPrinterContext = createContext<ThermalPrinterContextType>({
  isConnected: false,
  connectionType: null,
  deviceName: "",
  autoPrint: false,
  setAutoPrint: () => {},
  connectUSB: async () => {},
  connectBluetooth: async () => {},
  disconnect: async () => {},
  printOrder: async () => {},
  printRaw: async () => {},
  printTest: async () => {},
  isUSBSupported: false,
  isBluetoothSupported: false,
});

export const useThermalPrinter = () => useContext(ThermalPrinterContext);

const AUTO_PRINT_KEY = "menutize_auto_print";

export function ThermalPrinterProvider({ children }: { children: ReactNode }) {
  const printerRef = useRef(new ThermalPrinter());
  const [isConnected, setIsConnected] = useState(false);
  const [connectionType, setConnectionType] = useState<"usb" | "bluetooth" | null>(null);
  const [deviceName, setDeviceName] = useState("");
  const [autoPrint, setAutoPrintState] = useState(() => localStorage.getItem(AUTO_PRINT_KEY) === "true");
  const { toast } = useToast();

  const syncState = useCallback(() => {
    const p = printerRef.current;
    setIsConnected(p.isConnected);
    setConnectionType(p.connectionType);
    setDeviceName(p.deviceName);
  }, []);

  const setAutoPrint = useCallback((v: boolean) => {
    setAutoPrintState(v);
    localStorage.setItem(AUTO_PRINT_KEY, String(v));
  }, []);

  const connectUSB = useCallback(async () => {
    try {
      await printerRef.current.connectUSB();
      syncState();
      toast({ title: "✅ Impressora USB conectada", description: printerRef.current.deviceName });
    } catch (e: any) {
      if (e.name !== "NotFoundError") {
        toast({ title: "Erro ao conectar USB", description: e.message, variant: "destructive" });
      }
      throw e;
    }
  }, [syncState, toast]);

  const connectBluetooth = useCallback(async () => {
    try {
      await printerRef.current.connectBluetooth();
      syncState();
      toast({ title: "✅ Impressora Bluetooth conectada", description: printerRef.current.deviceName });
    } catch (e: any) {
      if (e.name !== "NotFoundError") {
        toast({ title: "Erro ao conectar Bluetooth", description: e.message, variant: "destructive" });
      }
      throw e;
    }
  }, [syncState, toast]);

  const disconnect = useCallback(async () => {
    await printerRef.current.disconnect();
    syncState();
    toast({ title: "Impressora desconectada" });
  }, [syncState, toast]);

  const printOrder = useCallback(async (order: ThermalOrderData, restaurantName?: string) => {
    try {
      await printerRef.current.printOrder(order, restaurantName);
    } catch (e: any) {
      // If connection lost, sync state
      syncState();
      throw e;
    }
  }, [syncState]);

  const printRaw = useCallback(async (data: Uint8Array) => {
    try {
      await printerRef.current.printRaw(data);
    } catch (e: any) {
      syncState();
      throw e;
    }
  }, [syncState]);

  const printTest = useCallback(async () => {
    try {
      await printerRef.current.printTest();
      toast({ title: "Impressão de teste enviada!" });
    } catch (e: any) {
      syncState();
      toast({ title: "Erro na impressão", description: e.message, variant: "destructive" });
    }
  }, [syncState, toast]);

  return (
    <ThermalPrinterContext.Provider
      value={{
        isConnected,
        connectionType,
        deviceName,
        autoPrint,
        setAutoPrint,
        connectUSB,
        connectBluetooth,
        disconnect,
        printOrder,
        printRaw,
        printTest,
        isUSBSupported: ThermalPrinter.isUSBSupported,
        isBluetoothSupported: ThermalPrinter.isBluetoothSupported,
      }}
    >
      {children}
    </ThermalPrinterContext.Provider>
  );
}
