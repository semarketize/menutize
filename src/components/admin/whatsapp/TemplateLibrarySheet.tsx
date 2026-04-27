import { useState, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/admin/EmptyState";
import { TemplateEditorDialog } from "./TemplateEditorDialog";
import {
  useWhatsAppTemplates,
  TEMPLATE_CATEGORIES,
  type WhatsAppTemplate,
  type TemplateCategory,
} from "@/hooks/useWhatsAppTemplates";
import { useTemplatesInUse, templatesMatch, type TemplateUsage } from "@/hooks/useTemplatesInUse";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Search, Star, Copy, Pencil, Trash2, Plus, Library, AlertTriangle,
  Ticket, Gift, Cake, Heart, Crown, Sparkles, Zap, Star as StarIcon,
  MessageSquare, ChefHat, Truck, Trophy, PartyPopper, Award, Flame, Flower,
  Activity, Megaphone, ExternalLink, Info,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, any> = {
  Ticket, Gift, Cake, Heart, Crown, Sparkles, Zap, Star: StarIcon,
  MessageSquare, ChefHat, Truck, Trophy, PartyPopper, Award, Flame, Flower,
};

function getIcon(name: string) {
  return ICON_MAP[name] || MessageSquare;
}

/**
 * Rótulos amigáveis exibidos no preview no lugar das chaves técnicas {variavel}.
 * Mantém o template legível sem fingir um valor real (evita "Olá Maria" enganoso).
 */
const VARIABLE_LABELS: Record<string, string> = {
  nome: "nome do cliente",
  nome_restaurante: "nome do restaurante",
  cupom_codigo: "código do cupom",
  cupom_desconto: "valor do desconto",
  ultimo_produto: "último produto pedido",
  dias_ausente: "dias sem pedir",
  ticket_medio: "ticket médio",
  total_pedidos: "total de pedidos",
  numero_pedido: "número do pedido",
  tempo_estimado: "tempo estimado",
  valor_total: "valor total",
  link_rastreamento: "link de rastreamento",
};

/**
 * Renderer padrão de preview: substitui {variavel} por um marcador visual amigável,
 * deixando claro que é um placeholder e não um valor literal.
 * Retorna segmentos para que o componente renderize as chaves com destaque.
 */
function tokenizePreview(body: string): Array<{ type: "text" | "var"; value: string }> {
  const segments: Array<{ type: "text" | "var"; value: string }> = [];
  const regex = /\{([a-z_]+)\}/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    if (m.index > lastIdx) segments.push({ type: "text", value: body.slice(lastIdx, m.index) });
    const key = m[1];
    segments.push({ type: "var", value: VARIABLE_LABELS[key] || key.replace(/_/g, " ") });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < body.length) segments.push({ type: "text", value: body.slice(lastIdx) });
  return segments;
}

