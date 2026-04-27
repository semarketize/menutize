import { useState, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/EmptyState";
import { TemplateEditorDialog } from "./TemplateEditorDialog";
import {
  useWhatsAppTemplates,
  TEMPLATE_CATEGORIES,
  type WhatsAppTemplate,
  type TemplateCategory,
} from "@/hooks/useWhatsAppTemplates";
import {
  Search, Star, Copy, Pencil, Trash2, Plus, Library, AlertTriangle,
  Ticket, Gift, Cake, Heart, Crown, Sparkles, Zap, Star as StarIcon,
  MessageSquare, ChefHat, Truck, Trophy, PartyPopper, Award, Flame, Flower,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, any> = {
  Ticket, Gift, Cake, Heart, Crown, Sparkles, Zap, Star: StarIcon,
  MessageSquare, ChefHat, Truck, Trophy, PartyPopper, Award, Flame, Flower,
};

function getIcon(name: string) {
  return ICON_MAP[name] || MessageSquare;
}

interface Props {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  /** Quando o usuário clica em "Usar este template", recebe o body bruto (sem variáveis substituídas). */
  onSelect?: (body: string) => void;
  /** Categoria sugerida na abertura. */
  defaultCategory?: TemplateCategory;
  /** Quando passado, o preview substitui variáveis usando este renderer. */
  renderPreview?: (body: string) => string;
  /** Texto explicativo no header. */
  hint?: string;
}

type Scope = "system" | "mine" | "favorites";

export function TemplateLibrarySheet({
  open, onClose, restaurantId, onSelect, defaultCategory, renderPreview, hint,
}: Props) {
  const { templates, isLoading, remove, duplicate, toggleFavorite } = useWhatsAppTemplates(restaurantId);
  const [scope, setScope] = useState<Scope>("system");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | "all">(defaultCategory || "all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsAppTemplate | null>(null);

  const filtered = useMemo(() => {
    let list = templates;
    if (scope === "system") list = list.filter((t) => t.restaurant_id === null);
    else if (scope === "mine") list = list.filter((t) => t.restaurant_id !== null);
    else if (scope === "favorites") list = list.filter((t) => t.is_favorite);

    if (categoryFilter !== "all") list = list.filter((t) => t.category === categoryFilter);

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description || "").toLowerCase().includes(q) ||
          t.body.toLowerCase().includes(q)
      );
    }
    return list;
  }, [templates, scope, categoryFilter, search]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const previewBody = selected
    ? (renderPreview ? renderPreview(selected.body) : selected.body.replace(/\{nome\}/g, "Maria"))
    : "";

  const hasCouponVar = !!selected?.body.includes("{cupom_codigo}");

  const counts = useMemo(() => {
    return {
      system: templates.filter((t) => t.restaurant_id === null).length,
      mine: templates.filter((t) => t.restaurant_id !== null).length,
      favorites: templates.filter((t) => t.is_favorite).length,
    };
  }, [templates]);

  const handleUse = () => {
    if (selected && onSelect) {
      onSelect(selected.body);
      onClose();
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
        <SheetContent side="right" className="w-full sm:max-w-3xl p-0 flex flex-col">
          <SheetHeader className="px-5 pt-5 pb-3 border-b">
            <SheetTitle className="flex items-center gap-2">
              <Library className="h-5 w-5 text-primary" />
              Biblioteca de templates
            </SheetTitle>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </SheetHeader>

          {/* Filtros */}
          <div className="px-5 py-3 border-b space-y-3 shrink-0">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por título, descrição ou texto..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9"
                />
              </div>
              <Button size="sm" variant="outline" onClick={() => { setEditing(null); setEditorOpen(true); }}>
                <Plus className="h-4 w-4 mr-1" /> Novo
              </Button>
            </div>

            <Tabs value={scope} onValueChange={(v) => setScope(v as Scope)}>
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="system">Sistema <Badge variant="secondary" className="ml-1 text-[9px]">{counts.system}</Badge></TabsTrigger>
                <TabsTrigger value="mine">Meus <Badge variant="secondary" className="ml-1 text-[9px]">{counts.mine}</Badge></TabsTrigger>
                <TabsTrigger value="favorites"><Star className="h-3 w-3 mr-1" /> Favoritos <Badge variant="secondary" className="ml-1 text-[9px]">{counts.favorites}</Badge></TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap gap-1.5">
              <Badge
                variant={categoryFilter === "all" ? "default" : "outline"}
                className="cursor-pointer text-[10px]"
                onClick={() => setCategoryFilter("all")}
              >
                Todas
              </Badge>
              {TEMPLATE_CATEGORIES.map((c) => (
                <Badge
                  key={c.value}
                  variant={categoryFilter === c.value ? "default" : "outline"}
                  className="cursor-pointer text-[10px]"
                  onClick={() => setCategoryFilter(c.value)}
                >
                  {c.emoji} {c.label}
                </Badge>
              ))}
            </div>
          </div>

          {/* Conteúdo: lista + preview */}
          <div className="flex-1 grid md:grid-cols-2 overflow-hidden min-h-0">
            {/* Lista */}
            <ScrollArea className="border-r">
              <div className="p-3 space-y-2">
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
                ) : filtered.length === 0 ? (
                  <EmptyState
                    icon={<Library className="h-8 w-8" />}
                    title="Nenhum template"
                    description={scope === "mine" ? "Crie seu primeiro template ou duplique um do sistema." : "Tente outra categoria ou busca."}
                  />
                ) : (
                  filtered.map((t) => {
                    const Icon = getIcon(t.icon);
                    const cat = TEMPLATE_CATEGORIES.find((c) => c.value === t.category);
                    const isSelected = selected?.id === t.id;
                    const isMine = t.restaurant_id !== null;
                    return (
                      <div
                        key={t.id}
                        className={cn(
                          "rounded-lg border p-3 cursor-pointer transition-colors",
                          isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"
                        )}
                        onClick={() => setSelectedId(t.id)}
                      >
                        <div className="flex items-start gap-2">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                            <Icon className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium text-sm truncate">{t.title}</p>
                              {t.is_favorite && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500 shrink-0" />}
                            </div>
                            {t.description && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{t.description}</p>
                            )}
                            <div className="flex items-center gap-1 mt-1.5">
                              <Badge variant="outline" className="text-[9px]">{cat?.emoji} {cat?.label}</Badge>
                              {!isMine && <Badge variant="secondary" className="text-[9px]">Sistema</Badge>}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ScrollArea>

            {/* Preview */}
            <div className="flex flex-col bg-muted/20 min-h-0">
              {selected ? (
                <>
                  <div className="p-4 border-b shrink-0">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-sm">{selected.title}</p>
                        {selected.description && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">{selected.description}</p>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {selected.restaurant_id !== null && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => toggleFavorite(selected)}>
                                <Star className={cn("h-3.5 w-3.5", selected.is_favorite && "text-yellow-500 fill-yellow-500")} />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{selected.is_favorite ? "Desfavoritar" : "Favoritar"}</TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={async () => {
                                try {
                                  const created = await duplicate(selected);
                                  if (created) {
                                    setScope("mine");
                                    setSelectedId(created.id);
                                    setEditing(created);
                                    setEditorOpen(true);
                                  }
                                } catch {
                                  // erro já tratado pela mutation (toast)
                                }
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Duplicar para editar</TooltipContent>
                        </Tooltip>
                        {selected.restaurant_id !== null && (
                          <>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditing(selected); setEditorOpen(true); }}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Editar</TooltipContent>
                            </Tooltip>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => {
                                    if (confirm(`Remover "${selected.title}"?`)) remove(selected.id);
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Remover</TooltipContent>
                            </Tooltip>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <ScrollArea className="flex-1 p-4">
                    <div className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap">
                      {previewBody}
                    </div>

                    {selected.suggested_variables.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[10px] uppercase text-muted-foreground mb-1.5">Variáveis usadas</p>
                        <div className="flex flex-wrap gap-1">
                          {selected.suggested_variables.map((v) => (
                            <Badge key={v} variant="outline" className="text-[10px]">{v}</Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasCouponVar && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                        <span>Este template menciona <code className="font-mono">{"{cupom_codigo}"}</code>. Lembre-se de anexar um cupom abaixo.</span>
                      </div>
                    )}
                  </ScrollArea>

                  {onSelect && (
                    <div className="p-3 border-t shrink-0">
                      <Button className="w-full" onClick={handleUse}>
                        Usar este template
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                  Selecione um template
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <TemplateEditorDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        restaurantId={restaurantId}
        editing={editing}
        defaultCategory={defaultCategory}
      />
    </>
  );
}