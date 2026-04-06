import { useState, useEffect, useRef, useCallback } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Download, QrCode, Printer } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { useToast } from "@/hooks/use-toast";
import QRCode from "qrcode";

export default function TableQRCodes() {
  const { restaurant, isLoading } = useRestaurant();
  const { toast } = useToast();
  const [generating, setGenerating] = useState(false);
  const canvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});

  const totalTables = restaurant?.total_tables || 10;
  const tables = Array.from({ length: totalTables }, (_, i) => i + 1);

  const getTableUrl = useCallback((tableNum: number) => {
    if (!restaurant) return "";
    return `${window.location.origin}/menu/${restaurant.id}/mesa?table=${tableNum}`;
  }, [restaurant]);

  useEffect(() => {
    if (!restaurant) return;
    tables.forEach((t) => {
      const canvas = canvasRefs.current[String(t)];
      if (canvas) {
        QRCode.toCanvas(canvas, getTableUrl(t), {
          width: 200,
          margin: 2,
          color: { dark: "#000000", light: "#ffffff" },
        });
      }
    });
  }, [restaurant, totalTables]);

  const downloadSingle = async (tableNum: number) => {
    if (!restaurant) return;
    const url = getTableUrl(tableNum);
    const dataUrl = await QRCode.toDataURL(url, { width: 600, margin: 2 });

    // Create styled image with label
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const padding = 40;
      const labelHeight = 60;
      canvas.width = img.width + padding * 2;
      canvas.height = img.height + padding * 2 + labelHeight;
      const ctx = canvas.getContext("2d")!;

      // Background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // QR
      ctx.drawImage(img, padding, padding);

      // Label
      ctx.fillStyle = "#000000";
      ctx.font = "bold 32px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Mesa ${tableNum}`, canvas.width / 2, img.height + padding + 40);

      // Restaurant name
      ctx.font = "16px sans-serif";
      ctx.fillStyle = "#666666";
      ctx.fillText(restaurant.name, canvas.width / 2, img.height + padding + 58);

      const link = document.createElement("a");
      link.download = `qrcode-mesa-${tableNum}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = dataUrl;
  };

  const downloadAll = async () => {
    if (!restaurant) return;
    setGenerating(true);
    try {
      for (let i = 0; i < tables.length; i++) {
        await downloadSingle(tables[i]);
        // Small delay to avoid browser blocking multiple downloads
        await new Promise((r) => setTimeout(r, 200));
      }
      toast({ title: `${tables.length} QR Codes baixados com sucesso!` });
    } catch {
      toast({ title: "Erro ao gerar QR Codes", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const printAll = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow || !restaurant) return;

    const cards = tables.map((t) => {
      const canvas = canvasRefs.current[String(t)];
      const dataUrl = canvas?.toDataURL("image/png") || "";
      return `
        <div style="display:inline-block;width:45%;margin:2%;text-align:center;page-break-inside:avoid;border:1px solid #ddd;border-radius:12px;padding:16px;">
          <img src="${dataUrl}" style="width:180px;height:180px;" />
          <div style="font-size:20px;font-weight:bold;margin-top:8px;">Mesa ${t}</div>
          <div style="font-size:12px;color:#888;">${restaurant.name}</div>
          <div style="font-size:10px;color:#aaa;margin-top:4px;">Escaneie para fazer seu pedido</div>
        </div>
      `;
    }).join("");

    printWindow.document.write(`
      <html>
        <head><title>QR Codes - ${restaurant.name}</title></head>
        <body style="font-family:sans-serif;padding:20px;">
          <h1 style="text-align:center;margin-bottom:20px;">QR Codes das Mesas</h1>
          <div style="text-align:center;">${cards}</div>
          <script>window.onload=()=>window.print();</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">QR Codes das Mesas</h1>
        <Card><CardContent className="py-10 text-center text-muted-foreground">Configure seu restaurante primeiro.</CardContent></Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <QrCode className="h-7 w-7" /> QR Codes das Mesas
          </h1>
          <p className="text-muted-foreground mt-1">
            Gere e baixe QR Codes para cada mesa do seu restaurante.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={printAll}>
            <Printer className="h-4 w-4 mr-2" /> Imprimir Todos
          </Button>
          <Button onClick={downloadAll} disabled={generating}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
            Baixar Todos ({tables.length})
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {totalTables} mesas configuradas
          </CardTitle>
          <CardDescription>
            Cada QR Code direciona o cliente para o cardápio digital com a mesa pré-selecionada. 
            Altere a quantidade de mesas em Configurações → Informações.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {tables.map((t) => (
              <div
                key={t}
                className="flex flex-col items-center gap-2 rounded-xl border border-border p-4 hover:shadow-md transition-shadow"
              >
                <canvas
                  ref={(el) => { canvasRefs.current[String(t)] = el; }}
                  className="rounded-lg"
                />
                <Badge variant="secondary" className="font-bold">Mesa {t}</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs gap-1"
                  onClick={() => downloadSingle(t)}
                >
                  <Download className="h-3 w-3" /> Baixar
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
