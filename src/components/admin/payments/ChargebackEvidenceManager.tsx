import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  Download,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const EVIDENCE_TYPES = [
  { value: "delivery_proof", label: "Comprovante de entrega" },
  { value: "whatsapp_chat", label: "Conversa WhatsApp / chat" },
  { value: "invoice", label: "Nota fiscal" },
  { value: "photo", label: "Foto do produto / embalagem" },
  { value: "address_proof", label: "Comprovante de endereço" },
  { value: "signature", label: "Assinatura / recibo" },
  { value: "other", label: "Outro" },
] as const;

const evidenceLabel = (v: string) =>
  EVIDENCE_TYPES.find((e) => e.value === v)?.label || v;

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${units[i]}`;
};

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  restaurantId: string;
  orderNumber: number;
}

export function ChargebackEvidenceManager({
  open,
  onOpenChange,
  orderId,
  restaurantId,
  orderNumber,
}: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [evidenceType, setEvidenceType] = useState<string>("delivery_proof");
  const [description, setDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const { data: evidences = [], isLoading } = useQuery({
    queryKey: ["chargeback-evidences", orderId],
    enabled: open && !!orderId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("chargeback_evidences")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) {
        throw new Error(
          `Arquivo muito grande (${formatBytes(file.size)}). Máximo 10 MB.`
        );
      }
      const ts = Date.now();
      const safeName = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${restaurantId}/${orderId}/${ts}_${safeName}`;

      const { error: upErr } = await supabase.storage
        .from("chargeback-evidences")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type || "application/octet-stream",
        });
      if (upErr) throw upErr;

      const { data: userData } = await supabase.auth.getUser();

      const { error: insErr } = await (supabase as any)
        .from("chargeback_evidences")
        .insert({
          restaurant_id: restaurantId,
          order_id: orderId,
          uploaded_by: userData.user?.id ?? null,
          file_path: path,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type || "application/octet-stream",
          evidence_type: evidenceType,
          description: description || null,
        });
      if (insErr) {
        // tenta limpar o arquivo se o insert falhou
        await supabase.storage.from("chargeback-evidences").remove([path]);
        throw insErr;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chargeback-evidences", orderId] });
      setDescription("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast({ title: "Evidência anexada com sucesso" });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao anexar",
        description: err.message,
        variant: "destructive",
      });
    },
    onSettled: () => setUploading(false),
  });

  const deleteMutation = useMutation({
    mutationFn: async (ev: any) => {
      await supabase.storage
        .from("chargeback-evidences")
        .remove([ev.file_path]);
      const { error } = await (supabase as any)
        .from("chargeback_evidences")
        .delete()
        .eq("id", ev.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chargeback-evidences", orderId] });
      toast({ title: "Evidência removida" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    uploadMutation.mutate(file);
  };

  const handleDownload = async (ev: any) => {
    const { data, error } = await supabase.storage
      .from("chargeback-evidences")
      .createSignedUrl(ev.file_path, 60);
    if (error || !data?.signedUrl) {
      toast({
        title: "Erro ao gerar link",
        description: error?.message,
        variant: "destructive",
      });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const handleExportZip = async () => {
    if (!evidences.length) {
      toast({
        title: "Nada para exportar",
        description: "Anexe ao menos uma evidência antes de gerar o pacote.",
        variant: "destructive",
      });
      return;
    }
    setExporting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Faça login novamente.");

      const url = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/chargeback-export`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ order_id: orderId }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `contestacao-pedido-${orderNumber}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
      toast({ title: "Pacote de contestação gerado" });
    } catch (err) {
      toast({
        title: "Falha na exportação",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-primary" />
            Evidências para contestação • Pedido #{orderNumber}
          </DialogTitle>
          <DialogDescription>
            Anexe comprovantes de entrega, conversas e notas fiscais. Exporte tudo
            num pacote ZIP pronto para enviar à Pagar.me em caso de chargeback.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-md border bg-muted/30 p-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Anexar nova evidência
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo</Label>
                <Select value={evidenceType} onValueChange={setEvidenceType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EVIDENCE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Arquivo (máx 10 MB)</Label>
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,.doc,.docx,.txt"
                  onChange={handleFileSelect}
                  disabled={uploading}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Descrição (opcional)</Label>
              <Textarea
                placeholder='Ex: "Foto do cliente recebendo o pedido às 19:42"'
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={uploading}
              />
            </div>
            {uploading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Enviando arquivo...
              </div>
            )}
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">
                Evidências anexadas{" "}
                <Badge variant="secondary" className="ml-1">
                  {evidences.length}
                </Badge>
              </p>
              <Button
                size="sm"
                onClick={handleExportZip}
                disabled={exporting || !evidences.length}
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Exportar pacote ZIP
              </Button>
            </div>

            {isLoading ? (
              <Skeleton className="h-20 w-full" />
            ) : evidences.length === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                <Paperclip className="h-6 w-6 mx-auto mb-2 opacity-50" />
                Nenhuma evidência anexada ainda.
              </div>
            ) : (
              <div className="space-y-2">
                {evidences.map((ev: any) => {
                  const isImage = ev.mime_type?.startsWith("image/");
                  return (
                    <div
                      key={ev.id}
                      className="flex items-start gap-3 rounded-md border bg-background p-3"
                    >
                      <div className="shrink-0 rounded bg-muted p-2">
                        {isImage ? (
                          <FileImage className="h-4 w-4 text-primary" />
                        ) : (
                          <FileText className="h-4 w-4 text-primary" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {ev.file_name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <Badge variant="outline" className="text-[10px]">
                                {evidenceLabel(ev.evidence_type)}
                              </Badge>
                              <span className="text-[10px] text-muted-foreground">
                                {formatBytes(ev.file_size)} •{" "}
                                {format(new Date(ev.created_at), "dd/MM HH:mm", {
                                  locale: ptBR,
                                })}
                              </span>
                            </div>
                            {ev.description && (
                              <p className="text-xs text-muted-foreground mt-1">
                                {ev.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => handleDownload(ev)}
                              title="Baixar"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive hover:text-destructive"
                              onClick={() => deleteMutation.mutate(ev)}
                              title="Remover"
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
            <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5" /> Dica para vencer chargebacks
            </p>
            <p className="text-muted-foreground mt-1">
              Sempre anexe: (1) comprovante de entrega assinado/foto, (2) conversa
              do WhatsApp confirmando o pedido, (3) nota fiscal. Você tem 7 dias
              corridos a partir da notificação para enviar a contestação à Pagar.me.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}