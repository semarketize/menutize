import { forwardRef, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Upload, X, Loader2 } from "lucide-react";
import imageCompression from "browser-image-compression";
import { useToast } from "@/hooks/use-toast";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";

interface ImageUploadProps {
  value?: string | null;
  onChange: (url: string | null) => void;
  bucket?: string;
  folder?: string;
  label?: string;
  aspectRatio?: string;
  maxWidth?: number;
  hint?: string;
  pathPrefix?: string;
  upsert?: boolean;
}

const getUploadErrorMessage = (error: { message?: string; statusCode?: string } | null | undefined) => {
  const rawMessage = error?.message?.toLowerCase() || "";

  if (rawMessage.includes("row-level security") || rawMessage.includes("violates row-level security")) {
    return "Você não tem permissão para enviar imagem nesse campo com a conta atual.";
  }

  if (rawMessage.includes("duplicate") || rawMessage.includes("already exists")) {
    return "Já existe um arquivo com esse nome. Tente enviar novamente.";
  }

  return error?.message || "Tente novamente.";
};

export const ImageUpload = forwardRef<HTMLDivElement, ImageUploadProps>(function ImageUpload({
  value,
  onChange,
  bucket = "restaurant-assets",
  folder = "uploads",
  label = "Upload imagem",
  aspectRatio = "16/9",
  maxWidth = 800,
  hint,
  pathPrefix,
  upsert = false,
}, ref) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { restaurant } = useRestaurant();
  const { user } = useAuth();

  const resolvedPathPrefix = useMemo(() => {
    if (pathPrefix) return pathPrefix.replace(/^\/+|\/+$/g, "");
    if (restaurant?.id) return restaurant.id;
    return null;
  }, [pathPrefix, restaurant?.id]);

  const resolvedFolder = useMemo(() => folder.replace(/^\/+|\/+$/g, ""), [folder]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!user?.id) {
      toast({
        title: "Sessão não identificada",
        description: "Faça login novamente e tente enviar a imagem.",
        variant: "destructive",
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    if (!resolvedPathPrefix) {
      toast({
        title: "Destino do upload não disponível",
        description: "Não foi possível determinar onde salvar a imagem agora. Tente novamente em instantes.",
        variant: "destructive",
      });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setUploading(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: maxWidth,
        useWebWorker: false,
      });

      const ext = file.name.split(".").pop() || file.type.split("/").pop() || "jpg";
      const fileName = [
        resolvedPathPrefix,
        resolvedFolder,
        `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`,
      ].join("/");

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(fileName, compressed, { upsert });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from(bucket)
        .getPublicUrl(fileName);

      onChange(urlData.publicUrl);
      toast({ title: "Imagem enviada!" });
    } catch (err: any) {
      console.error("Upload error:", err);
      toast({
        title: "Erro no upload",
        description: getUploadErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = () => onChange(null);

  return (
    <div ref={ref} className="space-y-2">
      {value ? (
        <div className="relative rounded-lg overflow-hidden border border-border" style={{ aspectRatio }}>
          <img src={value} alt="" className="w-full h-full object-cover" />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute top-2 right-2 h-7 w-7"
            onClick={handleRemove}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
          style={{ aspectRatio }}
        >
          {uploading ? (
            <Loader2 className="h-8 w-8 animate-spin" />
          ) : (
            <>
              <Upload className="h-8 w-8" />
              <span className="text-sm font-medium">{label}</span>
              {hint && <span className="text-[11px] text-muted-foreground/70">{hint}</span>}
            </>
          )}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUpload}
      />
    </div>
  );
});
