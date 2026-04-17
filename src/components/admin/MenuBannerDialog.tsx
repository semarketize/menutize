import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ImageUpload } from "@/components/ImageUpload";
import { useMenuBanners, type MenuBanner } from "@/hooks/useMenuBanners";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string | undefined;
  banner: MenuBanner | null;
  activeCount: number;
}

function isValidLink(href: string): boolean {
  if (!href) return true; // empty allowed
  const trimmed = href.trim().toLowerCase();
  if (trimmed.startsWith("javascript:")) return false;
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/")
  );
}

export function MenuBannerDialog({
  open,
  onOpenChange,
  restaurantId,
  banner,
  activeCount,
}: Props) {
  const { create, update } = useMenuBanners(restaurantId);
  const { toast } = useToast();

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [title, setTitle] = useState("");
  const [isActive, setIsActive] = useState(true);

  const isEditing = !!banner;

  useEffect(() => {
    if (open) {
      setImageUrl(banner?.image_url ?? null);
      setLinkUrl(banner?.link_url ?? "");
      setTitle(banner?.title ?? "");
      setIsActive(banner?.is_active ?? true);
    }
  }, [open, banner]);

  const wouldExceedLimit =
    isActive && !isEditing && activeCount >= 5;
  const wouldExceedOnActivate =
    isActive && isEditing && !banner?.is_active && activeCount >= 5;

  const handleSave = async () => {
    if (!imageUrl) {
      toast({ title: "Adicione uma imagem", variant: "destructive" });
      return;
    }
    if (linkUrl && !isValidLink(linkUrl)) {
      toast({
        title: "Link inválido",
        description: "Use https://... ou um caminho interno como /menu/seurestaurante",
        variant: "destructive",
      });
      return;
    }
    if (wouldExceedLimit || wouldExceedOnActivate) {
      toast({
        title: "Limite atingido",
        description: "Você já tem 5 banners ativos. Desative outro antes de ativar este.",
        variant: "destructive",
      });
      return;
    }

    try {
      if (isEditing && banner) {
        await update.mutateAsync({
          id: banner.id,
          patch: {
            image_url: imageUrl,
            link_url: linkUrl.trim() || null,
            title: title.trim() || null,
            is_active: isActive,
          },
        });
      } else {
        await create.mutateAsync({
          image_url: imageUrl,
          link_url: linkUrl.trim() || null,
          title: title.trim() || null,
          is_active: isActive,
        });
      }
      onOpenChange(false);
    } catch {
      // toast handled by hook
    }
  };

  const isSaving = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Editar banner" : "Novo banner"}</DialogTitle>
          <DialogDescription>
            Banner promocional exibido em formato de carrossel no cardápio público.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Imagem do banner *</Label>
            <ImageUpload
              value={imageUrl}
              onChange={setImageUrl}
              folder={`${restaurantId}/menu-banners`}
              label="Upload do banner"
              aspectRatio="16/6"
              maxWidth={1200}
              hint="1200×450px • 16:6 • Máx 1MB"
            />
          </div>

          <div className="space-y-2">
            <Label>Título interno (opcional)</Label>
            <Input
              placeholder="Ex: Promoção de dia dos pais"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
            />
            <p className="text-xs text-muted-foreground">
              Apenas para sua referência — não aparece para o cliente.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Link de destino (opcional)</Label>
            <Input
              placeholder="https://... ou /menu/seu-slug"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Para onde o cliente irá ao clicar no banner. Deixe vazio para banner apenas visual.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Ativo no cardápio</p>
              <p className="text-xs text-muted-foreground">
                {activeCount}/5 banners ativos atualmente.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          {(wouldExceedLimit || wouldExceedOnActivate) && (
            <p className="text-xs text-destructive">
              Limite de 5 banners ativos atingido. Desative outro antes.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={isSaving || !imageUrl}>
            {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {isEditing ? "Salvar alterações" : "Criar banner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
