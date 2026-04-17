import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ImageUpload } from "@/components/ImageUpload";
import { Loader2, Plus, Trash2, Package, Image as ImageIcon, Sparkles, ArrowRight, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import type { Product } from "@/hooks/useProducts";
import type { Category } from "@/hooks/useCategories";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useProducts } from "@/hooks/useProducts";

const optionSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  price: z.coerce.number().min(0),
  image_url: z.string().nullable().optional(),
  description: z.string().optional(),
});

const optionGroupSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  type: z.enum(["single", "multiple", "add_ons"]),
  required: z.boolean(),
  min: z.coerce.number().min(0).optional(),
  max: z.coerce.number().min(0).optional(),
  options: z.array(optionSchema).min(1, "Pelo menos uma opção"),
});

const comboGroupSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  min: z.coerce.number().min(1),
  max: z.coerce.number().min(1),
  product_ids: z.array(z.string()).min(1, "Selecione pelo menos um produto"),
});

const dayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const schema = z.object({
  name: z.string().trim().min(1, "Nome obrigatório").max(200),
  description: z.string().max(1000).optional(),
  category_id: z.string().nullable().optional(),
  image_url: z.string().nullable().optional(),
  price: z.coerce.number().min(0, "Preço inválido"),
  is_on_sale: z.boolean().optional(),
  sale_price: z.coerce.number().min(0).nullable().optional(),
  sale_always_active: z.boolean().optional(),
  sale_days_of_week: z.array(z.number()).optional(),
  is_combo: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  is_active: z.boolean().optional(),
  stock_enabled: z.boolean().optional(),
  stock_quantity: z.coerce.number().min(0).nullable().optional(),
  option_groups: z.array(optionGroupSchema).optional(),
  combo_groups: z.array(comboGroupSchema).optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  categories: Category[];
  onSave: (values: Partial<Product> & { name: string; price: number }) => Promise<void>;
  isSaving: boolean;
}

export function ProductDialog({ open, onOpenChange, product, categories, onSave, isSaving }: Props) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: getDefaults(),
  });

  const { fields: optionGroupFields, append: addOptionGroup, remove: removeOptionGroup } = useFieldArray({
    control: form.control,
    name: "option_groups",
  });

  const { fields: comboGroupFields, append: addComboGroup, remove: removeComboGroup } = useFieldArray({
    control: form.control,
    name: "combo_groups",
  });

  // Get all products for combo selection (excluding current product)
  const { products: allProducts } = useProducts();
  const comboProductOptions = allProducts.filter((p) => p.id !== product?.id && p.is_active);

  function getDefaults(p?: Product | null): FormValues {
    return {
      name: p?.name || "",
      description: p?.description || "",
      category_id: p?.category_id || null,
      image_url: p?.image_url || null,
      price: p?.price || 0,
      is_on_sale: p?.is_on_sale || false,
      sale_price: p?.sale_price ?? null,
      sale_always_active: p?.sale_always_active ?? true,
      sale_days_of_week: (p?.sale_days_of_week as number[]) || [],
      is_combo: p?.is_combo || false,
      is_featured: p?.is_featured || false,
      is_active: p?.is_active ?? true,
      stock_enabled: p?.stock_enabled || false,
      stock_quantity: p?.stock_quantity ?? null,
      option_groups: (p?.option_groups as any[]) || [],
      combo_groups: (p?.combo_groups as any[]) || [],
    };
  }

  useEffect(() => {
    if (open) form.reset(getDefaults(product));
  }, [open, product]);

  const { toast } = useToast();
  const [aiBriefing, setAiBriefing] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPopoverOpen, setAiPopoverOpen] = useState(false);

  const generateDescription = async () => {
    const name = form.getValues("name");
    if (!name?.trim()) {
      toast({ title: "Preencha o nome do produto primeiro", variant: "destructive" });
      return;
    }
    setAiLoading(true);
    try {
      const categoryId = form.getValues("category_id");
      const category = categories.find((c) => c.id === categoryId)?.name;
      const price = form.getValues("price");

      const { data, error } = await supabase.functions.invoke("generate-description", {
        body: { name: name.trim(), price, category, briefing: aiBriefing },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.description) {
        form.setValue("description", data.description, { shouldDirty: true });
        setAiPopoverOpen(false);
        setAiBriefing("");
        toast({ title: "Descrição gerada com sucesso!" });
      }
    } catch (err: any) {
      toast({ title: "Erro ao gerar descrição", description: err?.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setAiLoading(false);
    }
  };

  const onSubmit = async (values: FormValues) => {
    // Validação: combo sem grupos configurados
    if (values.is_combo && (!values.combo_groups || values.combo_groups.length === 0)) {
      toast({
        title: "Combo sem grupos configurados",
        description: "Adicione pelo menos um grupo na aba 'Combo' antes de salvar.",
        variant: "destructive",
      });
      setActiveTab("combo");
      return;
    }
    try {
      await onSave({
        ...(product ? { id: product.id } : {}),
        name: values.name,
        description: values.description || null,
        category_id: values.category_id || null,
        image_url: values.image_url || null,
        price: values.price,
        is_on_sale: values.is_on_sale || false,
        sale_price: values.is_on_sale ? (values.sale_price ?? null) : null,
        sale_always_active: values.sale_always_active ?? true,
        sale_days_of_week: values.sale_days_of_week || [],
        is_combo: values.is_combo || false,
        is_featured: values.is_featured || false,
        is_active: values.is_active ?? true,
        stock_enabled: values.stock_enabled || false,
        stock_quantity: values.stock_enabled ? (values.stock_quantity ?? 0) : null,
        option_groups: values.option_groups || [],
        combo_groups: values.is_combo ? (values.combo_groups || []) : [],
      });
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: "Erro ao salvar produto", description: error?.message || "Tente novamente.", variant: "destructive" });
    }
  };

  const isOnSale = form.watch("is_on_sale");
  const saleAlwaysActive = form.watch("sale_always_active");
  const stockEnabled = form.watch("stock_enabled");
  const isCombo = form.watch("is_combo");
  const comboGroupsWatch = form.watch("combo_groups") || [];
  const comboNeedsConfig = isCombo && comboGroupsWatch.length === 0;
  const [activeTab, setActiveTab] = useState("basic");

  useEffect(() => {
    if (open) setActiveTab("basic");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] p-0">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle>{product ? "Editar Produto" : "Novo Produto"}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[calc(90vh-8rem)]">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 px-6 pb-6">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className={`grid w-full ${isCombo ? "grid-cols-5" : "grid-cols-4"}`}>
                  <TabsTrigger value="basic">Básico</TabsTrigger>
                  <TabsTrigger value="promo">Promoção</TabsTrigger>
                  <TabsTrigger value="options">Opções</TabsTrigger>
                  {isCombo && (
                    <TabsTrigger
                      value="combo"
                      className={comboNeedsConfig ? "data-[state=inactive]:text-primary data-[state=inactive]:font-semibold" : ""}
                    >
                      <Package className="h-3.5 w-3.5 mr-1" />
                      Combo
                      {comboNeedsConfig && (
                        <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-primary animate-pulse" />
                      )}
                    </TabsTrigger>
                  )}
                  <TabsTrigger value="stock">Estoque</TabsTrigger>
                </TabsList>

                {/* BASIC TAB */}
                <TabsContent value="basic" className="space-y-4 mt-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome *</FormLabel>
                      <FormControl><Input placeholder="Ex: Pizza Margherita" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>Descrição</FormLabel>
                        <Popover open={aiPopoverOpen} onOpenChange={setAiPopoverOpen}>
                          <PopoverTrigger asChild>
                            <Button type="button" variant="outline" size="sm" className="h-7 text-xs gap-1">
                              <Sparkles className="h-3 w-3" /> Gerar com IA
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-80" align="end">
                            <div className="space-y-3">
                              <div>
                                <p className="font-medium text-sm">Gerar descrição com IA</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Adicione detalhes extras para uma descrição mais precisa e atrativa.
                                </p>
                              </div>
                              <Textarea
                                placeholder="Ex: feito na brasa, queijo cheddar derretido, pão artesanal, molho especial da casa..."
                                value={aiBriefing}
                                onChange={(e) => setAiBriefing(e.target.value)}
                                className="min-h-[80px] text-sm"
                              />
                              <Button
                                type="button"
                                size="sm"
                                className="w-full gap-1"
                                onClick={generateDescription}
                                disabled={aiLoading}
                              >
                                {aiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                                {aiLoading ? "Gerando..." : "Gerar descrição"}
                              </Button>
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                      <FormControl><Textarea placeholder="Ingredientes, detalhes..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="price" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Preço (R$) *</FormLabel>
                        <FormControl><Input type="number" step="0.01" min="0" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="category_id" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Categoria</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="image_url" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Imagem</FormLabel>
                      <ImageUpload value={field.value} onChange={field.onChange} folder="products" label="Upload imagem" aspectRatio="1/1" maxWidth={600} hint="600×600px • Máx 1MB" />
                    </FormItem>
                  )} />
                  <div className="flex gap-6">
                    <FormField control={form.control} name="is_featured" render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel>Destaque</FormLabel>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="is_active" render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel>Ativo</FormLabel>
                      </FormItem>
                    )} />
                  </div>

                  {/* É combo — bloco destacado com descrição */}
                  <FormField control={form.control} name="is_combo" render={({ field }) => (
                    <FormItem className="rounded-lg border p-4 space-y-0">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <FormLabel className="flex items-center gap-2 text-base">
                            <Package className="h-4 w-4" />
                            Este produto é um combo
                          </FormLabel>
                          <FormDescription className="mt-1">
                            Combos permitem que o cliente monte o pedido escolhendo entre vários produtos
                            (ex: 1 lanche + 1 bebida + 1 acompanhamento).
                          </FormDescription>
                        </div>
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                      </div>
                    </FormItem>
                  )} />
                  {isCombo && (
                    <Alert className="border-primary/40 bg-primary/5">
                      <AlertCircle className="h-4 w-4 text-primary" />
                      <AlertDescription className="flex items-center justify-between gap-3 pl-1">
                        <span className="text-sm">
                          {comboNeedsConfig
                            ? "Agora configure os grupos do combo para que o cliente possa montar o pedido."
                            : `${comboGroupsWatch.length} grupo(s) configurado(s).`}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant={comboNeedsConfig ? "default" : "outline"}
                          onClick={() => setActiveTab("combo")}
                          className="gap-1 shrink-0"
                        >
                          {comboNeedsConfig ? "Configurar agora" : "Editar"}
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                </TabsContent>

                {/* PROMO TAB */}
                <TabsContent value="promo" className="space-y-4 mt-4">
                  <FormField control={form.control} name="is_on_sale" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Promoção ativa</FormLabel>
                        <FormDescription>Exibe preço promocional no cardápio</FormDescription>
                      </div>
                      <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                    </FormItem>
                  )} />
                  {isOnSale && (
                    <>
                      <FormField control={form.control} name="sale_price" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preço promocional (R$)</FormLabel>
                          <FormControl><Input type="number" step="0.01" min="0" {...field} value={field.value ?? ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="sale_always_active" render={({ field }) => (
                        <FormItem className="flex items-center gap-2 space-y-0">
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                          <FormLabel>Promoção sempre ativa</FormLabel>
                        </FormItem>
                      )} />
                      {!saleAlwaysActive && (
                        <FormField control={form.control} name="sale_days_of_week" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Dias da promoção</FormLabel>
                            <div className="flex gap-2 flex-wrap">
                              {dayLabels.map((label, idx) => (
                                <Button
                                  key={label}
                                  type="button"
                                  size="sm"
                                  variant={(field.value || []).includes(idx) ? "default" : "outline"}
                                  onClick={() => {
                                    const current = field.value || [];
                                    field.onChange(
                                      current.includes(idx) ? current.filter((d) => d !== idx) : [...current, idx]
                                    );
                                  }}
                                >
                                  {label}
                                </Button>
                              ))}
                            </div>
                          </FormItem>
                        )} />
                      )}
                    </>
                  )}
                </TabsContent>

                {/* OPTIONS TAB */}
                <TabsContent value="options" className="space-y-4 mt-4">
                  <p className="text-sm text-muted-foreground">
                    Grupos de opções como tamanho, ponto da carne, adicionais, etc. Você pode adicionar imagens e descrições a cada opção.
                  </p>
                  {optionGroupFields.map((groupField, groupIdx) => (
                    <Card key={groupField.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base">Grupo {groupIdx + 1}</CardTitle>
                          <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => removeOptionGroup(groupIdx)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <FormField control={form.control} name={`option_groups.${groupIdx}.name`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Nome do grupo</FormLabel>
                              <FormControl><Input placeholder="Ex: Ponto da Carne" {...field} /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.type`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Tipo</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>
                                  <SelectItem value="single">Escolha única</SelectItem>
                                  <SelectItem value="multiple">Múltipla escolha</SelectItem>
                                  <SelectItem value="add_ons">Adicionais</SelectItem>
                                </SelectContent>
                              </Select>
                            </FormItem>
                          )} />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <FormField control={form.control} name={`option_groups.${groupIdx}.required`} render={({ field }) => (
                            <FormItem className="flex items-center gap-2 space-y-0">
                              <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                              <FormLabel className="font-normal">Obrigatório</FormLabel>
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.min`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Mín</FormLabel>
                              <FormControl><Input type="number" min="0" {...field} value={field.value ?? ""} /></FormControl>
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.max`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Máx</FormLabel>
                              <FormControl><Input type="number" min="0" {...field} value={field.value ?? ""} /></FormControl>
                            </FormItem>
                          )} />
                        </div>
                        <Separator />
                        <OptionsList control={form.control} groupIdx={groupIdx} />
                      </CardContent>
                    </Card>
                  ))}
                  <Button type="button" variant="outline" className="w-full" onClick={() => addOptionGroup({ name: "", type: "single", required: false, min: 0, max: 1, options: [{ name: "", price: 0, image_url: null, description: "" }] })}>
                    <Plus className="h-4 w-4 mr-2" /> Adicionar grupo de opções
                  </Button>
                </TabsContent>

                {/* COMBO TAB */}
                {isCombo && (
                  <TabsContent value="combo" className="space-y-4 mt-4">
                    {comboGroupFields.length === 0 ? (
                      <div className="rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-8 text-center space-y-4">
                        <div className="mx-auto w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                          <Package className="h-7 w-7 text-primary" />
                        </div>
                        <div className="space-y-2 max-w-md mx-auto">
                          <h3 className="font-semibold text-base">Configure os grupos do seu combo</h3>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            Crie pelo menos um grupo (ex: <strong>"Escolha seu lanche"</strong>), defina quantos itens
                            o cliente pode escolher e marque os produtos disponíveis para esse grupo.
                            O preço do combo continua sendo o preço base do produto principal.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="lg"
                          onClick={() => addComboGroup({ name: "", min: 1, max: 1, product_ids: [] })}
                          className="gap-2"
                        >
                          <Plus className="h-4 w-4" /> Adicionar primeiro grupo
                        </Button>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Configure os grupos do combo. Cada grupo permite ao cliente escolher entre produtos do cardápio.
                        </p>
                        {comboGroupFields.map((groupField, groupIdx) => (
                          <Card key={groupField.id}>
                            <CardHeader className="pb-3">
                              <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                  <Package className="h-4 w-4" />
                                  Grupo {groupIdx + 1}
                                </CardTitle>
                                <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => removeComboGroup(groupIdx)}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </CardHeader>
                            <CardContent className="space-y-3">
                              <FormField control={form.control} name={`combo_groups.${groupIdx}.name`} render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Nome do grupo</FormLabel>
                                  <FormControl><Input placeholder="Ex: Escolha seu lanche" {...field} /></FormControl>
                                  <FormMessage />
                                </FormItem>
                              )} />
                              <div className="grid grid-cols-2 gap-3">
                                <FormField control={form.control} name={`combo_groups.${groupIdx}.min`} render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Mín. seleções</FormLabel>
                                    <FormControl><Input type="number" min="1" {...field} /></FormControl>
                                  </FormItem>
                                )} />
                                <FormField control={form.control} name={`combo_groups.${groupIdx}.max`} render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Máx. seleções</FormLabel>
                                    <FormControl><Input type="number" min="1" {...field} /></FormControl>
                                  </FormItem>
                                )} />
                              </div>
                              <Separator />
                              <ComboProductSelector
                                control={form.control}
                                groupIdx={groupIdx}
                                products={comboProductOptions}
                                categories={categories}
                              />
                            </CardContent>
                          </Card>
                        ))}
                        <Button type="button" variant="outline" className="w-full" onClick={() => addComboGroup({ name: "", min: 1, max: 1, product_ids: [] })}>
                          <Plus className="h-4 w-4 mr-2" /> Adicionar grupo do combo
                        </Button>
                      </>
                    )}
                  </TabsContent>
                )}

                {/* STOCK TAB */}
                <TabsContent value="stock" className="space-y-4 mt-4">
                  <FormField control={form.control} name="stock_enabled" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Controle de estoque</FormLabel>
                        <FormDescription>Quando o estoque chegar a zero, produto ficará indisponível</FormDescription>
                      </div>
                      <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                    </FormItem>
                  )} />
                  {stockEnabled && (
                    <FormField control={form.control} name="stock_quantity" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantidade em estoque</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} value={field.value ?? 0} /></FormControl>
                      </FormItem>
                    )} />
                  )}
                </TabsContent>
              </Tabs>

              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// Sub-component for options within a group — now with image + description
function OptionsList({ control, groupIdx }: { control: any; groupIdx: number }) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `option_groups.${groupIdx}.options`,
  });

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Opções</p>
      {fields.map((opt, optIdx) => (
        <div key={opt.id} className="rounded-lg border p-3 space-y-2 bg-muted/30">
          <div className="flex gap-3 items-start">
            {/* Mini image upload */}
            <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.image_url`} render={({ field }) => (
              <div className="shrink-0">
                {field.value ? (
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border">
                    <img src={field.value} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => field.onChange(null)}
                      className="absolute -top-1 -right-1 bg-destructive text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <ImageUpload
                    value={null}
                    onChange={(url) => field.onChange(url)}
                    folder="option-images"
                    label=""
                    aspectRatio="1/1"
                    maxWidth={200}
                    hint="200×200px"
                  />
                )}
              </div>
            )} />
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">
                <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.name`} render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormControl><Input placeholder="Ex: Mal passado" {...field} /></FormControl>
                  </FormItem>
                )} />
                <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.price`} render={({ field }) => (
                  <FormItem className="w-24">
                    <FormControl><Input type="number" step="0.01" min="0" placeholder="R$ 0" {...field} /></FormControl>
                  </FormItem>
                )} />
                <Button type="button" variant="ghost" size="icon" className="text-destructive shrink-0 h-10 w-10" onClick={() => remove(optIdx)} disabled={fields.length <= 1}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.description`} render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input placeholder="Descrição (opcional)" {...field} value={field.value || ""} className="text-xs h-8" />
                  </FormControl>
                </FormItem>
              )} />
            </div>
          </div>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => append({ name: "", price: 0, image_url: null, description: "" })}>
        <Plus className="h-3 w-3 mr-1" /> Opção
      </Button>
    </div>
  );
}

// Sub-component for combo product selection
function ComboProductSelector({
  control,
  groupIdx,
  products,
  categories,
}: {
  control: any;
  groupIdx: number;
  products: Product[];
  categories: Category[];
}) {
  const { field } = { field: control._getWatch(`combo_groups.${groupIdx}.product_ids`) };
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [search, setSearch] = useState("");

  // Use watch + setValue pattern
  const selectedIds: string[] = control._formValues?.combo_groups?.[groupIdx]?.product_ids || [];

  const filtered = products.filter((p) => {
    if (filterCategory && p.category_id !== filterCategory) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const toggleProduct = (productId: string) => {
    const current = [...selectedIds];
    const idx = current.indexOf(productId);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(productId);
    }
    control.setValue(`combo_groups.${groupIdx}.product_ids`, current, { shouldValidate: true });
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          placeholder="Buscar produto..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 text-sm"
        />
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-40 h-8 text-sm">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Todas</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {selectedIds.length > 0 && (
        <p className="text-xs text-muted-foreground">{selectedIds.length} produto(s) selecionado(s)</p>
      )}
      <ScrollArea className="max-h-48">
        <div className="space-y-1">
          {filtered.map((p) => {
            const isSelected = selectedIds.includes(p.id);
            return (
              <label
                key={p.id}
                className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                  isSelected ? "bg-primary/10 border border-primary/30" : "hover:bg-muted/50 border border-transparent"
                }`}
              >
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => toggleProduct(p.id)}
                />
                {p.image_url && (
                  <img src={p.image_url} alt="" className="w-8 h-8 rounded object-cover shrink-0" />
                )}
                <span className="text-sm flex-1 truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground">
                  R$ {p.price.toFixed(2)}
                </span>
              </label>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum produto encontrado</p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
