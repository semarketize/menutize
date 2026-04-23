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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useProducts } from "@/hooks/useProducts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

type ActionMode = "product" | "link" | "none";

/** Convert ISO timestamp -> value usable by <input type="datetime-local"> in local time. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Convert datetime-local value (local) -> ISO string for storage. Empty -> null. */
function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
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
  const { products } = useProducts();

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [mode, setMode] = useState<ActionMode>("none");
  const [startsAt, setStartsAt] = useState<string>("");
  const [endsAt, setEndsAt] = useState<string>("");

  const isEditing = !!banner;

  useEffect(() => {
    if (open) {
      setImageUrl(banner?.image_url ?? null);
      setLinkUrl(banner?.link_url ?? "");
      setProductId(banner?.product_id ?? null);
      setTitle(banner?.title ?? "");
      setIsActive(banner?.is_active ?? true);
      setStartsAt(toLocalInput(banner?.starts_at));
      setEndsAt(toLocalInput(banner?.ends_at));
      // Determine initial mode based on saved data
      if (banner?.product_id) setMode("product");
      else if (banner?.link_url) setMode("link");
      else setMode("none");
    }
  }, [open, banner]);

  const wouldExceedLimit =
    isActive && !isEditing && activeCount >= 5;
  const wouldExceedOnActivate =
    isActive && isEditing && !banner?.is_active && activeCount >= 5;

  // Available products for selection (only active, non-paused)
  const selectableProducts = (products as any[])
    .filter((p) => p.is_active && !p.is_paused)
    .sort((a, b) => a.name.localeCompare(b.name));

  const handleSave = async () => {
    if (!imageUrl) {
      toast({ title: "Adicione uma imagem", variant: "destructive" });
      return;
    }

    // Validate based on selected mode
    let payloadLinkUrl: string | null = null;
    let payloadProductId: string | null = null;

    if (mode === "product") {
      if (!productId) {
        toast({
          title: "Selecione um produto",
          description: "Escolha o produto que será aberto ao clicar no banner.",
          variant: "destructive",
        });
        return;
      }
      payloadProductId = productId;
    } else if (mode === "link") {
      if (linkUrl && !isValidLink(linkUrl)) {
        toast({
          title: "Link inválido",
          description: "Use https://... ou um caminho interno como /menu/seurestaurante",
          variant: "destructive",
        });
        return;
      }
      payloadLinkUrl = linkUrl.trim() || null;
    }

    // Validate schedule window
    const startsAtIso = fromLocalInput(startsAt);
    const endsAtIso = fromLocalInput(endsAt);
    if (startsAtIso && endsAtIso && new Date(endsAtIso).getTime() <= new Date(startsAtIso).getTime()) {
      toast({
        title: "Datas inválidas",
        description: "A data de término deve ser posterior à data de início.",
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
            link_url: payloadLinkUrl,
            product_id: payloadProductId,
            title: title.trim() || null,
            is_active: isActive,
            starts_at: startsAtIso,
            ends_at: endsAtIso,
          } as any,
        });
      } else {
        await create.mutateAsync({
          image_url: imageUrl,
          link_url: payloadLinkUrl,
          product_id: payloadProductId,
          title: title.trim() || null,
          is_active: isActive,
          starts_at: startsAtIso,
          ends_at: endsAtIso,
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
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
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
              pathPrefix={restaurantId}
              folder="menu-banners"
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
            <Label>Ação ao clicar no banner</Label>
            <Tabs value={mode} onValueChange={(v) => setMode(v as ActionMode)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="none">Apenas visual</TabsTrigger>
                <TabsTrigger value="product">Abrir produto</TabsTrigger>
                <TabsTrigger value="link">Link externo</TabsTrigger>
              </TabsList>

              <TabsContent value="none" className="pt-3">
                <p className="text-xs text-muted-foreground">
                  O banner será apenas visual — não acontece nada ao clicar nele.
                </p>
              </TabsContent>

              <TabsContent value="product" className="pt-3 space-y-2">
                <Select
                  value={productId ?? undefined}
                  onValueChange={(v) => setProductId(v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um produto..." />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableProducts.length === 0 ? (
                      <div className="px-2 py-3 text-sm text-muted-foreground text-center">
                        Nenhum produto disponível.
                      </div>
                    ) : (
                      selectableProducts.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Ao clicar no banner, o produto abrirá em modal direto no cardápio — sem sair da página.
                </p>
              </TabsContent>

              <TabsContent value="link" className="pt-3 space-y-2">
                <Input
                  placeholder="https://... ou /menu/seu-slug"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  URL externa (https://...) ou caminho interno (/menu/...). O cliente será redirecionado ao clicar.
                </p>
              </TabsContent>
            </Tabs>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <Label className="text-sm font-medium">Agendamento (opcional)</Label>
            <p className="text-xs text-muted-foreground">
              Defina quando o banner deve aparecer e desaparecer no cardápio. Deixe em branco para mantê-lo sempre visível enquanto estiver ativo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <Label htmlFor="banner-starts-at" className="text-xs">Início</Label>
                <Input
                  id="banner-starts-at"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="banner-ends-at" className="text-xs">Término</Label>
                <Input
                  id="banner-ends-at"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  min={startsAt || undefined}
                />
              </div>
            </div>
            {(startsAt || endsAt) && (
              <button
                type="button"
                onClick={() => { setStartsAt(""); setEndsAt(""); }}
                className="text-xs text-muted-foreground hover:text-foreground underline mt-1"
              >
                Limpar agendamento
              </button>
            )}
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
