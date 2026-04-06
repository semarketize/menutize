import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";
import { Printer, Usb, Bluetooth, Unplug, TestTube, Wifi, WifiOff } from "lucide-react";

export function PrinterSettings() {
  const {
    isConnected,
    connectionType,
    deviceName,
    autoPrint,
    setAutoPrint,
    connectUSB,
    connectBluetooth,
    disconnect,
    printTest,
    isUSBSupported,
    isBluetoothSupported,
  } = useThermalPrinter();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Printer className="h-5 w-5" />
            Impressora Térmica
          </CardTitle>
          <CardDescription>
            Conecte uma impressora térmica ESC/POS via USB ou Bluetooth para impressão direta de comandas
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Connection Status */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="flex items-center gap-3">
              {isConnected ? (
                <Wifi className="h-5 w-5 text-emerald-500" />
              ) : (
                <WifiOff className="h-5 w-5 text-muted-foreground" />
              )}
              <div>
                <p className="text-sm font-medium">
                  {isConnected ? "Conectada" : "Desconectada"}
                </p>
                {isConnected && (
                  <p className="text-xs text-muted-foreground">
                    {deviceName} · {connectionType === "usb" ? "USB" : "Bluetooth"}
                  </p>
                )}
              </div>
            </div>
            <Badge variant={isConnected ? "default" : "secondary"}>
              {isConnected ? "Online" : "Offline"}
            </Badge>
          </div>

          {/* Connect Buttons */}
          {!isConnected ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      className="w-full h-20 flex-col gap-2"
                      disabled={!isUSBSupported}
                      onClick={() => connectUSB().catch(() => {})}
                    >
                      <Usb className="h-6 w-6" />
                      <span>Conectar via USB</span>
                    </Button>
                  </span>
                </TooltipTrigger>
                {!isUSBSupported && (
                  <TooltipContent>Web USB não suportado neste navegador. Use Chrome ou Edge.</TooltipContent>
                )}
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      className="w-full h-20 flex-col gap-2"
                      disabled={!isBluetoothSupported}
                      onClick={() => connectBluetooth().catch(() => {})}
                    >
                      <Bluetooth className="h-6 w-6" />
                      <span>Conectar via Bluetooth</span>
                    </Button>
                  </span>
                </TooltipTrigger>
                {!isBluetoothSupported && (
                  <TooltipContent>Web Bluetooth não suportado neste navegador. Use Chrome ou Edge.</TooltipContent>
                )}
              </Tooltip>
            </div>
          ) : (
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={printTest}>
                <TestTube className="h-4 w-4 mr-2" />
                Imprimir Teste
              </Button>
              <Button variant="destructive" onClick={() => disconnect()}>
                <Unplug className="h-4 w-4 mr-2" />
                Desconectar
              </Button>
            </div>
          )}

          <Separator />

          {/* Auto-print toggle */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Impressão automática</p>
              <p className="text-xs text-muted-foreground">
                Imprimir comanda automaticamente ao receber novo pedido
              </p>
            </div>
            <Switch checked={autoPrint} onCheckedChange={setAutoPrint} />
          </div>

          {/* Info */}
          <div className="rounded-lg bg-muted/50 p-4 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground text-sm">Compatibilidade</p>
            <p>• <strong>Web USB</strong>: Chrome 61+ e Edge 79+ (desktop)</p>
            <p>• <strong>Web Bluetooth</strong>: Chrome 56+ e Edge 79+ (desktop e Android)</p>
            <p>• Suporta impressoras térmicas 58mm e 80mm com protocolo ESC/POS</p>
            <p>• A impressora deve estar ligada e pareada antes de conectar</p>
            <p>• Não funciona em Safari/iOS</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
