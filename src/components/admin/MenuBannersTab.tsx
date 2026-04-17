import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useMenuBanners, useMenuBannerClickCounts, type MenuBanner } from "@/hooks/useMenuBanners";
import { MenuBannerDialog } from "./MenuBannerDialog";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Trash2, ExternalLink, Loader2, Package, CalendarClock, MousePointerClick } from "lucide-react";
import { useProducts } from "@/hooks/useProducts";

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function getScheduleStatus(banner: { starts_at: string | null; ends_at: string | null }): {
  label: string;
  variant: "secondary" | "outline" | "destructive";
} | null {
  if (!banner.starts_at && !banner.ends_at) return null;
  const now = Date.now();
  const start = banner.starts_at ? new Date(banner.starts_at).getTime() : null;
  const end = banner.ends_at ? new Date(banner.ends_at).getTime() : null;
  if (start && now < start) return { label: "Agendado", variant: "outline" };
  if (end && now > end) return { label: "Expirado", variant: "destructive" };
  return { label: "Em vigor", variant: "secondary" };
}

export function MenuBannersTab() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const { list, update, remove, reorder, activeCount } = useMenuBanners(restaurantId);
  const { data: clickCounts } = useMenuBannerClickCounts(restaurantId);
  const { products } = useProducts();
  const productMap = new Map((products as any[]).map((p) => [p.id, p]));

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MenuBanner | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const banners = list.data || [];
  const limitReached = activeCount >= 5;

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (banner: MenuBanner) => {
    setEditing(banner);
    setDialogOpen(true);
  };

  const handleToggleActive = async (banner: MenuBanner, value: boolean) => {
    if (value && activeCount >= 5 && !banner.is_active) {
      // Trigger will block; warn earlier
      return;
    }
    await update.mutateAsync({ id: banner.id, patch: { is_active: value } });
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;
    const newOrder = [...banners];
    const [moved] = newOrder.splice(index, 1);
    newOrder.splice(target, 0, moved);
    await reorder.mutateAsync(newOrder.map((b) => b.id));
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    await remove.mutateAsync(deletingId);
    setDeletingId(null);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Banners promocionais</CardTitle>
              <CardDescription>
                Carrossel exibido no cardápio público. Até 5 banners ativos por vez.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant={limitReached ? "destructive" : "secondary"}>
                {activeCount}/5 ativos
              </Badge>
              <Button
                type="button"
                onClick={openNew}
                disabled={limitReached}
                title={limitReached ? "Desative um banner para adicionar outro" : undefined}
              >
                <ImagePlus className="h-4 w-4 mr-2" />
                Adicionar banner
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {list.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : banners.length === 0 ? (
            <div className="text-center py-10 border-2 border-dashed rounded-lg">
              <ImagePlus className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
              <p className="text-sm text-muted-foreground">
                Nenhum banner cadastrado ainda.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Adicione banners para destacar promoções e novidades.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {banners.map((banner, idx) => (
                <div
                  key={banner.id}
                  className="flex flex-col sm:flex-row gap-3 p-3 border rounded-lg bg-card"
                >
                  <div
                    className="relative w-full sm:w-48 shrink-0 rounded-md overflow-hidden bg-muted"
                    style={{ aspectRatio: "16/6" }}
                  >
                    <img
                      src={banner.image_url}
                      alt={banner.title || `Banner ${idx + 1}`}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">
                        {banner.title || `Banner #${idx + 1}`}
                      </span>
                      {banner.is_active ? (
                        <Badge variant="secondary" className="text-[10px] h-5">Ativo</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] h-5">Inativo</Badge>
                      )}
                      {(() => {
                        const s = getScheduleStatus(banner);
                        return s ? (
                          <Badge variant={s.variant} className="text-[10px] h-5 gap-1">
                            <CalendarClock className="h-3 w-3" />
                            {s.label}
                          </Badge>
                        ) : null;
                      })()}
                      <Badge variant="outline" className="text-[10px] h-5 gap-1" title="Total de cliques no cardápio">
                        <MousePointerClick className="h-3 w-3" />
                        {clickCounts?.[banner.id] ?? 0} {(clickCounts?.[banner.id] ?? 0) === 1 ? "clique" : "cliques"}
                      </Badge>
                    </div>
                    {(banner.starts_at || banner.ends_at) && (
                      <p className="text-xs text-muted-foreground">
                        {banner.starts_at ? `De ${formatDate(banner.starts_at)}` : "Desde sempre"}
                        {" · "}
                        {banner.ends_at ? `até ${formatDate(banner.ends_at)}` : "sem término"}
                      </p>
                    )}
                    {banner.product_id && productMap.get(banner.product_id) ? (
                      <div className="inline-flex items-center gap-1 text-xs text-muted-foreground truncate max-w-full">
                        <Package className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          Abre produto:{" "}
                          <span className="font-medium text-foreground">
                            {productMap.get(banner.product_id)?.name}
                          </span>
                        </span>
                      </div>
                    ) : banner.link_url ? (
                      <a
                        href={banner.link_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary truncate max-w-full"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{banner.link_url}</span>
                      </a>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">Apenas visual (sem ação ao clicar)</p>
                    )}

                    <div className="flex items-center gap-2 pt-2 flex-wrap">
                      <div className="flex items-center gap-1 mr-auto">
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-8 w-8"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0 || reorder.isPending}
                          aria-label="Mover para cima"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-8 w-8"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === banners.length - 1 || reorder.isPending}
                          aria-label="Mover para baixo"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="flex items-center gap-2">
                        <Switch
                          checked={banner.is_active}
                          onCheckedChange={(v) => handleToggleActive(banner, v)}
                          disabled={!banner.is_active && limitReached}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(banner)}
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeletingId(banner.id)}
                          aria-label="Excluir banner"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <MenuBannerDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        restaurantId={restaurantId}
        banner={editing}
        activeCount={activeCount}
      />

      <AlertDialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir banner?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O banner será removido do cardápio imediatamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