function PreviewBody({ body }: { body: string }) {
  const segments = tokenizePreview(body);
  return (
    <div className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap leading-relaxed">
      {segments.map((seg, i) =>
        seg.type === "text" ? (
          <span key={i}>{seg.value}</span>
        ) : (
          <span
            key={i}
            className="inline-flex items-center rounded-md bg-primary/10 text-primary px-1.5 py-0.5 mx-0.5 text-[12px] font-medium align-baseline"
            title="Será substituído pelo valor real ao enviar"
          >
            {seg.value}
          </span>
        ),
      )}
    </div>
  );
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

type Scope = "system" | "mine" | "favorites" | "in_use";

export function TemplateLibrarySheet({
  open, onClose, restaurantId, onSelect, defaultCategory, renderPreview, hint,
}: Props) {
  const { templates, isLoading, remove, duplicate, toggleFavorite } = useWhatsAppTemplates(restaurantId);
  const usageQuery = useTemplatesInUse(restaurantId);
  const usages = usageQuery.data || [];
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [scope, setScope] = useState<Scope>("system");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | "all">(defaultCategory || "all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedUsageId, setSelectedUsageId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsAppTemplate | null>(null);

  // Toggle de ativação para automações listadas em "Em uso".
  // Campanhas têm ciclo próprio (rascunho/enviada) — para elas, navegamos até a aba.
  const toggleAutomation = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from("campaign_automations")
        .update({ is_active: active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.active ? "Automação ativada" : "Automação pausada");
      qc.invalidateQueries({ queryKey: ["templates-in-use", restaurantId] });
      qc.invalidateQueries({ queryKey: ["automations", restaurantId] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  // template.id -> automações/campanhas usando exatamente esse texto
  const usageByTemplateId = useMemo(() => {
    const map = new Map<string, TemplateUsage[]>();
    for (const t of templates) {
      const matches = usages.filter((u) => templatesMatch(u.body, t.body));
      if (matches.length > 0) map.set(t.id, matches);
    }
    return map;
  }, [templates, usages]);

  const filtered = useMemo(() => {
    if (scope === "in_use") return [] as WhatsAppTemplate[];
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

  const filteredUsages = useMemo(() => {
    if (scope !== "in_use") return [] as TemplateUsage[];
    let list = usages;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (u) => u.name.toLowerCase().includes(q) || u.body.toLowerCase().includes(q),
      );
    }
    return [...list].sort((a, b) => {
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      return (b.updated_at || "").localeCompare(a.updated_at || "");
    });
  }, [usages, scope, search]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const selectedUsage = useMemo(
    () => filteredUsages.find((u) => u.id === selectedUsageId) || filteredUsages[0] || null,
    [filteredUsages, selectedUsageId],
  );

  // Mantemos o body bruto e deixamos o componente PreviewBody desenhar os placeholders.
  // Quando o consumidor passa renderPreview (ex.: AutomationDialog com contexto), usamos o texto pronto.
  const previewBody = selected ? (renderPreview ? renderPreview(selected.body) : selected.body) : "";
  const usagePreviewBody = selectedUsage
    ? (renderPreview ? renderPreview(selectedUsage.body) : selectedUsage.body)
    : "";
  const previewIsRendered = !!renderPreview;

  const hasCouponVar = !!selected?.body.includes("{cupom_codigo}");
  const usageOfSelected = selected ? usageByTemplateId.get(selected.id) || [] : [];

  const counts = useMemo(() => {
    return {
      system: templates.filter((t) => t.restaurant_id === null).length,
      mine: templates.filter((t) => t.restaurant_id !== null).length,
      favorites: templates.filter((t) => t.is_favorite).length,
      in_use: usages.length,
    };
  }, [templates, usages]);

  const handleUse = () => {
    if (selected && onSelect) {
      onSelect(selected.body);
      onClose();
    }
  };

  const goToUsage = (u: TemplateUsage) => {
    onClose();
    if (u.source === "automation") {
      navigate(`/admin/crm?tab=automations&edit=${u.id}`);
    } else {
      navigate(`/admin/crm?tab=campaigns&edit=${u.id}`);
    }
  };

  const handleDuplicate = async (t: WhatsAppTemplate) => {
    const created = await duplicate(t);
    if (created) {
      setScope("mine");
      setSelectedId(created.id);
      setEditing(created);
      setEditorOpen(true);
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
              <TabsList className="grid grid-cols-4 w-full">
                <TabsTrigger value="system" className="text-xs">Sistema <Badge variant="secondary" className="ml-1 text-[9px]">{counts.system}</Badge></TabsTrigger>
                <TabsTrigger value="mine" className="text-xs">Meus <Badge variant="secondary" className="ml-1 text-[9px]">{counts.mine}</Badge></TabsTrigger>
                <TabsTrigger value="favorites" className="text-xs"><Star className="h-3 w-3 mr-1" /> Favoritos <Badge variant="secondary" className="ml-1 text-[9px]">{counts.favorites}</Badge></TabsTrigger>
                <TabsTrigger value="in_use" className="text-xs"><Activity className="h-3 w-3 mr-1" /> Em uso <Badge variant="secondary" className="ml-1 text-[9px]">{counts.in_use}</Badge></TabsTrigger>
              </TabsList>
            </Tabs>

            {scope !== "in_use" && (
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
            )}
          </div>

          {/* Conteúdo: lista + preview */}
          <div className="flex-1 grid md:grid-cols-2 overflow-hidden min-h-0">
            {/* Lista */}
            <ScrollArea className="border-r">
              <div className="p-3 space-y-2">
                {scope === "in_use" ? (
                  usageQuery.isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
                  ) : filteredUsages.length === 0 ? (
                    <EmptyState
                      icon={<Activity className="h-8 w-8" />}
                      title="Nenhum template em uso"
                      description="Crie uma automação ou campanha e ela aparecerá aqui."
                    />
                  ) : (
                    filteredUsages.map((u) => {
                      const isSel = selectedUsage?.id === u.id;
                      const linkedTemplate = templates.find((t) => templatesMatch(t.body, u.body));
                      const cat = linkedTemplate
                        ? TEMPLATE_CATEGORIES.find((c) => c.value === linkedTemplate.category)
                        : null;
                      const SourceIcon = u.source === "automation" ? Zap : Megaphone;
                      return (
                        <div
                          key={u.id}
                          className={cn(
                            "rounded-lg border p-3 cursor-pointer transition-colors",
                            isSel ? "border-primary bg-primary/5" : "hover:bg-muted/50",
                          )}
                          onClick={() => setSelectedUsageId(u.id)}
                        >
                          <div className="flex items-start gap-2">
                            <div className={cn(
                              "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
                              u.is_active ? "bg-emerald-500/10" : "bg-muted",
                            )}>
                              <SourceIcon className={cn("h-4 w-4", u.is_active ? "text-emerald-600" : "text-muted-foreground")} />
                            </div>
                          <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-medium text-sm truncate">{u.name}</p>
                                {u.source === "automation" && (
                                  <div onClick={(e) => e.stopPropagation()}>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <div>
                                          <Switch
                                            checked={u.is_active}
                                            disabled={toggleAutomation.isPending}
                                            onCheckedChange={(v) =>
                                              toggleAutomation.mutate({ id: u.id, active: v })
                                            }
                                          />
                                        </div>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        {u.is_active ? "Pausar automação" : "Ativar automação"}
                                      </TooltipContent>
                                    </Tooltip>
                                  </div>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{u.body}</p>
                              <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                <Badge variant="outline" className="text-[9px]">
                                  {u.source === "automation" ? "Automação" : "Campanha"}
                                </Badge>
                                {u.is_active ? (
                                  <Badge className="text-[9px] bg-emerald-500 hover:bg-emerald-500">Ativa</Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-[9px]">Inativa</Badge>
                                )}
                                {cat && (
                                  <Badge variant="outline" className="text-[9px]">{cat.emoji} {cat.label}</Badge>
                                )}
                                {!linkedTemplate && (
                                  <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-700 dark:text-amber-300">
                                    Personalizada
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : isLoading ? (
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
                    const inUseCount = usageByTemplateId.get(t.id)?.length || 0;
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
                            <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                              <Badge variant="outline" className="text-[9px]">{cat?.emoji} {cat?.label}</Badge>
                              {!isMine && <Badge variant="secondary" className="text-[9px]">Sistema</Badge>}
                              {inUseCount > 0 && (
                                <Badge className="text-[9px] bg-emerald-500 hover:bg-emerald-500 gap-0.5">
                                  <Activity className="h-2.5 w-2.5" /> Em uso · {inUseCount}
                                </Badge>
                              )}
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
              {scope === "in_use" ? (
                selectedUsage ? (
                  <>
                    <div className="p-4 border-b shrink-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{selectedUsage.name}</p>
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            <Badge variant="outline" className="text-[9px]">
                              {selectedUsage.source === "automation" ? "Automação" : "Campanha"}
                            </Badge>
                            {selectedUsage.is_active ? (
                              <Badge className="text-[9px] bg-emerald-500 hover:bg-emerald-500">Ativa</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[9px]">Inativa</Badge>
                            )}
                          </div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => goToUsage(selectedUsage)}>
                          <ExternalLink className="h-3.5 w-3.5 mr-1" />
                          {selectedUsage.source === "automation" ? "Editar automação" : "Abrir campanha"}
                        </Button>
                      </div>
                    </div>
                    <ScrollArea className="flex-1 p-4">
                      {previewIsRendered ? (
                        <div className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap">
                          {usagePreviewBody}
                        </div>
                      ) : (
                        <PreviewBody body={usagePreviewBody} />
                      )}
                      <div className="mt-3 flex items-start gap-2 rounded-lg border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                        <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          Os termos destacados serão substituídos pelos dados reais no momento do envio. Para alterar a
                          mensagem ou o template em uso, abra a {selectedUsage.source === "automation" ? "automação" : "campanha"} acima.
                        </span>
                      </div>
                    </ScrollArea>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                    Selecione um item à esquerda
                  </div>
                )
              ) : selected ? (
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
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDuplicate(selected)}>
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
                    {previewIsRendered ? (
                      <div className="rounded-lg border bg-background p-3 text-sm whitespace-pre-wrap">
                        {previewBody}
                      </div>
                    ) : (
                      <PreviewBody body={previewBody} />
                    )}

                    {selected.suggested_variables.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[10px] uppercase text-muted-foreground mb-1.5">
                          Variáveis (preenchidas automaticamente no envio)
                        </p>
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
                        <span>
                          Este template usa <strong>código de cupom</strong>. Após escolher o template, selecione um cupom no
                          campo <em>"Cupom"</em> do formulário (campanha ou automação) — sem isso, a variável não será preenchida e o
                          texto será enviado em branco.
                        </span>
                      </div>
                    )}

                    {selected.restaurant_id === null && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                        <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          Este é um template do sistema (somente leitura). Para personalizar o texto, clique em{" "}
                          <strong>Duplicar</strong> — uma cópia editável aparecerá em <em>Meus templates</em>.
                        </span>
                      </div>
                    )}

                    {usageOfSelected.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[10px] uppercase text-muted-foreground mb-1.5 flex items-center gap-1">
                          <Activity className="h-3 w-3" /> Em uso em {usageOfSelected.length} {usageOfSelected.length === 1 ? "lugar" : "lugares"}
                        </p>
                        <div className="space-y-1.5">
                          {usageOfSelected.map((u) => {
                            const SourceIcon = u.source === "automation" ? Zap : Megaphone;
                            return (
                              <button
                                key={u.id}
                                onClick={() => goToUsage(u)}
                                className="w-full text-left rounded-md border bg-background p-2 hover:bg-muted/50 transition-colors flex items-center gap-2"
                              >
                                <SourceIcon className={cn(
                                  "h-3.5 w-3.5 shrink-0",
                                  u.is_active ? "text-emerald-600" : "text-muted-foreground",
                                )} />
                                <span className="flex-1 text-xs truncate">{u.name}</span>
                                {u.is_active ? (
                                  <Badge className="text-[9px] bg-emerald-500 hover:bg-emerald-500">Ativa</Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-[9px]">Inativa</Badge>
                                )}
                                <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0" />
                              </button>
                            );
                          })}
                        </div>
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
